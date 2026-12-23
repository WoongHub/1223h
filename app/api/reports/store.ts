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
const cooldownMs = COIN_COOLDOWN_MINUTES * 60_000;
const sharedLimits = globalThis as typeof globalThis & { reportCooldowns?: Map<string,number> };
const cooldowns = sharedLimits.reportCooldowns ??= new Map<string,number>();
const keyFor = (who:Reporter, placeId:string) =>
  JSON.stringify(["userId" in who ? "u" : "g", "userId" in who ? who.userId : who.guestId, placeId]);

// 철회되거나 지도에서 만료된 제보도 등록 시각을 기준으로 제한한다.
export function localRetryAt(who:Reporter, placeId:string) {
  const now = Date.now();
  for (const [key,until] of cooldowns) if (until <= now) cooldowns.delete(key);
  return cooldowns.get(keyFor(who,placeId)) ?? 0;
}

export function recordLocalReport(who:Reporter, placeId:string) {
  cooldowns.set(keyFor(who,placeId), Date.now()+cooldownMs);
}

export async function reportRetryAt(who:Reporter, placeId:string) {
  if (!hasDb) return localRetryAt(who,placeId);
  const [row] = await select<{created_at:string}>("reports", {
    select:"created_at",place_id:"eq."+placeId,
    ...("userId" in who ? {user_id:"eq."+who.userId} : {guest_id:"eq."+who.guestId}),
    created_at:"gt."+new Date(Date.now()-cooldownMs).toISOString(),order:"created_at.desc",limit:"1",
  });
  return row ? Date.parse(row.created_at)+cooldownMs : 0;
}

/** known: 최근에 제보한 적이 있는 비회원인지, access: 장소별로 볼 수 있는 마감 시각 */
export type GuestState = { known: boolean; count: number; access: Record<string, number> };

type StoredReport = Report & { guestId?: string };
type ReportRow = { id: string; place_id: string; status: ReportStatus; created_at: string; expires_at: string; user_id:string|null; guest_id:string|null };

/** 아직 만료되지 않은 제보를 최신순으로 */
export async function listReports(onAuthor?: (id:string,author:string,member:boolean)=>void): Promise<Report[]> {
  const now = new Date().toISOString();
  if (!hasDb) {
    return memory
      .filter((r) => r.expiresAt > now)
      .map(({ id, placeId, status, nickname, createdAt, expiresAt }) => ({ id, placeId, status, nickname, createdAt, expiresAt }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  const rows = await select<ReportRow>("reports", {
    select: "id,place_id,status,created_at,expires_at,user_id,guest_id",
    expires_at: `gt.${now}`,
    order: "created_at.desc",
  });
  for (const row of rows) {
    const author = row.user_id ?? row.guest_id;
    if (author) onAuthor?.(row.id,author,!!row.user_id);
  }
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
): Promise<{ limited: true; retryAt?:number } | { limited: false; coins: CoinResult | null }> {
  const now = new Date();
  const expiresAt = expiry ?? getExpiresAt(status, now).toISOString();
  const userId = "userId" in reporter ? reporter.userId : null;
  const guestId = "guestId" in reporter ? reporter.guestId : null;

  if (hasDb) {
    const retryAt = await reportRetryAt(reporter,placeId);
    if (retryAt > Date.now()) return {limited:true,retryAt};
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
  const retryAt = localRetryAt(reporter,placeId);
  if(retryAt) return {limited:true,retryAt};
  recordLocalReport(reporter,placeId);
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

const shared = globalThis as typeof globalThis & { campusReportList?: StoredReport[] };
const memory = (shared.campusReportList ??= [] as StoredReport[]);
