"use client";

import { useEffect, useState } from "react";
import { readReports, subscribeReports } from "./reports";
import type { Extra, VerifiedReport } from "./reports";

/** 유효한 제보 목록. null 이면 아직 불러오는 중. 5초마다 만료도 다시 확인한다. */
export function useReports() {
  const [reports, setReports] = useState<VerifiedReport[] | null>(null);
  const [access, setAccess] = useState<Record<string, number> | null>({});
  const [extra,setExtra]=useState<Extra>({places:[],favorites:[],watch:[],notices:[],demand:{},requests:{},requested:[]});
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    let version = 0;
    let expiry: ReturnType<typeof setTimeout>;
    const load = () => {
      const request = ++version;
      return readReports().then(
        (next) => {
          if (!alive || request !== version) return;
          clearTimeout(expiry);
          setReports(next.reports);
          setExtra(next.extra);
          setAccess(next.access);
          const until = Math.min(...Object.values(next.access ?? {}));
          if (Number.isFinite(until)) {
            expiry = setTimeout(() => {
              setAccess({});
              setReports(null);
              load();
            }, Math.max(1000, until - Date.now()));
          }
          setError(false);
        },
        () => {
          if (!alive || request !== version) return;
          setReports(null);
          setAccess({});
          setError(true);
        },
      );
    };
    load();
    window.addEventListener("focus", load);
    const unsubscribe = subscribeReports(load);
    const timer = setInterval(load, 5_000);
    return () => {
      alive = false;
      unsubscribe();
      window.removeEventListener("focus", load);
      clearTimeout(expiry);
      clearInterval(timer);
    };
  }, []);

  return { reports, error, access, extra };
}
