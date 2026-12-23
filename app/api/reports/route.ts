import { applyVoteInMemory, awardCoinsInMemory } from "../coins/store";
import { hasDb, rpc, select, updateExpiry } from "../db";
import { answerRequests, cancelRequest, createRequest, getBoard } from "../requests/store";
import { listFavorites, setFavorite } from "../favorites/store";
import { getGuestState, GUEST_DAILY_LIMIT, listReports, saveReport, localRetryAt, recordLocalReport, reportRetryAt } from "./store";
import { randomUUID } from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { verifyPlaceLocation, type PositionReading } from "@/lib/geo";
import { currentUserId } from "../auth/session";
import { notifyWatchers } from "../push/send";
import { listWatches, setWatch } from "../push/store";
import { REQUEST_COST, type CoinResult } from "@/lib/coins";
import { getPlace, validNearby } from "@/lib/places";
import { STATUS, expiry, periods, isRecentReport, RECENT_REPORT_MS } from "@/lib/status";
import type { Place, Report, ReportStatus } from "@/lib/types";

// 단일 서버용. 날짜별 한도만 자정에 초기화하고 유효한 제보는 유지한다.
const limit = GUEST_DAILY_LIMIT;
const cookie = "campus_guest";
const day = () => Math.floor((Date.now() + 9 * 3600000) / 86400000);
type Entry = Report & { floor?: string; facility?: string; note?: string; minutes?: number };
type Account = { favorites: Set<string>; watch: Set<string>; notices: {id:string; placeId:string; text:string}[] };
function account(id:string) {
  const current = dbState.accounts.get(id) ?? {favorites:new Set<string>(),watch:new Set<string>(),notices:[]};
  dbState.accounts.set(id,current);
  return current;
}
function initial() {
  return { day: day(), counts: new Map<string, number>(), issues: new Map<string, number>(), reports: [] as Entry[],
    accounts:new Map<string,Account>(), photos:new Map<string,string>(), places:new Map<string,Place>(),
    hits:new Map<string,Map<string,number>>() };
}
type Verification = {
  author?: string;
  votes: Map<string, "agree" | "disagree">;
  registered?: boolean;
};
const shared = globalThis as typeof globalThis & { checks?: Map<string, Verification>; campusLiveV2?: ReturnType<typeof initial>; guestViews?: Map<string, Map<string, number>> };
const checks = shared.checks ??= new Map<string, Verification>();
function checkFor(id: string): Verification {
  const entry = checks.get(id) ?? { votes: new Map() };
  checks.set(id, entry);
  return entry;
}

const views = shared.guestViews ??= new Map<string, Map<string, number>>();
const dbState = shared.campusLiveV2 ??= initial();
function store() {
  const db = dbState;
  const today = day();
  if (db.day !== today) {
    db.day = today;
    db.counts.clear();
    db.issues.clear();
  }
  const time = Date.now();
  for (const [place, people] of db.hits) {
    for (const [id, until] of people) if (until <= time) people.delete(id);
    if (!people.size) db.hits.delete(place);
  }
  for (const [guest, places] of views) {
    for (const [place, until] of places) if (until <= time) places.delete(place);
    if (!places.size) views.delete(guest);
  }
  const now = new Date(time).toISOString();
  db.reports = db.reports.filter(r => {
    if (r.expiresAt > now) return true;
    checks.delete(r.id);
    db.photos.delete(r.id);
    return false;
  });
  return db;
}

// 팀 DB의 활성 제보에 이 서버가 보유한 층·시설·메모를 결합한다.
async function syncReports() {
  const db = store();
  if (hasDb) {
    const rows = await listReports((id,author,registered)=>{
      Object.assign(checkFor(id),{author,registered});
    });
    const cached = new Map(db.reports.map(r => [r.id, r]));
    db.reports = rows.map(row => ({...cached.get(row.id), ...row}));
  }
  db.reports = db.reports.filter(r=>r.status!=="sold_out");
  return db;
}

function owns(check:Verification, member:string|null, guest:string|undefined) {
  if(!check.author) return false;
  return check.registered ? check.author===member : check.author===guest;
}

type Totals = {agree:number; disagree:number; myVote?:"agree"|"disagree"};

