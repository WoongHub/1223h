"use client";

import Link from "next/link";
import { CATEGORY_LABEL, STATUS, timeAgo } from "@/lib/status";
import type { Place } from "@/lib/types";
import { useReports } from "@/lib/useReports";
import styles from "./report.module.css";

export function PlaceDetail({ place }: { place: Place }) {
  const { reports, error, access } = useReports();
  const locked = access !== null && !access[place.id];
  const mine = reports?.filter((r) => r.placeId === place.id) ?? [];
  const latest = mine[0];
  const info = latest && STATUS[latest.status];
  const count = mine.filter((r) => r.status === latest?.status).length;

  return (
    <main className="page">
      <Link href="/" className="back" aria-label="지도로 돌아가기">‹</Link>
      <div>
        <h1 className="title">{place.name}</h1>
        <p className="muted">{CATEGORY_LABEL[place.category]}</p>
      </div>

      {error && <p className="muted">제보를 불러오지 못했어요. 잠시 뒤 다시 시도할게요.</p>}
      {!error && reports === null && <p className="muted">제보를 불러오는 중이에요.</p>}
      {reports !== null && locked && (
        <section>
          <Link href={`/login?from=/place/${place.id}`} className="primary">로그인하고 실시간 상태 보기</Link>
          <p className="muted">직접 제보하면 이 장소를 30분간 볼 수 있어요.</p>
        </section>
      )}
      {reports !== null && !locked && !latest && <p className="muted">아직 제보가 없어요. 첫 제보를 남겨주세요.</p>}
      {latest && info && (
        <>
          <section className={styles.current} style={{ background: info.bg, color: info.fg }}>
            <strong>{info.label}</strong>
            <span>{timeAgo(latest.createdAt)} 제보 · 같은 제보 {count}건</span>
            <small>{info.blocked ? "오늘 자정에 지도에서 사라져요" : "제보 30분 뒤에 지도에서 사라져요"}</small>
          </section>
          <section>
            <h2 className={styles.heading}>최근 제보</h2>
            <ul className={styles.list}>
              {mine.map((r) => (
                <li key={r.id}>
                  <i style={{ background: STATUS[r.status].bg }} aria-hidden="true" />
                  <span>
                    <strong>{STATUS[r.status].label}</strong>
                    <span className="muted">익명</span>
                  </span>
                  <span className="muted">{timeAgo(r.createdAt)}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <div className="bottom">
        <Link href={`/report/${place.id}`} className="primary">지금 상태 제보하기</Link>
      </div>
    </main>
  );
}
