"use client";

import { useEffect, useState } from "react";
import { getActiveReports, subscribeReports } from "./reports";
import type { Report } from "./types";

/** 유효한 제보 목록. null 이면 아직 불러오는 중. 30초마다 만료도 다시 확인한다. */
export function useReports(): { reports: Report[] | null; error: boolean } {
  const [reports, setReports] = useState<Report[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      getActiveReports().then(
        (next) => {
          if (!alive) return;
          setReports(next);
          setError(false);
        },
        () => alive && setError(true),
      );
    load();
    const unsubscribe = subscribeReports(load);
    const timer = setInterval(load, 30_000);
    return () => {
      alive = false;
      unsubscribe();
      clearInterval(timer);
    };
  }, []);

  return { reports, error };
}
