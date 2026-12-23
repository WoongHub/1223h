import { randomUUID } from "node:crypto";
import { COINS_PER_REPORT, COIN_COOLDOWN_MINUTES, type CoinResult } from "@/lib/coins";
import { getExpiresAt } from "@/lib/status";
import type { Report, ReportStatus } from "@/lib/types";
import { awardCoinsInMemory } from "../coins/store";
import { hasDb, rpc, select } from "../db";

export const GUEST_DAILY_LIMIT = 5;
const GUEST_ACCESS_MS = 30 * 60_000;
const DAY = 86_400_000;
const KST = 9 * 3_600_000;

/** 오늘 0시(한국 시간) */
const dayStart = () => Math.floor((Date.now() + KST) / DAY) * DAY - KST;

/** 제보한 사람. 회원이면 userId, 비회원이면 guestId 만 있다. */
export type Reporter = { userId: string } | { guestId: string };

/** known: 최근에 제보한 적이 있는 비회원인지, access: 장소별로 볼 수 있는 마감 시각 */
export type GuestState = { known: boolean; count: number; access: Record<string, number> };

type StoredReport = Report & { guestId?: string };
type ReportRow = { id: string; place_id: string; status: ReportStatus; created_at: string; expires_at: string };

/** 아직 만료되지 않은 제보를 최신순으로 */
export async function listReports(): Promise<Report[]> {
  const now = new Date().toISOString();
  if (!hasDb) {
    return memory
      .filter((r) => r.expiresAt > now)
      .map(({ id, placeId, status, nickname, createdAt, expiresAt }) => ({ id, placeId, status, nickname, createdAt, expiresAt }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  const rows = await select<ReportRow>("reports", {
    select: "id,place_id,status,created_at,expires_at",
    expires_at: `gt.${now}`,
    order: "created_at.desc",
  });
  return rows.map((row) => ({
    id: row.id,
    placeId: row.place_id,
    status: row.status,
    nickname: "익명",
    createdAt: new Date(row.created_at).toISOString(),
    expiresAt: new Date(row.expires_at).toISOString(),
  }));
}

export async function getGuestState(guestId: string | undefined): Promise<GuestState> {
  if (!guestId || !/^[0-9a-f-]{36}$/.test(guestId)) return { known: false, count: 0, access: {} };
  const today = dayStart();
  const since = new Date(Math.min(today, Date.now() - GUEST_ACCESS_MS)).toISOString();
  const mine = hasDb
    ? (
        await select<Pick<ReportRow, "place_id" | "created_at">>("reports", {
          select: "place_id,created_at",
          guest_id: `eq.${guestId}`,
          created_at: `gte.${since}`,
          order: "created_at.asc",
        })
      ).map((row) => ({ placeId: row.place_id, at: Date.parse(row.created_at) }))
    : memory
        .filter((r) => r.guestId === guestId && r.createdAt >= since)
        .map((r) => ({ placeId: r.placeId, at: Date.parse(r.createdAt) }));

  const access: Record<string, number> = {};
  for (const { placeId, at } of mine) {
    if (at + GUEST_ACCESS_MS > Date.now()) access[placeId] = at + GUEST_ACCESS_MS;
  }
  return { known: mine.length > 0, count: mine.filter((r) => r.at >= today).length, access };
}

/** 제보를 저장한다. 비회원 하루 한도를 넘으면 limited. 비회원의 coins 는 null. */
export async function saveReport(
  placeId: string,
  status: ReportStatus,
  reporter: Reporter,
  expiry?: string,
): Promise<{ limited: true } | { limited: false; coins: CoinResult | null }> {
  const now = new Date();
  const expiresAt = expiry ?? getExpiresAt(status, now).toISOString();
  const userId = "userId" in reporter ? reporter.userId : null;
  const guestId = "guestId" in reporter ? reporter.guestId : null;

  if (hasDb) {
    return rpc("add_report", {
      p_place_id: placeId,
      p_status: status,
      p_expires_at: expiresAt,
      p_user_id: userId,
      p_guest_id: guestId,
      p_day_start: new Date(dayStart()).toISOString(),
      p_guest_limit: GUEST_DAILY_LIMIT,
      p_coins: COINS_PER_REPORT,
      p_cooldown_minutes: COIN_COOLDOWN_MINUTES,
    });
  }

  if (guestId && (await getGuestState(guestId)).count >= GUEST_DAILY_LIMIT) return { limited: true };
  memory.push({
    id: randomUUID(),
    placeId,
    status,
    nickname: "익명",
    createdAt: now.toISOString(),
    expiresAt,
    guestId: guestId ?? undefined,
  });
  return { limited: false, coins: userId ? awardCoinsInMemory(userId, placeId, status) : null };
}

// 아래는 Supabase 키가 없을 때만 쓰는 메모리 저장과 예시 제보. 서버를 끄면 예시로 돌아간다.
function sample(id: string, placeId: string, status: ReportStatus, minutesAgo: number): StoredReport {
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

const shared = globalThis as typeof globalThis & { campusReportList?: StoredReport[] };
const memory = (shared.campusReportList ??= [
  sample("s1", "cu-student", "sold_out", 12),
  sample("s2", "cu-student", "sold_out", 18),
  sample("s3", "emart-yulgok", "unavailable", 35),
  sample("s4", "cu-ai", "crowd_high", 5),
  sample("s5", "dongcheon-gwan-library", "crowd_low", 9),
  sample("s6", "emart-gwang", "crowd_mid", 14),
]);
