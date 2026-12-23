"use client";

import { ReportDone } from "@/components/coin/ReportDone";
import type { CoinResult } from "@/lib/coins";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  MAX_GPS_ACCURACY_M,
  PLACE_RADIUS_M,
  getMyPosition,
  verifyPlaceLocation,
  type PositionReading,
} from "@/lib/geo";
import { addReport, getReportLimits, LimitError } from "@/lib/reports";
import { COIN_COOLDOWN_MINUTES } from "@/lib/coins";
import { features } from "@/lib/features";
import { Photo } from "./Photo";
import { STATUS, periods } from "@/lib/status";
import type { Place, ReportStatus } from "@/lib/types";
import styles from "./report.module.css";

const CROWD: ReportStatus[] = ["crowd_low", "crowd_mid", "crowd_high"];

type Location = "checking" | "near" | "far" | "inaccurate" | "denied";
const LOCATION_TEXT: Record<Location, string> = {
  checking: "내 위치를 확인하는 중이에요",
  near: "장소 근처에 있어서 제보할 수 있어요",
  far: `장소 ${PLACE_RADIUS_M}m 이내에 있을 때만 제보할 수 있어요`,
  inaccurate: `GPS 정확도가 ${MAX_GPS_ACCURACY_M}m 이내일 때만 제보할 수 있어요`,
  denied: "위치를 확인할 수 없어요. 위치 권한을 허용하고 새로고침해 주세요",
};

export function ReportForm({ place, close, saved, initialFloor="", initialFacility="" }: { place: Place; close?:()=>void; saved?:()=>void; initialFloor?:string; initialFacility?:string }) {
  const [coins,setCoins]=useState<CoinResult|null>(null);
  const [floor,setFloor]=useState(initialFloor);
  const [facility,setFacility]=useState(initialFacility);
  const [note,setNote]=useState("");
  const [photo,setPhoto]=useState<string>();
  const [processing,setProcessing]=useState(false);
  const [minutes,setMinutes]=useState(0);
  const [status, setStatus] = useState<ReportStatus | null>(null);
  const [location, setLocation] = useState<Location>("checking");
  const [position, setPosition] = useState<PositionReading | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [limited, setLimited] = useState("");
  const [retryAt,setRetryAt] = useState(0);
  const [now,setNow] = useState(()=>Date.now());
  const secondsLeft = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const cooling = secondsLeft > 0;
  const countdown = secondsLeft >= 60
    ? `${Math.floor(secondsLeft / 60)}분 ${String(secondsLeft % 60).padStart(2, "0")}초`
    : `${secondsLeft}초`;
  useEffect(()=>{
    if (!cooling) return;
    const timer=setInterval(()=>setNow(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[cooling]);
  const [phase, setPhase] = useState<"editing" | "sending" | "failed" | "done">("editing");

  useEffect(() => {
    let alive = true;
    const refresh = () => getReportLimits(place.id).then((value) => {
      if (!alive) return;
      setRemaining(value.remaining);
      setRetryAt(value.retryAt);
      setNow(Date.now());
    }).catch(() => {});
    refresh();
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 30000);
    getMyPosition().then(
      (me) => {
        if (!alive) return;
        const result = verifyPlaceLocation(me, place);
        setPosition(result.allowed ? me : null);
        setLocation(result.allowed ? "near" : result.accurate ? "far" : "inaccurate");
      },
      () => alive && setLocation("denied"),
    );
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      alive = false;
    };
  }, [place]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (cooling || processing || !status || location !== "near" || phase === "sending") return;
    setPhase("sending");
    try {
      const reward = await addReport({place, note:note.trim()||undefined,photo,minutes:minutes||undefined,
        floor:floor||undefined,facility:facility.trim()||undefined,placeId: place.id, status, location: position ?? undefined });
      setCoins(reward);
      setPhase("done");
    } catch (error) {
      if (error instanceof LimitError) {
        if (error.retryAt) {
          setRetryAt(error.retryAt);
          setNow(Date.now());
          setPhase("editing");
          return;
        }
        if (error.message.includes("5회")) setRemaining(0);
        else setLimited(error.message);
      }
      setPhase("failed");
    }
  }

  if (phase === "done") {
    return <ReportDone coins={coins} placeId={place.id} onMap={saved}/>;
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
        {close ? <button type="button" className="plainBack" onClick={close}>‹ 돌아가기</button> : <Link href={`/place/${place.id}`} className="back" aria-label="뒤로 가기">‹</Link>}
        <div>
          <p className={styles.placeName}>{place.name}</p>
          <h1 className="title">지금 어떤가요?</h1>
        </div>
        <section>
          <h2 className={styles.heading}>이용할 수 없어요</h2>
          <div className={styles.single}>{option("unavailable")}</div>
        </section>
        <section>
          <h2 className={styles.heading}>이용할 수 있어요</h2>
          <div className={styles.three}>{CROWD.map(option)}</div>
        </section>
        {place.id==="dongcheon-gwan-library" && features.floors && <div className="fieldRow">
          <select aria-label="층" value={floor} onChange={e=>setFloor(e.target.value)}>
            <option value="">건물 전체</option>
            {[...new Set(["지하3층","지하2층","지하1층",...Array.from({length:20},(_,i)=>(i+1)+"층"),...(initialFloor?[initialFloor]:[])])].map(f=><option key={f}>{f}</option>)}
          </select>
          <input placeholder="세부 시설 (선택)" maxLength={32} value={facility} onChange={e=>setFacility(e.target.value)}/>
        </div>}
        <input className="noteInput" value={note} onChange={e=>setNote(e.target.value)} maxLength={120} placeholder="현장 상황을 한 줄로 남겨 주세요 (선택)"/>
        {features.duration && <label className="fieldRow">유지 시간<select value={minutes} onChange={e=>setMinutes(Number(e.target.value))}>
          <option value={0}>자동</option>{periods.map(n=><option key={n} value={n}>{n}분</option>)}
        </select></label>}
        {features.photos && <Photo change={setPhoto} busy={setProcessing}/>}
        <div className="bottom">
          {remaining !== null && <p className="muted">오늘 남은 비회원 제보 {remaining}/5회</p>}
          <p className="muted" role="status">
            {cooling ? `같은 장소에는 ${COIN_COOLDOWN_MINUTES}분에 한 번만 제보할 수 있어요.` :
              phase === "failed" ? "제보를 올리지 못했어요. 다시 눌러주세요" : LOCATION_TEXT[location]}
          </p>
          <button className="primary" disabled={cooling || processing || !status || location !== "near" || phase === "sending"}>
            {cooling ? `${countdown} 후 다시 제보 가능` : phase === "sending" ? "올리는 중" : "제보하기"}
          </button>
        </div>
      </form>
    </main>
  );
}
