import { createHash, randomUUID } from "node:crypto";
import { COINS_PER_REPORT, COIN_COOLDOWN_MINUTES, type CoinAccount, type CoinEntry, type CoinResult } from "@/lib/coins";
import type { ReportStatus } from "@/lib/types";
import { hasDb, insertDebit, select } from "../db";
import { PLACE_PRICE } from "../../credits";

type CoinRow = { id: string; place_id: string; status: ReportStatus; amount: number; created_at: string };

const sum = (entries: CoinEntry[]) => entries.reduce((total, entry) => total + entry.amount, 0);

/** 내 코인과 내역(최신순) */
export async function getAccount(userId: string): Promise<CoinAccount> {
  if (!hasDb) {
    const entries = accounts.get(userId) ?? [];
    return { balance: sum(entries), entries: [...entries].reverse() };
  }
  const rows: CoinRow[] = [];
  for (;;) {
    const batch = await select<CoinRow>("coin_entries", {
      select: "id,place_id,status,amount,created_at",
      user_id: `eq.${userId}`,
      order: "created_at.asc,id.asc", offset:String(rows.length), limit:"500",
    });
    rows.push(...batch);
    if (batch.length < 500) break;
  }
  rows.reverse();
  const entries = rows.map((row) => ({
    id: row.id,
    placeId: row.amount < 0 ? row.place_id.replace(/^unlock:/, "") : row.place_id,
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
  if (entries.some((entry) => entry.amount > 0 && entry.placeId === placeId && entry.createdAt > since)) {
    return { earned: 0, balance: sum(entries) };
  }
  const next = [
    ...entries,
    { id: randomUUID(), placeId, status, amount: COINS_PER_REPORT, createdAt: new Date().toISOString() },
  ];
  accounts.set(userId, next);
  return { earned: COINS_PER_REPORT, balance: sum(next) };
}

export async function openedPlaces(userId: string) {
  if (hasDb) {
    const {entries} = await getAccount(userId);
    return new Set(entries.filter(e => e.amount < 0).map(e => e.placeId));
  }
  return new Set(accounts.get(userId)?.filter(e => e.amount < 0).map(e => e.placeId));
}

export async function unlockPlace(userId:string, placeId:string, status:ReportStatus) {
  if (hasDb) {
    // 같은 회원의 같은 순번 지출은 기본 키가 같아 동시 요청 중 하나만 성공한다.
    const {entries,balance} = await getAccount(userId);
    const debits = entries.filter(e => e.amount < 0);
    if (debits.some(e => e.placeId === placeId)) return true;
    if (balance < PLACE_PRICE) return false;
    const id = createHash("sha256").update(JSON.stringify(["unlock",userId,debits.length])).digest("hex").slice(0,32);
    try {
      // 제보 보상 대기 시간에 영향을 주지 않도록 열람 기록을 구분한다.
      await insertDebit({id,user_id:userId,place_id:"unlock:"+placeId,status,amount:-PLACE_PRICE});
    } catch (error) {
      if (!(await openedPlaces(userId)).has(placeId)) throw error;
    }
    return true;
  }
  // 잔액 확인부터 기록까지 비동기 호출 없이 처리한다.
  const entries = accounts.get(userId) ?? [];
  if (entries.some(e => e.placeId === placeId && e.amount < 0)) return true;
  if (sum(entries) < PLACE_PRICE) return false;
  entries.push({id:randomUUID(), placeId, status, amount:-PLACE_PRICE, createdAt:new Date().toISOString()});
  accounts.set(userId, entries);
  return true;
}
