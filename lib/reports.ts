import type { Report, ReportStatus } from "./types";
import type { PositionReading } from "./geo";

const listeners = new Set<() => void>();

export async function readReports() {
  const response = await fetch("/api/reports", {cache:"no-store"});
  if (!response.ok) throw new Error("제보 조회 실패");
  return response.json() as Promise<{reports: Report[]; remaining: number | null; access: Record<string, number> | null}>;
}

export async function getActiveReports() {
  return (await readReports()).reports;
}

export async function getRemaining() {
  return (await readReports()).remaining;
}

export class LimitError extends Error {}

export async function addReport(input: {
  placeId: string;
  status: ReportStatus;
  location?: PositionReading;
}) {
  const response = await fetch("/api/reports", {
    method: "POST",
    headers: {"Content-Type":"application/json"},
    body: JSON.stringify(input),
  });
  if (response.status === 429) throw new LimitError((await response.json()).message);
  if (!response.ok) throw new Error("제보 등록 실패");
  listeners.forEach((notify) => notify());
}

/** 제보가 바뀔 때마다 onChange를 부른다. 반환값을 부르면 구독이 끝난다. */
export function subscribeReports(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}
