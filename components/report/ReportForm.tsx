"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DEMO_MODE, REPORT_RADIUS_M, distanceMeters, getMyPosition } from "@/lib/geo";
import { addReport } from "@/lib/reports";
import { STATUS } from "@/lib/status";
import type { Place, ReportStatus } from "@/lib/types";
import styles from "./report.module.css";

const BLOCKED: ReportStatus[] = ["unavailable", "sold_out"];
const CROWD: ReportStatus[] = ["crowd_low", "crowd_mid", "crowd_high"];
const NICKNAME_KEY = "nickname";

type Location = "checking" | "near" | "far" | "denied";
const LOCATION_TEXT: Record<Location, string> = {
  checking: "내 위치를 확인하는 중이에요",
  near: DEMO_MODE ? "시연 모드라 어디서든 제보할 수 있어요" : "장소 근처에 있어서 제보할 수 있어요",
  far: `${REPORT_RADIUS_M}m 안에 있을 때만 제보할 수 있어요`,
  denied: "위치를 확인할 수 없어요. 위치 권한을 허용하고 새로고침해 주세요",
};

export function ReportForm({ place }: { place: Place }) {
  const [status, setStatus] = useState<ReportStatus | null>(null);
  const [nickname, setNickname] = useState("");
  const [location, setLocation] = useState<Location>(DEMO_MODE ? "near" : "checking");
  const [phase, setPhase] = useState<"editing" | "sending" | "failed" | "done">("editing");

  useEffect(() => {
    let alive = true;
    // 저장된 닉네임은 브라우저에만 있으므로 화면이 뜬 뒤에 읽는다.
    Promise.resolve().then(() => {
      try {
        if (alive) setNickname(localStorage.getItem(NICKNAME_KEY) ?? "");
      } catch {
        // 저장소를 못 쓰는 브라우저면 매번 입력받는다.
      }
    });
    if (!DEMO_MODE) {
      getMyPosition().then(
        (me) => alive && setLocation(distanceMeters(me, place) <= REPORT_RADIUS_M ? "near" : "far"),
        () => alive && setLocation("denied"),
      );
    }
    return () => {
      alive = false;
    };
  }, [place]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const name = nickname.trim();
    if (!status || !name || location !== "near" || phase === "sending") return;
    setPhase("sending");
    try {
      await addReport({ placeId: place.id, status, nickname: name });
      try {
        localStorage.setItem(NICKNAME_KEY, name);
      } catch {
        // 저장 못 해도 제보는 끝났으므로 넘어간다.
      }
      setPhase("done");
    } catch {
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
        <label className={styles.nickname}>
          <span>닉네임</span>
          <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={12} placeholder="예: 배고픈너구리" />
        </label>
        <div className="bottom">
          <p className="muted" role="status">
            {phase === "failed" ? "제보를 올리지 못했어요. 다시 눌러주세요" : LOCATION_TEXT[location]}
          </p>
          <button className="primary" disabled={!status || !nickname.trim() || location !== "near" || phase === "sending"}>
            {phase === "sending" ? "올리는 중" : "제보하기"}
          </button>
        </div>
      </form>
    </main>
  );
}
