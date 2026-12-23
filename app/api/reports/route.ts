import { awardCoinsInMemory, openedPlaces, unlockPlace } from "../coins/store";
import { hasDb, select, updateExpiry } from "../db";
import { getGuestState, GUEST_DAILY_LIMIT, listReports, saveReport } from "./store";
import { randomUUID } from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { verifyPlaceLocation, type PositionReading } from "@/lib/geo";
import { currentUserId } from "../auth/session";
import { notifyWatchers } from "../push/send";
import { listWatches, setWatch } from "../push/store";
import { features } from "@/lib/features";
import { getPlace, validNearby } from "@/lib/places";
import { STATUS, expiry, periods } from "@/lib/status";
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
    requests:new Map<string,Map<string,number>>(), hits:new Map<string,Map<string,number>>() };
}
type Verification = {
  author?: string;
  votes: Map<string, "agree" | "disagree">;
  confirmedAt?: string;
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
  for (const table of [db.requests, db.hits]) {
    for (const [place, people] of table) {
      for (const [id, until] of people) if (until <= time) people.delete(id);
      if (!people.size) table.delete(place);
    }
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
    const rows = await listReports((id,author)=>{checkFor(id).author=author;});
    const cached = new Map(db.reports.map(r => [r.id, r]));
    db.reports = rows.map(row => ({...cached.get(row.id), ...row}));
  }
  return db;
}

function owns(id:string, member:string|null, guest:string) {
  const author = checkFor(id).author;
  return !!author && (author === member || (/^[0-9a-f-]{36}$/.test(guest) && author === guest));
}

