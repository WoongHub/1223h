"use client";

import { useState } from "react";
import { verifyReport, type VerifiedReport, type Vote } from "@/lib/reports";
import { DEMO_MODE, PLACE_RADIUS_M } from "@/lib/geo";
import styles from "./report.module.css";

export function Verification({ report }: { report: VerifiedReport }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(vote: Vote) {
    setBusy(true);
    setError("");
    try {
      await verifyReport(report.id, vote);
    } catch (e) {
      setError(e instanceof TypeError ? "연결을 확인해 주세요." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const hint = report.own ? "내 제보는 다른 사람이 확인할 수 있어요."
    : report.myVote === "agree" ? "현장 확인을 반영했어요."
    : report.myVote === "disagree" ? "달라요를 반영했어요. 아래에서 현재 상태를 제보할 수 있어요."
    : busy ? "확인하고 있어요…"
    : error || (DEMO_MODE ? "시연 모드 · 위치 제한 없이 한 번만 참여할 수 있어요."
      : `장소에서 ${PLACE_RADIUS_M}m 이내일 때 한 번만 참여할 수 있어요.`);

  return (
    <section>
      <h2 className={styles.heading}>지금도 이런가요?</h2>
      <div className={styles.votes}>
        {(["agree", "disagree"] as const).map(vote => (
          <button key={vote} type="button" aria-pressed={report.myVote === vote}
            disabled={busy || report.own || !!report.myVote}
            onClick={() => submit(vote)}>
            {report.myVote === vote && "✓ "}
            {vote === "agree" ? "맞아요" : "달라요"} <b>{report[vote]}</b>
          </button>
        ))}
      </div>
      <p className="muted" role="status">{hint}</p>
    </section>
  );
}