export async function GET(req: NextRequest) {
  const member = await currentUserId();
  const guest = req.cookies.get(cookie)?.value ?? "";
  const target = req.nextUrl.searchParams.get("limitPlace");
  if (target) {
    const who = member ? {userId:member} : /^[0-9a-f-]{36}$/.test(guest) ? {guestId:guest} : null;
    const retryAt = who ? await reportRetryAt(who,target) : 0;
    const remaining = member ? null : limit - (hasDb ? (await getGuestState(guest)).count : store().counts.get(guest)??0);
    return NextResponse.json({retryAt,remaining},{headers:{"Cache-Control":"private, no-store"}});
  }
  const db = await syncReports();
  const state = hasDb && !member ? await getGuestState(guest) : null;
  const count = state?.count ?? db.counts.get(guest) ?? 0;
  const allowed = state ? new Map(Object.entries(state.access)) : views.get(guest);
  const visible = member ? db.reports : db.reports.filter(r => allowed?.has(r.placeId));
  const photo = req.nextUrl.searchParams.get("photo");
  if (photo) {
    const image = db.photos.get(photo);
    if (!image || !visible.some(r=>r.id===photo)) return new Response(null,{status:404});
    return new Response(Buffer.from(image.split(",")[1],"base64"),{headers:{
      "Content-Type":"image/jpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"
    }});
  }
  const totals = new Map<string,Totals>();
  const ids = visible.filter(r=>isRecentReport(r)).map(r=>r.id);
  if(hasDb && ids.length) {
    try {
      const rows = await rpc<(Totals & {id:string})[]>("report_vote_totals",{p_ids:ids,p_member:member});
      for(const row of rows) totals.set(row.id,row);
    } catch {
      // 투표 테이블이 준비되지 않았어도 지도와 제보는 계속 제공한다.
      console.warn("제보 평가 집계를 불러오지 못했습니다.");
    }
  }
  const me = member ? account(member) : null;
  // 알림, 요청, 즐겨찾기 표를 못 읽어도 지도는 보여준다.
  const [watch, board, favorites] = member
    ? await Promise.all([listWatches(member).catch(() => null), getBoard(member).catch(() => null),
        hasDb ? listFavorites(member).catch(() => null) : null])
    : [null, null, null];
  if (me && watch) me.watch = new Set(watch);
  if (me && favorites) {
    me.favorites = new Set(favorites.map(row => row.placeId));
    for (const {place} of favorites) if (place) db.places.set(place.id, place);
  }
  const requests = board?.counts ?? {}, requested = board?.mine ?? [];
  const demand: Record<string,number> = {};
  if (member) {
    for(const [place,people] of db.hits) {
      if(!db.reports.some(r=>r.placeId===place)) demand[place]=people.size;
    }
    for(const [place,count] of Object.entries(requests)) demand[place]=(demand[place]??0)+count*3;
  }
  return NextResponse.json({
    extra:{places:[...db.places.values()], favorites:[...me?.favorites??[]],watch:[...me?.watch??[]],
      notices:me?.notices??[],demand,requested,requests},
    access: member ? null : Object.fromEntries(allowed ?? []),
    reports: visible.map(r => {
      const check = checkFor(r.id);
      const agree = [...check.votes.values()].filter(v => v === "agree").length;
      const votes = hasDb ? totals.get(r.id) : {
        agree,disagree:check.votes.size-agree,myVote:member?check.votes.get(member):undefined,
      };
      return {
        ...r, photo:db.photos.has(r.id), nickname:"익명",
        agree:votes?.agree??0,disagree:votes?.disagree??0,myVote:votes?.myVote,
        own:owns(check,member,guest),
      };
    }).sort((a,b) => b.createdAt.localeCompare(a.createdAt)),
    remaining: member ? null : limit - count,
  }, {headers: {"Cache-Control":"private, no-store"}});
}

