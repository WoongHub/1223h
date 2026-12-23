"use client";

import Link from "next/link";
import { CoinIcon } from "./CoinIcon";
import styles from "./coin.module.css";
import { useCoins } from "./useCoins";

export function CoinChip() {
  const { account } = useCoins();
  return (
    <Link href="/coins" className={styles.chip} aria-label={account ? `내 코인 ${account.balance}개` : "내 코인"}>
      <CoinIcon size={24} />
      <b>{account?.balance ?? "-"}</b>
    </Link>
  );
}
