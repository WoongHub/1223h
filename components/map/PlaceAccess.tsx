"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";
import { PLACE_PRICE } from "@/app/credits";
import { useReports } from "@/lib/useReports";
import { useCoins } from "../coin/useCoins";
import { PlaceDetail } from "../report/PlaceDetail";

type Props = ComponentProps<typeof PlaceDetail>;

export function PlaceAccess(props: Props) {
  const { reports, access, error } = useReports();
  const { place, close, compose, initialFloor } = props;
  const locked = reports?.some(r => r.placeId === place.id && "locked" in r && r.locked);
  if (error) return <div className="page"><p>평가를 불러오지 못했어요.</p><Link href="/">지도</Link></div>;
  if (!reports) return <div className="page">평가 확인 중…</div>;
  if (!locked) return <PlaceDetail {...props}/>;
  return <div className="page detail">
    <div className="line">
      <h1 className="title">{place.name}</h1>
      {close ? <button onClick={close}>닫기</button> : <Link href="/">지도</Link>}
    </div>
    <p>이 장소의 평가와 사진을 한 번 열면 다음부터는 무료로 볼 수 있어요.</p>
    {reports.filter(r => r.placeId === place.id && r.own).map(r =>
      <div key={r.id}>내 제보 · {r.note || "메모 없음"}
        {r.photo && <a href={"/api/reports?photo="+r.id}> 사진 보기</a>}
      </div>)}
    {access === null ? <Purchase placeId={place.id}/> : <Link href="/login" className="primary">로그인하고 평가 열기</Link>}
    {compose ? <button onClick={()=>compose(initialFloor ?? "","")}>지금 상태 제보하기</button> :
      <Link href={"/report/"+place.id}>지금 상태 제보하기</Link>}
  </div>;
}

function Purchase({placeId}:{placeId:string}) {
  const {account,error} = useCoins();
  const [busy,setBusy] = useState(false);
  const [issue,setIssue] = useState("");
  const shortage = account ? PLACE_PRICE-account.balance : 0;
  async function purchase(){
    setBusy(true);
    setIssue("");
    try {
      const response = await fetch("/api/reports", {
        method:"PUT", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"unlock",placeId}),
      });
      if (!response.ok) {
        setIssue(response.status===402 ? "크레딧이 부족해요." : response.status===409 ?
          "열람할 평가가 없어요." : "열람하지 못했어요. 다시 시도해 주세요.");
      }
    } catch {
      setIssue("연결을 확인해 주세요. 다시 눌러도 중복 차감되지 않아요.");
    } finally {
      window.dispatchEvent(new Event("focus"));
      setBusy(false);
    }
  }
  return <>
    <div className="line"><strong>보유 크레딧</strong><span>{error?"조회 실패":account?.balance ?? "조회 중…"}</span></div>
    <button className="primary" disabled={busy || error || !account || shortage>0} onClick={purchase}>
      {busy?"열고 있어요…":PLACE_PRICE+" 크레딧으로 평가 열기"}
    </button>
    {shortage>0 && <p className="muted">{shortage}크레딧이 더 필요해요. 제보하면 크레딧을 받을 수 있어요.</p>}
    {issue && <p role="alert">{issue}</p>}
  </>;
}