function invalidRequest(req: NextRequest) {
  if (req.headers.get("origin") !== (process.env.KAKAO_ORIGIN || "http://localhost:3000")
      || req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return new Response(null, {status:403});
}

function placeFor(id:string, external?:Place): Place|undefined {
  const existing = getPlace(id) ?? dbState.places.get(id);
  if(existing) return existing;
  if(!external || external.id!==id || !validNearby(external)) return;
  const {name,lat,lng,category}=external;
  return {id,name,lat,lng,category};
}

function nearby(pos:PositionReading,place:Place) {
  return pos && Number.isFinite(pos.lat) && Number.isFinite(pos.lng)
    && Math.abs(pos.lat)<=90 && Math.abs(pos.lng)<=180 && verifyPlaceLocation(pos,place).allowed;
}

function announce(place:Place, text:string, author?:string, requesters:string[]=[]) {
  requesters.forEach(account);
  for (const [id, me] of dbState.accounts) {
    if (id===author || !(me.watch.has(place.id) || requesters.includes(id))) continue;
    me.notices.unshift({id:randomUUID(),placeId:place.id,text:place.name+" · "+text});
    me.notices.splice(20);
  }
}

export async function PUT(req:NextRequest) {
  const bad=invalidRequest(req);
  if(bad) return bad;
  const member=await currentUserId();
  if(!member) return new Response(null,{status:401});
  const data=await req.json().catch(()=>null);
  const db=store(), me=account(member);
  if(data?.action==="clear") { me.notices=[]; return NextResponse.json({ok:true}); }
  const place=placeFor(data?.placeId,data?.place);
  if(!place || !["favorite","watch","request","hit"].includes(data.action)) return new Response(null,{status:400});
  if(!getPlace(place.id)) db.places.set(place.id,place);
  if(data.action==="watch" || data.action==="favorite"){
    const set=data.action==="watch"?me.watch:me.favorites;
    if(data.enabled) set.add(place.id); else set.delete(place.id);
    if(data.action==="watch") await setWatch(member,place.id,!!data.enabled);
    else if(hasDb) await setFavorite(member,place,!!data.enabled)
      .catch(error=>console.error("즐겨찾기 저장 실패", error)); // 06_favorites.sql 실행 전에는 메모리에만 둔다.
  } else if(data.action==="request") {
    if(!data.enabled) await cancelRequest(member,place.id);
    else if(!(await createRequest(member,place.id)))
      return NextResponse.json({message:REQUEST_COST+"코인이 있어야 요청할 수 있어요. 제보하면 코인을 받아요."},{status:402});
  } else {
    const set=db.hits.get(place.id)??new Map<string,number>();
    set.set(member,Date.now()+30*60000);
    db.hits.set(place.id,set);
  }
  return NextResponse.json({ok:true});
}

export async function DELETE(req:NextRequest) {
  const bad=invalidRequest(req);
  if(bad) return bad;
  const member=await currentUserId();
  const id=req.nextUrl.searchParams.get("id")??"";
  const db=await syncReports(), check=checks.get(id), author=check?.author;
  if(!check || !owns(check,member,req.cookies.get(cookie)?.value)) return new Response(null,{status:403});
  const report=db.reports.find(r=>r.id===id);
  if(!report) return new Response(null,{status:404});
  if (hasDb) await updateExpiry(id, new Date().toISOString());
  db.reports=db.reports.filter(r=>r.id!==id);
  db.photos.delete(id);
  checks.delete(id);
  const place=placeFor(report.placeId);
  if(place) announce(place,"제보가 철회됐어요",author);
  return NextResponse.json({ok:true});
}

function cooldownResponse(retryAt:number) {
  return NextResponse.json({message:"이 장소에는 아직 다시 제보할 수 없어요.",retryAt},
    {status:429,headers:{"Retry-After":String(Math.max(1,Math.ceil((retryAt-Date.now())/1000)))}});
}

export async function POST(req: NextRequest) {
  const invalid = invalidRequest(req);
  if (invalid) return invalid;
  const input = await req.json().catch(() => null);
  const place=placeFor(input?.placeId,input?.place);
  if (!place ||
      typeof input.status !== "string" || input.status==="sold_out" || !Object.hasOwn(STATUS, input.status))
    return new Response(null, {status:400});

  const member = await currentUserId();
  const db = store();
  if(!nearby(input.location,place)) return new Response(null,{status:403});
  const {floor,facility,note,minutes,photo}=input;
  if ((floor!==undefined && (typeof floor!=="string" || !/^(지하)?[1-9]\d?층$/.test(floor))) ||
      (facility!==undefined && (typeof facility!=="string" || facility.length>32)) ||
      (note!==undefined && (typeof note!=="string" || note.length>120)) ||
      (minutes!==undefined && !periods.includes(minutes)) ||
      (photo!==undefined && (typeof photo!=="string" || photo.length>650000 || !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/=]+$/.test(photo))))
    return new Response(null,{status:400});
  let newGuest = false;
  let author = member;
  if (!member) {
    let id = req.cookies.get(cookie)?.value;
    if (!id || (hasDb ? !(await getGuestState(id)).known : !db.counts.has(id) && !views.has(id))) {
      // 로컬 서버는 루프백 전용. 신뢰하는 프록시에서만 별도 IP 헤더 사용.
      const ip = process.env.VERCEL ? req.headers.get("x-vercel-forwarded-for") : "localhost";
      const bucket = ip || "unknown";
      const issued = db.issues.get(bucket) ?? 0;
      if (issued >= 30)
        return NextResponse.json({message:"새 비회원 접속이 많아요. 로그인 후 제보해 주세요."}, {status:429});
      db.issues.set(bucket, issued + 1);
      id = randomUUID();
      newGuest = true;
    }
    author = id;
  }
  const reporter = member ? {userId:member} : {guestId:author!};
  if (!hasDb) {
    const retryAt = localRetryAt(reporter,place.id);
    if (retryAt) return cooldownResponse(retryAt);
    if ("guestId" in reporter && reporter.guestId) {
    const id = reporter.guestId;
    const count = db.counts.get(id) ?? 0;
    if (count >= limit)
      return NextResponse.json({message:"오늘의 비회원 제보 5회를 모두 사용했어요."}, {status:429});
    db.counts.set(id, count + 1);
    const places = views.get(id) ?? new Map<string, number>();
    places.set(input.placeId, Date.now() + 30 * 60_000);
    views.set(id, places);
    }
    recordLocalReport(reporter,place.id);
  }
  const now = new Date();
  const expiresAt = expiry(input.status,now,minutes).toISOString();
  let id = randomUUID() as string;
  let coins: CoinResult | null = null;
  if (hasDb) {
    const result = await saveReport(place.id, input.status, reporter, expiresAt);
    if (result.limited && result.retryAt) return cooldownResponse(result.retryAt);
    if (result.limited) return NextResponse.json({message:"오늘의 비회원 제보 5회를 모두 사용했어요."}, {status:429});
    coins = result.coins;
    const [row] = await select<{id:string}>("reports", {
      select:"id", [member ? "user_id" : "guest_id"]:"eq."+author,
      place_id:"eq."+place.id, status:"eq."+input.status, expires_at:"eq."+expiresAt,
      order:"created_at.desc", limit:"1"
    });
    if (row) id = row.id;
  } else if (member) {
    coins = awardCoinsInMemory(member, place.id, input.status);
  }
  // 요청 처리에 실패해도 제보는 그대로 올린다. 요청은 남아 있다가 시간이 지나면 환불된다.
  const {requesters,bonus} = await answerRequests(place.id, member).catch((error) => {
    console.error("상황 요청 처리 실패", error);
    return {requesters:[] as string[], bonus:0};
  });
  if (coins && bonus) coins = {...coins, bonus, balance:coins.balance+bonus};
  const response = NextResponse.json({ok:true, coins}, {status:201});
  if (newGuest) response.cookies.set(cookie, author!, {
    httpOnly:true, sameSite:"lax", secure:req.nextUrl.protocol === "https:", path:"/", maxAge:86400,
  });
  if (author) Object.assign(checkFor(id),{author,registered:!!member});
  if(!getPlace(place.id)) db.places.set(place.id,place);
  if(photo) db.photos.set(id,photo);
  db.reports.unshift({id, floor, facility, note, minutes, nickname: "익명", placeId:input.placeId, status:input.status,
    createdAt:now.toISOString(), expiresAt});
  const text=STATUS[input.status as ReportStatus].label;
  announce(place,text,member??undefined,requesters);
  after(()=>notifyWatchers(place,[floor,facility,text].filter(Boolean).join(" ")+(note?" · "+note:""),member??undefined,requesters));
  return response;
}

