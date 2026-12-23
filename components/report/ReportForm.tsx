"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  DEMO_MODE,
  MAX_GPS_ACCURACY_M,
  PLACE_RADIUS_M,
  getMyPosition,
  verifyPlaceLocation,
  type PositionReading,
} from "@/lib/geo";
import { addReport, getRemaining, LimitError } from "@/lib/reports";
import { STATUS } from "@/lib/status";
import type { Place, ReportStatus } from "@/lib/types";
import styles from "./report.module.css";

const BLOCKED: ReportStatus[] = ["unavailable", "sold_out"];
const CROWD: ReportStatus[] = ["crowd_low", "crowd_mid", "crowd_high"];

type Location = "checking" | "near" | "far" | "inaccurate" | "denied";
const LOCATION_TEXT: Record<Location, string> = {
  checking: "내 위치를 확인하는 중이에요",
  near: DEMO_MODE ? "시연 모드라 어디서든 제보할 수 있어요" : "장소 근처에 있어서 제보할 수 있어요",
  far: `세종대학교 캠퍼스 안에서 장소 ${PLACE_RADIUS_M}m 이내에 있을 때만 제보할 수 있어요`,
  inaccurate: `GPS 정확도가 ${MAX_GPS_ACCURACY_M}m 이내일 때만 제보할 수 있어요`,
  denied: "위치를 확인할 수 없어요. 위치 권한을 허용하고 새로고침해 주세요",
};

export function ReportForm({ place }: { place: Place }) {
  const [status, setStatus] = useState<ReportStatus | null>(null);
  const [location, setLocation] = useState<Location>(DEMO_MODE ? "near" : "checking");
  const [position, setPosition] = useState<PositionReading | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [limited, setLimited] = useState("");
  const [phase, setPhase] = useState<"editing" | "sending" | "failed" | "done">("editing");

  useEffect(() => {
    let alive = true;
    const refresh = () => getRemaining().then((value) => {
      if (alive) setRemaining(value);
    }).catch(() => {});
    refresh();
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 30000);
    if (!DEMO_MODE) {
      getMyPosition().then(
        (me) => {
          if (!alive) return;
          const result = verifyPlaceLocation(me, place);
          setPosition(result.allowed ? me : null);
          setLocation(result.allowed ? "near" : result.accurate ? "far" : "inaccurate");
        },
        () => alive && setLocation("denied"),
      );
    }
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      alive = false;
    };
  }, [place]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!status || location !== "near" || phase === "sending") return;
    setPhase("sending");
    try {
      await addReport({ placeId: place.id, status, location: position ?? undefined });
      setPhase("done");
    } catch (error) {
      if (error instanceof LimitError) {
        if (error.message.includes("5회")) setRemaining(0);
        else setLimited(error.message);
      }
      setPhase("failed");
    }
  }

  if (phase === "done") {
    return (
      <main className="page" style={{ justifyContent: "center" }}>
        <h1 className="title">지도에 올렸어요</h1>
        <p className="muted">다음 사람은 헛걸음하지 않을 거예요.</p>
        <Link href="/" className="primary">지도에서 보기</Link>
      </main>
    );
  }

  if (remaining === 0 || limited) {
    return (
      <main className="page" style={{ justifyContent: "center" }}>
        <h1 className="title">{limited || "오늘의 비회원 제보 5회를 모두 사용했어요."}</h1>
        <p className="muted">한국 시간 자정에 초기화돼요.</p>
        <Link href={`/login?from=/report/${place.id}`} className="primary">카카오 로그인</Link>
        <Link href="/">지도로 돌아가기</Link>
      </main>
    );
  }

  const option = (s: ReportStatus) => (
    <button
      key={s}
      type="button"
      aria-pressed={s === status}
      onClick={() => setStatus(s)}
      style={s === status ? { background: STATUS[s].bg, borderColor: STATUS[s].bg, color: STATUS[s].fg } : undefined}
    >
      <strong>{STATUS[s].label}</strong>
      <span>{STATUS[s].hint}</span>
    </button>
  );

  return (
    <main style={{ height: "100%" }}>
      <form className="page" onSubmit={submit}>
        <Link href={`/place/${place.id}`} className="back" aria-label="뒤로 가기">‹</Link>
        <div>
          <p className={styles.placeName}>{place.name}</p>
          <h1 className="title">지금 어떤가요?</h1>
        </div>
        <section>
          <h2 className={styles.heading}>이용할 수 없어요</h2>
          <div className={styles.two}>{BLOCKED.map(option)}</div>
        </section>
        <section>
          <h2 className={styles.heading}>이용할 수 있어요</h2>
          <div className={styles.three}>{CROWD.map(option)}</div>
        </section>
        <div className="bottom">
          {remaining !== null && <p className="muted">오늘 남은 비회원 제보 {remaining}/5회</p>}
          <p className="muted" role="status">
            {phase === "failed" ? "제보를 올리지 못했어요. 다시 눌러주세요" : LOCATION_TEXT[location]}
          </p>
          <button className="primary" disabled={!status || location !== "near" || phase === "sending"}>
            {phase === "sending" ? "올리는 중" : "제보하기"}
          </button>
        </div>
      </form>
    </main>
  );
}
