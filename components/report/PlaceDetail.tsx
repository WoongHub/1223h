"use client";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { CATEGORY_LABEL, STATUS, timeAgo, conflict, isRecentReport } from "@/lib/status";
import type { Place } from "@/lib/types";
import { features as f } from "@/lib/features";
import { useReports } from "@/lib/useReports";
import { withdraw,updatePlace,LimitError,type VerifiedReport } from "@/lib/reports";
import { ANSWER_REWARD,COINS_PER_REPORT,REQUEST_COST,REQUEST_MINUTES } from "@/lib/coins";
import { Icon } from "../map/Icon";
import { PushStatus, usePush } from "../push/PushStatus";
import { Verification, useVoteLocation } from "./Verification";
import styles from "./report.module.css";

type Props={place:Place; initialFloor?:string; close?:()=>void; compose?:(floor:string,facility:string)=>void};
export function PlaceDetail({ place,initialFloor="",close,compose }:Props) {
  const {reports,error,access,extra}=useReports();
  const [floor,setFloor]=useState(initialFloor);
  const [facility,setFacility]=useState("");
  const [issue,setIssue]=useState("");
  const [confirm,setConfirm]=useState("");
  const push=usePush();
  const member=access===null, locked=!member && !access?.[place.id];
  const all=reports?.filter(r=>r.placeId===place.id)??[];
  const floors=[...new Set([initialFloor,...all.map(r=>r.floor??"")].filter(Boolean))];
  const onFloor=all.filter(r=>!floor||r.floor===floor);
  const facilities=[...new Set(onFloor.flatMap(r=>r.facility?[r.facility]:[]))];
  const mine=onFloor.filter(r=>!facility||facility===r.facility);
  const latest=mine[0];
  const recent=mine.filter(r=>isRecentReport(r));
  const [showAll,setShowAll]=useState(false);
  const canVote=useVoteLocation(place, member && f.verification && recent.some(r=>!r.own&&!r.myVote));
  const info=latest && STATUS[latest.status];
  const fav=extra.favorites.includes(place.id),watch=extra.watch.includes(place.id),asked=extra.requested.includes(place.id);
  const waiting=(extra.requests[place.id]??0)-(asked?1:0); // 나 말고 답을 기다리는 사람
  async function run(fn:Promise<void>){
    setIssue("");
    try{await fn;setConfirm("");}catch(e){setIssue(e instanceof LimitError?e.message:"처리하지 못했어요. 다시 시도해 주세요.");}
  }
  const remove=(r:VerifiedReport)=> f.withdraw && r.own && (confirm===r.id?
    <span><button onClick={()=>run(withdraw(r.id))}>철회 확인</button> <button onClick={()=>setConfirm("")}>취소</button></span>:
    <button onClick={()=>setConfirm(r.id)}>철회</button>);
  return <div className="page detail">
    <div className="line">
      <div><small>{CATEGORY_LABEL[place.category]}</small><h1 className="title">{place.name}</h1></div>
      {member&&f.favorites&&<button aria-label="즐겨찾기" aria-pressed={fav} onClick={()=>run(updatePlace("favorite",place,!fav))}><Icon name="star"/></button>}
      {close?<button aria-label="닫기" onClick={close}><Icon name="close"/></button>:<Link href="/">지도</Link>}
    </div>
    {error&&<p>제보를 불러오지 못했어요.</p>}
    {issue&&<p role="alert">{issue}</p>}
    {reports && locked && <Link className="primary" href={`/login?from=/place/${place.id}`}>로그인하고 실시간 상태 보기</Link>}
    {reports && !locked && <>
      {f.floors && floors.length>0 && <div className="rail">{["",...floors].map(x=><button key={x} aria-pressed={floor===x} onClick={()=>{setFloor(x);setFacility("")}}>{x||"전체 층"}</button>)}</div>}
      {facilities.length>0 && <div className="rail">{["",...facilities].map(x=><button key={x} aria-pressed={facility===x} onClick={()=>setFacility(x)}>{x||"전체 시설"}</button>)}</div>}
      {!latest && <p className="muted">아직 유효한 제보가 없어요.</p>}
      {latest && info && <>
        <section className={styles.current} style={{background:info.bg,color:info.fg}}>
          <div className="line"><strong>{info.label}</strong><span>{latest.floor} {latest.facility}</span></div>
          <span>{timeAgo(latest.confirmedAt??latest.createdAt)} {latest.confirmedAt?"확인":"제보"} · {new Date(latest.expiresAt).toLocaleTimeString("ko-KR",{timeZone:"Asia/Seoul",hour:"2-digit",minute:"2-digit",hourCycle:"h23"})}까지</span>
        </section>
        {f.conflicts&&conflict(mine)&&<p className="warn">제보가 엇갈려요. 현장 확인이 필요합니다.</p>}
        {latest.own&&!recent.length&&<div className="line">내 제보{remove(latest)}</div>}
        {f.timeline&&recent.length>0&&<details open key={floor+":"+facility}>
          <summary>최근 제보 {recent.length}건</summary>
          {(showAll?recent:recent.slice(0,3)).map(r=><div className="record" key={r.id}>
            <div className={styles.row}>
              <div><b>{STATUS[r.status].label}</b> <small>{timeAgo(r.createdAt)}</small>
                {(r.floor||r.facility)&&<div><small>{r.floor} {r.facility}</small></div>}
              </div>
              {f.verification&&<Verification report={r} enabled={canVote}/>}
            </div>
            {r.own&&<div className="line">내 제보{remove(r)}</div>}
            {r.note&&<p>{r.note}</p>}
            {r.photo&&(r.id===latest.id?<Image width={640} height={400} unoptimized className="evidence" alt="현장 사진" src={"/api/reports?photo="+r.id}/>:<a href={"/api/reports?photo="+r.id} target="_blank" rel="noreferrer">사진 보기 ↗</a>)}
          </div>)}
          {recent.length>3&&<button className={styles.more} aria-expanded={showAll} onClick={()=>setShowAll(!showAll)}>
            {showAll?"접기 ⌃":`나머지 ${recent.length-3}건 보기 ⌄`}
          </button>}
          {member&&recent.some(r=>!r.own&&!r.myVote)&&<small>{canVote?"제보마다 한 번만 평가할 수 있어요.":"제보할 수 있는 위치에서 평가할 수 있어요."}</small>}
        </details>}
      </>}
      {member && <div className="actions">
        {f.requests&&<button aria-pressed={asked} onClick={()=>{if(!asked&&push.state!=="on")push.turnOn();run(updatePlace("request",place,!asked))}}>{asked?"요청 취소":`상황 요청 · ${REQUEST_COST}코인`}</button>}
        {f.watch&&<button aria-pressed={watch} onClick={()=>{if(!watch&&push.state!=="on")push.turnOn();run(updatePlace("watch",place,!watch))}}><Icon name="bell"/>{watch?"알림 켜짐":"헛걸음 방지"}</button>}
      </div>}
      {asked&&<small>{REQUEST_MINUTES}분 안에 답이 없거나 취소하면 {REQUEST_COST}코인을 돌려드려요.</small>}
      {(watch||asked)&&<PushStatus {...push}/>}
      {waiting>0&&<p className={styles.wanted}>{waiting}명이 지금 상황을 궁금해해요. 제보하면 <b>+{COINS_PER_REPORT+ANSWER_REWARD}코인</b></p>}
    </>}
    {compose?<button className="primary" onClick={()=>compose(floor,facility)}>지금 상태 제보하기</button>:
      <Link href={`/report/${place.id}`} className="primary">지금 상태 제보하기</Link>}
  </div>
}
