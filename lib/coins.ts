import type { ReportStatus } from "./types";

export const COINS_PER_REPORT = 10;
export const COIN_COOLDOWN_MINUTES = 30;

export type CoinEntry = {
  id: string;
  placeId: string;
  status: ReportStatus;
  amount: number;
  createdAt: string; // ISO 8601 (UTC)
};

/** 제보 한 번의 결과. earned 가 0 이면 같은 장소에서 최근에 이미 받은 것. */
export type CoinResult = { earned: number; balance: number };

export type CoinAccount = { balance: number; entries: CoinEntry[] };

/** 내 코인. 로그인하지 않았으면 null. */
export async function getMyCoins(): Promise<CoinAccount | null> {
  const response = await fetch("/api/coins", { cache: "no-store" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("코인 조회 실패");
  return response.json();
}
