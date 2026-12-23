import { randomUUID } from "node:crypto";
import { COINS_PER_REPORT, COIN_COOLDOWN_MINUTES, type CoinAccount, type CoinEntry, type CoinResult } from "@/lib/coins";
import type { ReportStatus } from "@/lib/types";

// 서버 메모리에만 저장돼서 서버를 끄면 사라진다.
// TODO: Supabase로 바꿀 때 아래 두 함수의 이름과 형식은 그대로 두고 안쪽만 고치기.
const shared = globalThis as typeof globalThis & { campusCoins?: Map<string, CoinEntry[]> };
const accounts = (shared.campusCoins ??= new Map<string, CoinEntry[]>());

const sum = (entries: CoinEntry[]) => entries.reduce((total, entry) => total + entry.amount, 0);

export async function getAccount(userId: string): Promise<CoinAccount> {
  const entries = accounts.get(userId) ?? [];
  return { balance: sum(entries), entries: [...entries].reverse() };
}

export async function awardCoins(userId: string, placeId: string, status: ReportStatus): Promise<CoinResult> {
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
