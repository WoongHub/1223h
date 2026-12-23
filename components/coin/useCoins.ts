"use client";

import { useEffect, useState } from "react";
import { getMyCoins, type CoinAccount } from "@/lib/coins";
import { subscribeReports } from "@/lib/reports";

/** 내 코인. null 이면 아직 불러오는 중이거나 로그인하지 않은 것. */
export function useCoins(): { account: CoinAccount | null; error: boolean } {
  const [account, setAccount] = useState<CoinAccount | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      getMyCoins().then(
        (next) => {
          if (!alive) return;
          setAccount(next);
          setError(false);
        },
        () => alive && setError(true),
      );
    load();
    window.addEventListener("focus", load);
    const unsubscribe = subscribeReports(load);
    return () => {
      alive = false;
      unsubscribe();
      window.removeEventListener("focus", load);
    };
  }, []);

  return { account, error };
}
