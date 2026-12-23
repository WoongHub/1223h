"use client";

import Link from "next/link";
import { COINS_PER_REPORT, COIN_COOLDOWN_MINUTES } from "@/lib/coins";
import { getPlace } from "@/lib/places";
import { STATUS, timeAgo } from "@/lib/status";
import { CoinIcon } from "@/components/coin/CoinIcon";
import styles from "@/components/coin/coin.module.css";
import { useCoins } from "@/components/coin/useCoins";

export function CreditHistory() {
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
        <h1 className="title">내 크레딧</h1>
        <p className={styles.balance}>
          <CoinIcon size={52} />
          <b>{account?.balance ?? "-"}</b>
        </p>
        <p className="muted">
          제보 한 번에 {COINS_PER_REPORT}크레딧을 받아요.
          <br />
          같은 장소는 {COIN_COOLDOWN_MINUTES}분에 한 번만 받을 수 있어요.
        </p>
      </div>

      <section>
        <h2 className={styles.heading}>적립·사용 내역</h2>
        {error && <p className="muted">크레딧을 불러오지 못했어요. 새로고침해 주세요.</p>}
        {!error && account?.entries.length === 0 && (
          <p className="muted">아직 내역이 없어요. 첫 제보를 남겨보세요.</p>
        )}
        <ul className={styles.list}>
          {account?.entries.map((entry) => (
            <li key={entry.id}>
              <span>
                <strong>{getPlace(entry.placeId)?.name ?? "기타 장소"}</strong>
                <span className="muted">{entry.amount < 0 ? "장소 평가 열람" : STATUS[entry.status].label+" 제보"} · {timeAgo(entry.createdAt)}</span>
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