export async function GET(req: NextRequest) {
  const member = await currentUserId();
  const db = await syncReports();
  const guest = req.cookies.get(cookie)?.value ?? "";
  const state = hasDb && !member ? await getGuestState(guest) : null;
  const count = state?.count ?? db.counts.get(guest) ?? 0;
  const allowed = state ? new Map(Object.entries(state.access)) : views.get(guest);
  const visible = member ? db.reports : db.reports.filter(r => allowed?.has(r.placeId));
  const opened = member && visible.length ? await openedPlaces(member) : new Set<string>();
  const readable = (r:Entry) => opened.has(r.placeId) || owns(r.id,member,guest);
  const photo = req.nextUrl.searchParams.get("photo");
  if (photo) {
    const image = db.photos.get(photo);
    if (!image || !visible.some(r=>r.id===photo && readable(r))) return new Response(null,{status:404});
    return new Response(Buffer.from(image.split(",")[1],"base64"),{headers:{
      "Content-Type":"image/jpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"
    }});
  }
  const me = member ? account(member) : null;
  if (member && me) me.watch = new Set(await listWatches(member).catch(() => me.watch)); // 알림 표를 못 읽어도 지도는 보여준다.
  const demand: Record<string,number> = {};
  const requested:string[] = [];
  if (member) {
    for(const [place,people] of db.hits) {
      if(!db.reports.some(r=>r.placeId===place)) demand[place]=people.size;
    }
    for(const [place,people] of db.requests) {
      demand[place]=(demand[place]??0)+people.size*3;
      if(people.has(member)) requested.push(place);
    }
  }
  return NextResponse.json({
    extra:{places:[...db.places.values()], favorites:[...me?.favorites??[]],watch:[...me?.watch??[]],
      notices:me?.notices??[],demand,requested,
      requests:member ? Object.fromEntries([...db.requests].map(([id,set])=>[id,set.size])) : {}},
    access: member ? null : Object.fromEntries(allowed ?? []),
    reports: visible.map(r => {
      const check = checkFor(r.id);
      if (!readable(r)) return {
        id:r.id, placeId:r.placeId, status:r.status, createdAt:r.createdAt, expiresAt:r.expiresAt,
        nickname:"익명", own:false, locked:true, agree:0, disagree:0,
      };
      const agree = [...check.votes.values()].filter(v => v === "agree").length;
      return {
        ...r, photo:db.photos.has(r.id), nickname: "익명", agree, disagree: check.votes.size - agree,
        confirmedAt: check.confirmedAt,
        myVote: member ? check.votes.get(member) : undefined,
        own: owns(r.id,member,guest),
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

function announce(place:Place, text:string, author?:string, answered=false) {
  for (const [id, me] of dbState.accounts) {
    if (id===author || !(me.watch.has(place.id) || (answered && dbState.requests.get(place.id)?.has(id)))) continue;
    me.notices.unshift({id:randomUUID(),placeId:place.id,text:place.name+" · "+text});
    me.notices.splice(20);
  }
  if(answered) dbState.requests.delete(place.id);
}

export async function PUT(req:NextRequest) {
  const bad=invalidRequest(req);
  if(bad) return bad;
  const member=await currentUserId();
  if(!member) return new Response(null,{status:401});
  const data=await req.json().catch(()=>null);
  if(data?.action==="unlock"){
    const guest=req.cookies.get(cookie)?.value ?? "";
    const report=(await syncReports()).reports.find(r=>r.placeId===data.placeId && !owns(r.id,member,guest));
    if(!report) return new Response(null,{status:409});
    const ok=await unlockPlace(member,report.placeId,report.status);
    return NextResponse.json({ok},{status:ok?200:402});
  }
  const db=store(), me=account(member);
  if(data?.action==="clear") { me.notices=[]; return NextResponse.json({ok:true}); }
  const place=placeFor(data?.placeId,data?.place);
  if(!place || !["favorite","watch","request","hit"].includes(data.action)) return new Response(null,{status:400});
  if(!getPlace(place.id)) db.places.set(place.id,place);
  if(data.action==="watch" || data.action==="favorite"){
    const set=data.action==="watch"?me.watch:me.favorites;
    if(data.enabled) set.add(place.id); else set.delete(place.id);
    if(data.action==="watch") await setWatch(member,place.id,!!data.enabled);
  } else {
    const table=data.action==="request"?db.requests:db.hits;
    const set=table.get(place.id)??new Map<string,number>();
    if(data.enabled) set.set(member,Date.now()+30*60000); else set.delete(member);
    table.set(place.id,set);
  }
  return NextResponse.json({ok:true});
}

export async function DELETE(req:NextRequest) {
  const bad=invalidRequest(req);
  if(bad) return bad;
  const member=await currentUserId();
  const id=req.nextUrl.searchParams.get("id")??"";
  const db=store(), author=checks.get(id)?.author;
  if(!author || (author!==member && author!==req.cookies.get(cookie)?.value)) return new Response(null,{status:403});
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

export async function POST(req: NextRequest) {
  const invalid = invalidRequest(req);
  if (invalid) return invalid;
  const input = await req.json().catch(() => null);
  const place=placeFor(input?.placeId,input?.place);
  if (!place ||
      typeof input.status !== "string" || !Object.hasOwn(STATUS, input.status))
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
    if (!hasDb) {
    const count = db.counts.get(id) ?? 0;
    if (count >= limit)
      return NextResponse.json({message:"오늘의 비회원 제보 5회를 모두 사용했어요."}, {status:429});
    db.counts.set(id, count + 1);
    const places = views.get(id) ?? new Map<string, number>();
    places.set(input.placeId, Date.now() + 30 * 60_000);
    views.set(id, places);
    }
  }
  const now = new Date();
  const expiresAt = expiry(input.status,now,minutes).toISOString();
  let id = randomUUID() as string;
  let coins = null;
  if (hasDb) {
    const reporter = member ? {userId: member} : {guestId: author!};
    const result = await saveReport(place.id, input.status, reporter, expiresAt);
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
  const response = NextResponse.json({ok:true, coins}, {status:201});
  if (newGuest) response.cookies.set(cookie, author!, {
    httpOnly:true, sameSite:"lax", secure:req.nextUrl.protocol === "https:", path:"/", maxAge:86400,
  });
  if (author) checkFor(id).author = author;
  if(!getPlace(place.id)) db.places.set(place.id,place);
  if(photo) db.photos.set(id,photo);
  db.reports.unshift({id, floor, facility, note, minutes, nickname: "익명", placeId:input.placeId, status:input.status,
    createdAt:now.toISOString(), expiresAt});
  const text=STATUS[input.status as ReportStatus].label;
  announce(place,text,member??undefined,true);
  after(()=>notifyWatchers(place,[floor,facility,text].filter(Boolean).join(" ")+(note?" · "+note:""),member??undefined));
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
  if (!report || db.reports.some(r => r.placeId === report.placeId && r.floor === report.floor && r.facility === report.facility && r.createdAt > report.createdAt))
    return fail(409, "제보가 바뀌었어요. 최신 상태를 확인해 주세요.");
  const check = checkFor(report.id);
  if (check.author && (check.author === member || check.author === req.cookies.get(cookie)?.value))
    return fail(403, "본인 제보에는 참여할 수 없어요.");
  if (check.votes.has(member)) return fail(409, "이미 참여한 제보예요.");
  if (!(await openedPlaces(member)).has(report.placeId)) return fail(403,"장소 평가를 먼저 열어 주세요.");

  const place = placeFor(report.placeId);
  if(!place || !nearby(input.position,place))
    return fail(403, "장소와 GPS 정확도를 확인해 주세요.");

  check.votes.set(member, input.vote);
  if (input.vote === "agree" && features.renewal) {
    const now = new Date();
    check.confirmedAt = now.toISOString();
    report.expiresAt = expiry(report.status, now,report.minutes).toISOString();
    if (hasDb) await updateExpiry(report.id, report.expiresAt);
    if(db.requests.has(place.id)) announce(place, "현장에서 확인했어요",member,true);
  }
  return NextResponse.json({ok:true});
}
