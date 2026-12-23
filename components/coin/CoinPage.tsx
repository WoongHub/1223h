"use client";

import Link from "next/link";
import { ANSWER_REWARD, COINS_PER_REPORT, COIN_COOLDOWN_MINUTES, REQUEST_COST, type CoinEntry } from "@/lib/coins";
import { getPlace } from "@/lib/places";
import { STATUS, timeAgo } from "@/lib/status";
import type { ReportStatus } from "@/lib/types";
import { CoinIcon } from "./CoinIcon";
import styles from "./coin.module.css";
import { useCoins } from "./useCoins";

const REASON = { welcome: "첫 로그인 선물", request: "상황 요청", answer: "상황 요청에 답변", refund: "상황 요청 환불" };

function reason({ status, amount }: CoinEntry): string {
  if (status in REASON) return REASON[status as keyof typeof REASON];
  const vote = amount === 1 ? " · 좋아요" : amount === -1 ? " · 싫어요" : "";
  return `${STATUS[status as ReportStatus].label} 제보${vote}`;
}

export function CoinPage() {
  const { account, error } = useCoins();

  return (
    <main className="page">
      <div className={styles.bar}>
        <Link href="/" className="back" aria-label="지도로 돌아가기">‹</Link>
        <form action="/api/auth/kakao/logout" method="post">
          <button className={styles.logout}>로그아웃</button>
        </form>
      </div>
      <div>
        <h1 className="title">내 코인</h1>
        <p className={styles.balance}>
          <CoinIcon size={52} />
          <b>{account?.balance ?? "-"}</b>
        </p>
        <p className="muted">
          제보 한 번에 {COINS_PER_REPORT}코인을 받아요.
          <br />
          같은 장소는 {COIN_COOLDOWN_MINUTES}분에 한 번만 받을 수 있어요.
          <br />
          상황 요청에는 {REQUEST_COST}코인을 쓰고, 요청된 곳에 제보하면 {ANSWER_REWARD}코인을 더 받아요.
        </p>
      </div>

      <section>
        <h2 className={styles.heading}>코인 내역</h2>
        {error && <p className="muted">코인을 불러오지 못했어요. 새로고침해 주세요.</p>}
        {!error && account?.entries.length === 0 && (
          <p className="muted">아직 받은 코인이 없어요. 첫 제보를 남겨보세요.</p>
        )}
        <ul className={styles.list}>
          {account?.entries.map((entry) => (
            <li key={entry.id}>
              <span>
                <strong>{entry.status === "welcome" ? "반가워요" : getPlace(entry.placeId.replace(/^unlock:/, ""))?.name ?? "기타 장소"}</strong>
                <span className="muted">{reason(entry)} · {timeAgo(entry.createdAt)}</span>
              </span>
              <b>{entry.amount > 0 ? "+" : ""}{entry.amount}</b>
            </li>
          ))}
        </ul>
      </section>

      <div className="bottom">
        <Link href="/" className="primary">제보하러 가기</Link>
      </div>
    </main>
  );
}
