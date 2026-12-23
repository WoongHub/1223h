import { randomUUID } from "node:crypto";
import { COINS_PER_REPORT, COIN_COOLDOWN_MINUTES, type CoinAccount, type CoinEntry, type CoinResult } from "@/lib/coins";
import type { ReportStatus } from "@/lib/types";
import { hasDb, select } from "../db";

type CoinRow = { id: string; place_id: string; status: ReportStatus; amount: number; created_at: string };

const sum = (entries: CoinEntry[]) => entries.reduce((total, entry) => total + entry.amount, 0);

/** 내 코인과 내역(최신순) */
export async function getAccount(userId: string): Promise<CoinAccount> {
  if (!hasDb) {
    const entries = accounts.get(userId) ?? [];
    return { balance: sum(entries), entries: [...entries].reverse() };
  }
  const rows = await select<CoinRow>("coin_entries", {
    select: "id,place_id,status,amount,created_at",
    user_id: `eq.${userId}`,
    order: "created_at.desc",
  });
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
  if (entries.some((entry) => entry.placeId === placeId && entry.createdAt > since)) {
    return { earned: 0, balance: sum(entries) };
  }
  const next = [
    ...entries,
    { id: randomUUID(), placeId, status, amount: COINS_PER_REPORT, createdAt: new Date().toISOString() },
  ];
  accounts.set(userId, next);
  return { earned: COINS_PER_REPORT, balance: sum(next) };
}
