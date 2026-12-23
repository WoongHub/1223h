import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { currentUser, currentUserId } from "../auth/session";
import { awardCoins } from "../coins/store";
import { DEMO_MODE, verifyPlaceLocation } from "@/lib/geo";
import { getPlace } from "@/lib/places";
import { getExpiresAt, STATUS } from "@/lib/status";
import type { Report, ReportStatus } from "@/lib/types";

function sample(id: string, placeId: string, status: ReportStatus, minutesAgo: number): Report {
  const createdAt = new Date(Date.now() - minutesAgo * 60_000);
  return {
    id,
    placeId,
    status,
    nickname: "익명",
    createdAt: createdAt.toISOString(),
    expiresAt: getExpiresAt(status, createdAt).toISOString(),
  };
}

const samples: Report[] = [
  sample("s1", "student-hall-cafeteria", "sold_out", 12),
  sample("s2", "student-hall-cafeteria", "sold_out", 18),
  sample("s3", "library-printer", "unavailable", 35),
  sample("s4", "sample-cafe", "crowd_high", 5),
  sample("s5", "reading-room-1", "crowd_low", 9),
  sample("s6", "sample-gimbap", "crowd_mid", 14),
];

// 단일 서버 시연용. 날짜별 한도만 자정에 초기화하고 유효한 제보는 유지한다.
const limit = 5;
const cookie = "campus_guest";
const day = () => Math.floor((Date.now() + 9 * 3600000) / 86400000);
function initial() {
  return { day: day(), counts: new Map<string, number>(), issues: new Map<string, number>(), reports: [...samples] };
}
const shared = globalThis as typeof globalThis & { campusReports?: ReturnType<typeof initial>; guestViews?: Map<string, Map<string, number>> };
const views = shared.guestViews ??= new Map<string, Map<string, number>>();
function store() {
  const db = shared.campusReports ??= initial();
  const today = day();
  if (db.day !== today) {
    db.day = today;
    db.counts.clear();
    db.issues.clear();
  }
  const time = Date.now();
  for (const [guest, places] of views) {
    for (const [place, until] of places) if (until <= time) places.delete(place);
    if (!places.size) views.delete(guest);
  }
  const now = new Date(time).toISOString();
  db.reports = db.reports.filter(r => r.expiresAt > now);
  return db;
}

export async function GET(req: NextRequest) {
  const member = await currentUser();
  const db = store();
  const guest = req.cookies.get(cookie)?.value ?? "";
  const count = db.counts.get(guest) ?? 0;
  const allowed = views.get(guest);
  const visible = member ? db.reports : db.reports.filter(r => allowed?.has(r.placeId));
  return NextResponse.json({
    access: member ? null : Object.fromEntries(allowed ?? []),
    reports: visible.map(r => ({...r, nickname: "익명"})).sort((a,b) => b.createdAt.localeCompare(a.createdAt)),
    remaining: member ? null : limit - count,
  }, {headers: {"Cache-Control":"private, no-store"}});
}

export async function POST(req: NextRequest) {
  if (req.headers.get("origin") !== (process.env.KAKAO_ORIGIN || "http://localhost:3000")
      || req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return new Response(null, {status:403});
  const input = await req.json().catch(() => null);
  const place = getPlace(input?.placeId);
  if (!place ||
      typeof input.status !== "string" || !Object.hasOwn(STATUS, input.status))
    return new Response(null, {status:400});
  const location = input.location;
  const validLocation = location &&
    typeof location.lat === "number" && Number.isFinite(location.lat) &&
    typeof location.lng === "number" && Number.isFinite(location.lng) &&
    typeof location.accuracyMeters === "number" && Number.isFinite(location.accuracyMeters);
  if (!DEMO_MODE && (!validLocation || !verifyPlaceLocation(location, place).allowed))
    return new Response(null, {status:403});

  const member = await currentUserId();
  const db = store();
  const response = NextResponse.json({ok:true, coins:null}, {status:201});
  if (!member) {
    let id = req.cookies.get(cookie)?.value;
    if (!id || (!db.counts.has(id) && !views.has(id))) {
      // 로컬 서버는 루프백 전용. 신뢰하는 프록시에서만 별도 IP 헤더 사용.
      const ip = process.env.VERCEL ? req.headers.get("x-vercel-forwarded-for") : "localhost";
      const bucket = ip || "unknown";
      const issued = db.issues.get(bucket) ?? 0;
      if (issued >= 30)
        return NextResponse.json({message:"새 비회원 접속이 많아요. 로그인 후 제보해 주세요."}, {status:429});
      db.issues.set(bucket, issued + 1);
      id = randomUUID();
      response.cookies.set(cookie, id, {
        httpOnly:true, sameSite:"lax", secure:req.nextUrl.protocol === "https:",
        path:"/", maxAge:86400,
      });
    }
    const count = db.counts.get(id) ?? 0;
    if (count >= limit)
      return NextResponse.json({message:"오늘의 비회원 제보 5회를 모두 사용했어요."}, {status:429});
    db.counts.set(id, count + 1);
    const places = views.get(id) ?? new Map<string, number>();
    places.set(input.placeId, Date.now() + 30 * 60_000);
    views.set(id, places);
  }
  const now = new Date();
  db.reports.push({id: randomUUID(), nickname: "익명", placeId:input.placeId, status:input.status,
    createdAt:now.toISOString(), expiresAt:getExpiresAt(input.status,now).toISOString()});
  if (member)
    return NextResponse.json({ok:true, coins:await awardCoins(member, input.placeId, input.status)}, {status:201});
  return response;
}
