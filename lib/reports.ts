// 제보 저장소. 지금은 브라우저 메모리에만 저장돼서 새로고침하면 예시로 돌아간다.
// TODO(팀원 2): 아래 세 함수의 이름과 형식은 그대로 두고 안쪽만 Supabase로 바꾸기.
//   화면 코드는 이 세 함수만 쓰므로 다른 파일은 고칠 필요가 없다.

import { getExpiresAt } from "./status";
import type { Report, ReportStatus } from "./types";

function sample(id: string, placeId: string, status: ReportStatus, nickname: string, minutesAgo: number): Report {
  const createdAt = new Date(Date.now() - minutesAgo * 60_000);
  return {
    id,
    placeId,
    status,
    nickname,
    createdAt: createdAt.toISOString(),
    expiresAt: getExpiresAt(status, createdAt).toISOString(),
  };
}

let reports: Report[] = [
  sample("s1", "student-hall-cafeteria", "sold_out", "배고픈너구리", 12),
  sample("s2", "student-hall-cafeteria", "sold_out", "공강요정", 18),
  sample("s3", "library-printer", "unavailable", "과제마감", 35),
  sample("s4", "sample-cafe", "crowd_high", "줄서는중", 5),
  sample("s5", "reading-room-1", "crowd_low", "새벽공부", 9),
  sample("s6", "sample-gimbap", "crowd_mid", "김밥러버", 14),
];
const listeners = new Set<() => void>();

/** 아직 만료되지 않은 제보를 최신순으로 */
export async function getActiveReports(): Promise<Report[]> {
  const now = new Date().toISOString();
  return reports
    .filter((r) => r.expiresAt > now)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function addReport(input: {
  placeId: string;
  status: ReportStatus;
  nickname: string;
}): Promise<void> {
  const createdAt = new Date();
  reports = [
    ...reports,
    {
      ...input,
      id: `local-${createdAt.getTime()}-${reports.length}`,
      createdAt: createdAt.toISOString(),
      expiresAt: getExpiresAt(input.status, createdAt).toISOString(),
    },
  ];
  listeners.forEach((notify) => notify());
}

/** 제보가 바뀔 때마다 onChange를 부른다. 반환값을 부르면 구독이 끝난다. */
export function subscribeReports(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}
