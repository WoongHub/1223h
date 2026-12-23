import { ANSWER_REWARD, REQUEST_COST, REQUEST_MINUTES } from "@/lib/coins";
import { addEntryInMemory, balanceInMemory, openAccount } from "../coins/store";
import { hasDb, rpc } from "../db";

/** counts: 장소별로 답을 기다리는 요청 수, mine: 내가 요청한 장소 */
export type RequestBoard = { counts: Record<string, number>; mine: string[] };
/** requesters: 답을 받은 사람들, bonus: 답한 사람이 받은 코인 */
export type Answer = { requesters: string[]; bonus: number };

// Supabase 키가 없을 때만 쓰는 메모리 저장. 장소 → 요청한 사람 → 마감 시각
const shared = globalThis as typeof globalThis & { campusRequests?: Map<string, Map<string, number>> };
const memory = (shared.campusRequests ??= new Map());

/** 시간 안에 답이 없던 요청의 코인을 돌려준다. */
export function settleInMemory(): void {
  for (const [placeId, people] of memory) {
    for (const [userId, until] of people) {
      if (until > Date.now()) continue;
      people.delete(userId);
      addEntryInMemory(userId, placeId, "refund", REQUEST_COST);
    }
    if (!people.size) memory.delete(placeId);
  }
}

/** 코인을 내고 상황을 요청한다. 코인이 모자라면 false */
export async function createRequest(userId: string, placeId: string): Promise<boolean> {
  settleInMemory();
  await openAccount(userId);
  if (hasDb) {
    return rpc("create_request", {
      p_user_id: userId, p_place_id: placeId, p_cost: REQUEST_COST, p_minutes: REQUEST_MINUTES,
    });
  }
  const people = memory.get(placeId) ?? new Map<string, number>();
  if (people.has(userId)) return true;
  if (balanceInMemory(userId) < REQUEST_COST) return false;
  people.set(userId, Date.now() + REQUEST_MINUTES * 60_000);
  memory.set(placeId, people);
  addEntryInMemory(userId, placeId, "request", -REQUEST_COST);
  return true;
}

/** 요청을 취소하고 코인을 돌려받는다. */
export async function cancelRequest(userId: string, placeId: string): Promise<void> {
  if (hasDb) return rpc("cancel_request", { p_user_id: userId, p_place_id: placeId });
  if (memory.get(placeId)?.delete(userId)) addEntryInMemory(userId, placeId, "refund", REQUEST_COST);
}

/** 제보가 올라온 장소의 요청을 끝내고 답한 회원에게 보상을 준다. 비회원이면 reporterId 는 null */
export async function answerRequests(placeId: string, reporterId: string | null): Promise<Answer> {
  if (hasDb) return rpc("answer_requests", { p_place_id: placeId, p_user_id: reporterId, p_reward: ANSWER_REWARD });
  settleInMemory();
  const people = memory.get(placeId);
  const requesters = [...(people?.keys() ?? [])].filter((id) => id !== reporterId);
  for (const id of requesters) people?.delete(id);
  if (!requesters.length || !reporterId) return { requesters, bonus: 0 };
  addEntryInMemory(reporterId, placeId, "answer", ANSWER_REWARD);
  return { requesters, bonus: ANSWER_REWARD };
}

export async function getBoard(userId: string): Promise<RequestBoard> {
  if (hasDb) return rpc("request_board", { p_user_id: userId });
  settleInMemory();
  const open = [...memory].filter(([, people]) => people.size);
  return {
    counts: Object.fromEntries(open.map(([placeId, people]) => [placeId, people.size])),
    mine: open.filter(([, people]) => people.has(userId)).map(([placeId]) => placeId),
  };
}
