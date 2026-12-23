"use client";

import Link from "next/link";
import { useState } from "react";
import { PLACES } from "@/lib/places";
import { CATEGORY_LABEL, STATUS, timeAgo } from "@/lib/status";
import type { PlaceCategory } from "@/lib/types";
import { useReports } from "@/lib/useReports";
import { KakaoMap } from "./KakaoMap";
import styles from "./map.module.css";
import { PreviewMap } from "./PreviewMap";

const FILTERS: ("all" | PlaceCategory)[] = ["all", "campus", "restaurant", "cafe"];
const KAKAO_KEY = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;

export function MapScreen({ user }: { user: string | null }) {
  const { reports, error, access } = useReports();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [query, setQuery] = useState("");

  // 목록이 최신순이므로 처음 찾은 제보가 그 장소의 현재 상태
  const pins = PLACES.filter(
    (p) => (filter === "all" || p.category === filter) && p.name.includes(query.trim()),
  ).map((place) => ({ place, locked: access !== null && !access[place.id], report: reports?.find((r) => r.placeId === place.id) }));
  const blocked = pins.filter((p) => p.report && STATUS[p.report.status].blocked);

  return (
    <main className={styles.screen}>
      <div className={styles.mapArea}>
        {KAKAO_KEY ? <KakaoMap appKey={KAKAO_KEY} pins={pins} /> : <PreviewMap pins={pins} />}
        <div className={styles.top}>
          {/* TODO(지웅): 카카오 장소 검색으로 바꾸기. 지금은 등록된 장소 이름만 거른다. */}
          <div style={{display:"flex",gap:8}}>
          <input style={{minWidth:0}}
            className={styles.search}
            type="search"
            aria-label="장소 검색"
            placeholder="어디 가려고 해요?"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {user ? <form action="/api/auth/kakao/logout" method="post"><button className={styles.account} title={user + "님"}>로그아웃</button></form> : <Link className={styles.account} href="/login">로그인</Link>}
          </div>
          <div className={styles.filters}>
            {FILTERS.map((f) => (
              <button key={f} type="button" aria-pressed={f === filter} onClick={() => setFilter(f)}>
                {f === "all" ? "전체" : CATEGORY_LABEL[f]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <section className={styles.sheet}>
        {access !== null && reports !== null && (
          <div>
            <h1><Link href="/login">로그인하고 실시간 상태 보기 →</Link></h1>
            <p className="muted">직접 제보한 장소는 로그인 없이 30분간 볼 수 있어요.</p>
          </div>
        )}
        {(access === null || blocked.length > 0) && <h1>지금 가면 헛걸음해요</h1>}
        {error && <p className="muted">제보를 불러오지 못했어요. 잠시 뒤 다시 시도할게요.</p>}
        {!error && reports === null && <p className="muted">제보를 불러오는 중이에요.</p>}
        {!error && reports !== null && access === null && blocked.length === 0 && (
          <p className="muted">헛걸음 제보가 없어요. 가본 곳을 눌러 상태를 알려주세요.</p>
        )}
        <ul>
          {blocked.map(({ place, report }) => (
            <li key={place.id}>
              <Link href={`/place/${place.id}`} className={styles.row}>
                <span>
                  <strong>{place.name}</strong>
                  <span className="muted">{timeAgo(report!.createdAt)} 제보</span>
                </span>
                <span
                  className={styles.badge}
                  style={{ background: STATUS[report!.status].bg, color: STATUS[report!.status].fg }}
                >
                  {STATUS[report!.status].label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="muted">지도에서 장소를 누르면 제보할 수 있어요.</p>
      </section>
    </main>
  );
}
