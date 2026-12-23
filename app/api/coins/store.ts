import { randomUUID } from "node:crypto";
import {
  COINS_PER_REPORT, COIN_COOLDOWN_MINUTES, WELCOME_COINS,
  type CoinAccount, type CoinEntry, type CoinReason, type CoinResult,
} from "@/lib/coins";
import type { ReportStatus } from "@/lib/types";
import { hasDb, rpc, select } from "../db";

type CoinRow = { id: string; place_id: string; status: CoinReason; amount: number; created_at: string };

const sum = (entries: CoinEntry[]) => entries.reduce((total, entry) => total + entry.amount, 0);

/** 첫 로그인 선물을 주고 밀린 환불을 처리한다. */
export async function openAccount(userId: string): Promise<void> {
  if (hasDb) await rpc("open_account", { p_user_id: userId, p_welcome: WELCOME_COINS });
  else if (!accounts.get(userId)?.some((entry) => entry.status === "welcome")) addEntryInMemory(userId, "", "welcome", WELCOME_COINS);
}

/** 내 코인과 내역(최신순) */
export async function getAccount(userId: string): Promise<CoinAccount> {
  await openAccount(userId).catch((error) => console.error("코인 계정 준비 실패", error)); // 04_requests.sql 실행 전에도 내역은 보여준다.
  if (!hasDb) {
    const entries = accounts.get(userId) ?? [];
    return { balance: sum(entries), entries: [...entries].reverse() };
  }
  const rows: CoinRow[] = [];
  for (;;) {
    const batch = await select<CoinRow>("coin_entries", {
      select: "id,place_id,status,amount,created_at",
      user_id: `eq.${userId}`,
      order: "created_at.asc,id.asc", limit:"500", offset:String(rows.length),
    });
    rows.push(...batch);
    if (batch.length < 500) break;
  }
  rows.reverse();
  const entries = rows.map((row) => ({
    id: row.id,
    placeId: row.place_id,
    status: row.status,
    amount: row.amount,
    createdAt: new Date(row.created_at).toISOString(),
  }));
  return { balance: sum(entries), entries };
}

// 아래는 Supabase 키가 없을 때만 쓰는 메모리 저장. 서버를 끄면 사라진다.
// Supabase를 쓸 때의 코인 지급은 supabase/schema.sql 의 add_report 가 한다.
const shared = globalThis as typeof globalThis & { campusCoins?: Map<string, CoinEntry[]> };
const accounts = (shared.campusCoins ??= new Map<string, CoinEntry[]>());

export function awardCoinsInMemory(userId: string, placeId: string, status: ReportStatus): CoinResult {
  const entries = accounts.get(userId) ?? [];
  const since = new Date(Date.now() - COIN_COOLDOWN_MINUTES * 60_000).toISOString();
  if (entries.some((entry) => entry.amount === COINS_PER_REPORT && entry.placeId === placeId && entry.createdAt > since)) {
    return { earned: 0, balance: sum(entries) };
  }
  const next = [
    ...entries,
    { id: randomUUID(), placeId, status, amount: COINS_PER_REPORT, createdAt: new Date().toISOString() },
  ];
  accounts.set(userId, next);
  return { earned: COINS_PER_REPORT, balance: sum(next) };
}

export function addEntryInMemory(userId: string, placeId: string, status: CoinReason, amount: number): void {
  const entry = { id: randomUUID(), placeId, status, amount, createdAt: new Date().toISOString() };
  accounts.set(userId, [...(accounts.get(userId) ?? []), entry]);
}

export const balanceInMemory = (userId: string) => sum(accounts.get(userId) ?? []);

export function applyVoteInMemory(userId:string, placeId:string, status:ReportStatus, amount:1|-1) {
  addEntryInMemory(userId, placeId, status, amount);
}
