"use client";

import { useEffect, useState } from "react";
import { verifyReport, type VerifiedReport, type Vote } from "@/lib/reports";
import { verifyPlaceLocation, type PositionReading } from "@/lib/geo";
import { STATUS, timeAgo } from "@/lib/status";
import type { Place } from "@/lib/types";
import styles from "./report.module.css";

export function useVoteLocation(place: Place, active: boolean) {
  const [position, setPosition] = useState<PositionReading | null>(null);
  useEffect(() => {
    if (!active || !navigator.geolocation) return;
    const watch = navigator.geolocation.watchPosition(
      ({coords}) => setPosition({lat:coords.latitude, lng:coords.longitude, accuracyMeters:coords.accuracy}),
      () => setPosition(null),
      {enableHighAccuracy:true, maximumAge:5000, timeout:15000}
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [active]);
  return !!(active && position && verifyPlaceLocation(position,place).allowed);
}

export function Verification({ report, enabled }: { report: VerifiedReport; enabled: boolean }) {
  const [submitted,setSubmitted] = useState<Vote>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(vote: Vote) {
    setBusy(true);
    setError("");
    try {
      await verifyReport(report.id, vote);
      setSubmitted(vote);
    } catch (e) {
      setError(e instanceof TypeError ? "연결을 확인해 주세요." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const selected = report.myVote ?? submitted;
  return <div className={styles.rating}>
    <div className={styles.votes}>
      {(["agree","disagree"] as const).map(vote => {
        const label = vote === "agree" ? "좋아요" : "싫어요";
        const count = report[vote] + Number(!report.myVote && submitted === vote);
        return <button key={vote} type="button" aria-pressed={selected === vote}
          aria-label={`${timeAgo(report.createdAt)} ${STATUS[report.status].label} ${label} ${count}개`}
          disabled={!enabled || busy || report.own || !!selected} onClick={()=>submit(vote)}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
            <path transform={vote==="disagree"?"rotate(180 12 12)":undefined}
              d="M3 10h4v11H3z M7 10l4-5 1-3c2 0 3 1 3 3l-1 4h5a2 2 0 0 1 2 2.5l-2 8A2 2 0 0 1 17 21H7z"/>
          </svg>{count}
        </button>;
      })}
    </div>
    {error && <small role="alert">{error}</small>}
  </div>;
}
