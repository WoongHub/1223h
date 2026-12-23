import Link from "next/link";
import { COINS_PER_REPORT, COIN_COOLDOWN_MINUTES, type CoinResult } from "@/lib/coins";
import { CoinIcon } from "./CoinIcon";
import styles from "./coin.module.css";

/** 제보 완료 화면. coins 가 null 이면 비회원. */
export function ReportDone({ coins, placeId, onMap }: { onMap?: () => void; coins: CoinResult | null; placeId: string }) {
  const bonus = coins?.bonus ?? 0;
  const total = (coins?.earned ?? 0) + bonus;
  return (
    <main className="page">
      <div className={styles.done}>
        {total > 0 && (
          <>
            <CoinIcon size={104} />
            <p className={styles.earned}>+{total} 코인</p>
          </>
        )}
        <h1 className="title">지도에 올렸어요</h1>
        <p className="muted">다음 사람은 헛걸음하지 않을 거예요.</p>
        {bonus > 0 && <p className="muted">상황 요청에 답해서 {bonus}코인을 더 받았어요.</p>}
        {coins !== null && total === 0 && (
          <p className="muted">같은 장소는 {COIN_COOLDOWN_MINUTES}분에 한 번만 코인을 받을 수 있어요.</p>
        )}
        {coins !== null && (
          <p className={styles.total}>
            <span>내 코인</span>
            <b>{coins.balance}</b>
          </p>
        )}
        {coins === null && (
          <p className={styles.total}>
            <span>로그인하면 다음 제보부터 {COINS_PER_REPORT}코인을 받아요</span>
          </p>
        )}
      </div>
      <div className="bottom">
        {onMap ? <button className="primary" onClick={onMap}>지도에서 보기</button> : <Link href="/" className="primary">지도에서 보기</Link>}
        {coins !== null ? (
          <Link href="/coins" className={styles.secondary}>코인 내역 보기</Link>
        ) : (
          <Link href={`/login?from=/place/${placeId}`} className={styles.secondary}>카카오 로그인</Link>
        )}
      </div>
    </main>
  );
}
