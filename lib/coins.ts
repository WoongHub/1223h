import type { ReportStatus } from "./types";

export const COINS_PER_REPORT = 10;
export const COIN_COOLDOWN_MINUTES = 30;
/** 첫 로그인 선물 */
export const WELCOME_COINS = 30;
/** 상황 요청에 내는 코인과, 답을 기다리는 시간. 답이 없으면 돌려받는다. */
export const REQUEST_COST = 30;
export const REQUEST_MINUTES = 30;
/** 요청된 곳에 제보하면 기본 코인에 더해 받는 코인 */
export const ANSWER_REWARD = 15;

/** 제보로 받은 코인은 그 제보의 상태를, 나머지는 이유를 적는다. */
export type CoinReason = ReportStatus | "welcome" | "request" | "answer" | "refund";

export type CoinEntry = {
  id: string;
  placeId: string;
  status: CoinReason;
  amount: number;
  createdAt: string; // ISO 8601 (UTC)
};

/** 제보 한 번의 결과. earned 가 0 이면 같은 장소에서 최근에 이미 받은 것. bonus 는 상황 요청에 답해서 더 받은 것. */
export type CoinResult = { earned: number; balance: number; bonus?: number };

export type CoinAccount = { balance: number; entries: CoinEntry[] };

/** 내 코인. 로그인하지 않았으면 null. */
export async function getMyCoins(): Promise<CoinAccount | null> {
  const response = await fetch("/api/coins", { cache: "no-store" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("코인 조회 실패");
  return response.json();
}