export async function PATCH(req: NextRequest) {
  const invalid = invalidRequest(req);
  if (invalid) return invalid;
  const fail = (status: number, message: string) => NextResponse.json({message}, {status});
  const member = await currentUserId();
  if (!member) return fail(401, "로그인 후 참여해 주세요.");
  const input = await req.json().catch(() => null);
  if (input?.vote !== "agree" && input?.vote !== "disagree")
    return fail(400, "선택을 확인해 주세요.");

  const db = await syncReports();
  const report = db.reports.find(r => r.id === input.id);
  if (!report || !isRecentReport(report))
    return fail(409, "평가할 수 있는 시간이 지났어요.");
  const check = checkFor(report.id);
  if (owns(check,member,req.cookies.get(cookie)?.value))
    return fail(403, "본인 제보에는 참여할 수 없어요.");
  if (check.votes.has(member)) return fail(409, "이미 참여한 제보예요.");

  const place = placeFor(report.placeId);
  if(!place || !nearby(input.position,place))
    return fail(403, "장소와 GPS 정확도를 확인해 주세요.");

  const amount = input.vote==="agree" ? 1 : -1;
  if (hasDb) {
    try {
      const saved = await rpc<boolean>("vote_report",{
        p_id:report.id,p_member:member,p_delta:amount,p_window_ms:RECENT_REPORT_MS,
      });
      if (!saved) return fail(409,"이미 평가했거나 만료된 제보예요.");
    } catch {
      return fail(503,"평가를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
  } else {
    check.votes.set(member,input.vote);
    if(check.registered && check.author) applyVoteInMemory(check.author,report.placeId,report.status,amount);
  }
  return NextResponse.json({ok:true});
}
