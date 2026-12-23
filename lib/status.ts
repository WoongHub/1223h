import type { PlaceCategory, ReportStatus } from "./types";

type StatusInfo = { label: string; hint: string; bg: string; fg: string; blocked: boolean };

export const STATUS: Record<ReportStatus, StatusInfo> = {
  unavailable: { label: "이용 불가", hint: "휴무, 고장, 닫힘", bg: "#C62828", fg: "#FFFFFF", blocked: true },
  sold_out: { label: "재료 소진", hint: "메뉴가 다 팔림", bg: "#B45309", fg: "#FFFFFF", blocked: true },
  crowd_low: { label: "여유", hint: "바로 이용", bg: "#1B7F4B", fg: "#FFFFFF", blocked: false },
  crowd_mid: { label: "보통", hint: "조금 기다림", bg: "#FFD23F", fg: "#14202B", blocked: false },
  crowd_high: { label: "혼잡", hint: "오래 기다림", bg: "#6D3BC4", fg: "#FFFFFF", blocked: false },
};

export const CATEGORY_LABEL: Record<PlaceCategory, string> = {
  campus: "교내시설",
  restaurant: "음식점",
  cafe: "카페",
};

const MINUTE = 60_000;
export const RECENT_REPORT_MS = 30 * MINUTE;
export function isRecentReport(report: {createdAt:string}, now = Date.now()) {
  return Date.parse(report.createdAt) + RECENT_REPORT_MS > now;
}
const DAY = 24 * 60 * MINUTE;
const KST = 9 * 60 * MINUTE;

/** 이용 불가·재료 소진은 그날 자정(한국 시간), 혼잡도는 30분 뒤에 사라진다. */
export function getExpiresAt(status: ReportStatus, createdAt: Date): Date {
  if (!STATUS[status].blocked) return new Date(createdAt.getTime() + 30 * MINUTE);
  const kstDay = Math.floor((createdAt.getTime() + KST) / DAY);
  return new Date((kstDay + 1) * DAY - KST);
}

export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / MINUTE);
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  return `${Math.floor(minutes / 60)}시간 전`;
}

export const periods = [10, 20, 30, 60, 120] as const;
export function expiry(status: ReportStatus, when: Date, minutes?: number) {
  return minutes && periods.some(n => n === minutes)
    ? new Date(when.getTime() + minutes * MINUTE) : getExpiresAt(status, when);
}
export function conflict(reports: (import("./types").Report & {disagree:number; agree:number; floor?:string; facility?:string})[]) {
  const first = reports[0];
  return !!first && reports.slice(1).some(r =>
    r.floor === first.floor && r.facility === first.facility && r.status !== first.status &&
    Date.parse(first.createdAt)-Date.parse(r.createdAt) < 10 * MINUTE);
}
