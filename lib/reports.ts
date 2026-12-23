import type { CoinResult } from "./coins";
import { getMyPosition, type PositionReading } from "./geo";
import type { Place, Report, ReportStatus } from "./types";

const listeners = new Set<() => void>();

export async function readReports() {
  const response = await fetch("/api/reports", {cache:"no-store"});
  if (!response.ok) throw new Error("제보 조회 실패");
  return response.json() as Promise<{extra:Extra;reports: VerifiedReport[]; remaining: number | null; access: Record<string, number> | null}>;
}

export async function getActiveReports() {
  return (await readReports()).reports;
}

export async function getRemaining() {
  return (await readReports()).remaining;
}

export async function getReportLimits(placeId:string) {
  const response = await fetch("/api/reports?limitPlace="+encodeURIComponent(placeId),{cache:"no-store"});
  if(!response.ok) throw new Error("제보 가능 시간 조회 실패");
  return response.json() as Promise<{remaining:number|null; retryAt:number}>;
}

export class LimitError extends Error {
  constructor(message:string, readonly retryAt?:number) { super(message); }
}

export async function addReport(input: {
  placeId: string;
  status: ReportStatus;
  location?: PositionReading;
  place?:Place; note?:string; floor?:string; facility?:string; photo?:string; minutes?:number;
}) {
  const response = await fetch("/api/reports", {
    method: "POST",
    headers: {"Content-Type":"application/json"},
    body: JSON.stringify(input),
  });
  if (response.status === 429) {
    const {message,retryAt}=await response.json();
    throw new LimitError(message,retryAt);
  }
  if (!response.ok) throw new Error("제보 등록 실패");
  listeners.forEach((notify) => notify());
  return ((await response.json()) as {coins: CoinResult | null}).coins;
}

/** 제보가 바뀔 때마다 onChange를 부른다. 반환값을 부르면 구독이 끝난다. */
export function subscribeReports(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export type Vote = "agree" | "disagree";
export type VerifiedReport = Report & {
  note?:string; floor?:string; facility?:string; photo?:boolean; minutes?:number;
  agree: number;
  disagree: number;
  myVote?: Vote;
  own: boolean;
  confirmedAt?: string;
};

export async function verifyReport(id: string, vote: Vote) {
  const position = await getMyPosition().catch(() => null);
  if (!position) throw new Error("위치 권한을 허용한 뒤 다시 시도해 주세요.");
  const response = await fetch("/api/reports", {
    method: "PATCH",
    headers: {"Content-Type":"application/json"},
    body: JSON.stringify({id, vote, position}),
  });
  listeners.forEach(notify => notify());
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message ?? "저장하지 못했어요. 다시 시도해 주세요.");
  }
}

export type Extra = {
  places: Place[]; favorites:string[]; watch:string[];
  notices:{id:string;placeId:string;text:string}[];
  demand:Record<string,number>; requests:Record<string,number>; requested:string[];
};
export async function updatePlace(action:"watch"|"request"|"favorite"|"hit"|"clear",place?:Place,enabled=true){
  const res=await fetch("/api/reports",{method:"PUT",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action,placeId:place?.id,place,enabled})});
  if(res.status===402)throw new LimitError((await res.json()).message);
  if(!res.ok)throw new Error("로그인 상태를 확인해 주세요.");
  listeners.forEach(fn=>fn());
}
export async function withdraw(id:string){
  const res=await fetch("/api/reports?id="+encodeURIComponent(id),{method:"DELETE",headers:{"Content-Type":"application/json"}});
  if(!res.ok)throw new Error("제보를 철회할 수 없어요.");
  listeners.forEach(fn=>fn());
}
