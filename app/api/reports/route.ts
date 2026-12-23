import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { currentUserId } from "../auth/session";
import { DEMO_MODE, verifyPlaceLocation } from "@/lib/geo";
import { getPlace } from "@/lib/places";
import { STATUS } from "@/lib/status";
import type { ReportStatus } from "@/lib/types";
import { getGuestState, GUEST_DAILY_LIMIT, listReports, saveReport } from "./store";

const cookie = "campus_guest";
const MAX_NEW_GUESTS_PER_IP = 30;

// 비회원 쿠키를 하루에 몇 번 새로 줬는지. 서버마다 따로 세는 느슨한 제한이다.
const shared = globalThis as typeof globalThis & { guestIssues?: { day: number; counts: Map<string, number> } };
function canIssueGuest(ip: string): boolean {
  const day = Math.floor((Date.now() + 9 * 3_600_000) / 86_400_000);
  if (shared.guestIssues?.day !== day) shared.guestIssues = { day, counts: new Map() };
  const { counts } = shared.guestIssues;
  const issued = counts.get(ip) ?? 0;
  if (issued >= MAX_NEW_GUESTS_PER_IP) return false;
  counts.set(ip, issued + 1);
  return true;
}

export async function GET(req: NextRequest) {
  const headers = { "Cache-Control": "private, no-store" };
  if (await currentUserId())
    return NextResponse.json({ access: null, reports: await listReports(), remaining: null }, { headers });

  const guest = await getGuestState(req.cookies.get(cookie)?.value);
  const reports = Object.keys(guest.access).length > 0 ? await listReports() : [];
  return NextResponse.json({
    access: guest.access,
    reports: reports.filter((r) => Object.hasOwn(guest.access, r.placeId)),
    remaining: Math.max(0, GUEST_DAILY_LIMIT - guest.count),
  }, { headers });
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
  const status = input.status as ReportStatus;

  const userId = await currentUserId();
  if (userId) {
    const result = await saveReport(place.id, status, { userId });
    return NextResponse.json({ ok: true, coins: result.limited ? null : result.coins }, { status: 201 });
  }

  const sent = req.cookies.get(cookie)?.value;
  let guestId = sent && (await getGuestState(sent)).known ? sent : null;
  const isNew = !guestId;
  if (!guestId) {
    // 로컬 서버는 루프백 전용. 신뢰하는 프록시에서만 별도 IP 헤더 사용.
    const ip = process.env.VERCEL ? req.headers.get("x-vercel-forwarded-for") : "localhost";
    if (!canIssueGuest(ip || "unknown"))
      return NextResponse.json({message:"새 비회원 접속이 많아요. 로그인 후 제보해 주세요."}, {status:429});
    guestId = randomUUID();
  }
  if ((await saveReport(place.id, status, { guestId })).limited)
    return NextResponse.json({message:"오늘의 비회원 제보 5회를 모두 사용했어요."}, {status:429});

  const response = NextResponse.json({ ok: true, coins: null }, { status: 201 });
  if (isNew)
    response.cookies.set(cookie, guestId, {
      httpOnly:true, sameSite:"lax", secure:req.nextUrl.protocol === "https:",
      path:"/", maxAge:86400,
    });
  return response;
}
