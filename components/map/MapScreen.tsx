"use client";
import { CoinChip } from "@/components/coin/CoinChip";
import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import { PLACES, matches, searchParts } from "@/lib/places";
import { CATEGORY_LABEL, STATUS, conflict, timeAgo } from "@/lib/status";
import type { Place, PlaceCategory } from "@/lib/types";
import { useReports } from "@/lib/useReports";
import { updatePlace,withdraw } from "@/lib/reports";
import { CAMPUS_CENTER,distanceMeters,getMyPosition,verifyPlaceLocation,type LatLng } from "@/lib/geo";
import { features as f } from "@/lib/features";
import { briefing } from "@/lib/briefing";
import { PlaceDetail } from "../report/PlaceDetail";
import { ReportForm } from "../report/ReportForm";
import { KakaoMap, type View } from "./KakaoMap";
import { Icon } from "./Icon";
import { nearby } from "./search";
import styles from "./map.module.css";
import { PreviewMap } from "./PreviewMap";

const key=process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
const filters:("all"|PlaceCategory)[]=["all","campus","restaurant","cafe"];
type Panel="home"|"search"|"select"|"detail"|"report"|"profile"|"brief"|"favorites"|"demand";
export function MapScreen({user}:{user:string|null}){
  const {reports,error,extra,access}=useReports();
  const member=access===null;
  const [panel,set]=useState<Panel>("home");
  const [query,search]=useState("");
  const [filter,filterBy]=useState<typeof filters[number]>("all");
  const [remote,results]=useState<Place[]>([]);
  const [view,setView]=useState<View>();
  const [group,setGroup]=useState<Place[]>([]);
  const [limit,setLimit]=useState(40);
  const [message,msg]=useState("");
  const [place,choose]=useState<Place>();
  const [center,focusMap]=useState<LatLng>();
  const [scope,scopeTo]=useState({floor:"",facility:""});
  const [expanded,expand]=useState(false);
  const [toast,say]=useState("");
  const [previous,remember]=useState<Panel>("home");
  const pointer=useRef(0);
  const {term,floor}=searchParts(query);
  const searching=panel==="search"||panel==="select";
  const sheet=panel==="detail"||panel==="report"||panel==="profile"||panel==="brief";
  const additions=new Map([...extra.places,...remote,...(place?[place]:[])].map(p=>[p.id,p]));
  const places=[...PLACES,...[...additions.values()].filter(p=>p.id.startsWith("kakao-"))];
  const find=(id:string)=>places.find(p=>p.id===id);
  function home(){setGroup([]);set("home");search("");filterBy("all");expand(false);choose(undefined);results([]);msg("");}
  function open(p:Place,report=false){
    setGroup([]);choose(p);focusMap({...p});scopeTo({floor:p.id==="dongcheon-gwan-library"?floor:"",facility:""});
    remember(panel);set(report?"report":"detail");
    if(member && f.demand && !report)void updatePlace("hit",p).catch(()=>{});
  }
  function locateMe(){
    getMyPosition().then(p=>{
      focusMap({...p});
      const nearest=places
        .filter(place=>verifyPlaceLocation(p,place).allowed)
        .sort((a,b)=>distanceMeters(p,a)-distanceMeters(p,b))[0];
      if(nearest){
        open(nearest,true);
        say(`${nearest.name} 근처로 확인됐어요`);
      }else{
        say("30m 안의 장소를 찾지 못했어요. 위치 권한과 GPS 정확도를 확인해 주세요.");
      }
    },()=>say("위치 권한을 확인해 주세요."));
  }
  useEffect(()=>{
    if(!toast)return;
    const id=setTimeout(()=>say(""),3600);return()=>clearTimeout(id);
  },[toast]);
  useEffect(()=>{
    function keyDown(e:KeyboardEvent){if(e.key==="Escape")home()}
    window.addEventListener("keydown",keyDown);
    return()=>window.removeEventListener("keydown",keyDown);
  },[]);
  useEffect(()=>{
    let active=true;
    const timer=setTimeout(async()=>{
      results([]);msg("");
      if(!f.nearby||!key||!searching||filter==="campus"||!term||floor||PLACES.some(p=>(filter==="all"||filter===p.category)&&matches(p,term,f.aliases)))return;
      try{
        const rows=await nearby(term,filter);
        if(active)results(rows);
      }catch(e){if(active)msg((e as Error).message)}
    },350);
    return()=>{active=false;clearTimeout(timer)};
  },[term,filter,searching,floor]);
  const activeIds=new Set(reports?.map(r=>r.placeId));
  const origin=view??CAMPUS_CENTER;
  const distance=(p:Place)=>(p.lat-origin.lat)**2+0.63*(p.lng-origin.lng)**2;
  const inView=(p:Place)=>view ? p.lat>=view.south && p.lat<=view.north &&
    p.lng>=view.west && p.lng<=view.east : distance(p)<0.00002;
  const list=places.filter(p=>{
    if(panel==="favorites")return extra.favorites.includes(p.id);
    if(panel==="demand")return !!extra.demand[p.id];
    if(!searching)return p.category==="campus" || activeIds.has(p.id) || place?.id===p.id;
    if(filter!=="all" && filter!==p.category)return false;
    if(floor && p.category!=="campus")return false;
    if(!term)return p.category==="campus" || inView(p);
    return matches(p,term,f.aliases)||remote.some(r=>r.id===p.id);
  });
  if(searching)list.sort((a,b)=>distance(a)-distance(b));
  if(panel==="demand") list.sort((a,b)=>extra.demand[b.id]-extra.demand[a.id]);
  const pins=list.filter(p=>inView(p)||place?.id===p.id||(!searching&&activeIds.has(p.id))).map(p=>{
    const rows=reports?.filter(r=>r.placeId===p.id)??[];
    return {place:p,report:rows[0],warning:f.conflicts&&conflict(rows),demand:panel==="demand"?extra.demand[p.id]:0,
      selected:p.id===place?.id,open:()=>open(p,panel==="select")};
  }).sort((a,b)=>Number(!!b.report)-Number(!!a.report));
  const displayed=group.length?group:list;
  const visible=pins.filter(p=>p.report && STATUS[p.report.status].blocked);
  const ranked=briefing(reports??[]);
  const title=group.length?"이 위치의 장소":panel==="select"?"제보할 장소 선택":panel==="favorites"?"즐겨찾기":panel==="demand"?"제보가 필요한 곳":panel==="search"?"장소 검색":"지금 가면 헛걸음해요";
  function row(p:Place){
    const latest=reports?.find(r=>r.placeId===p.id),info=latest&&STATUS[latest.status];
    return <button key={p.id} className={styles.row} onClick={()=>open(p,panel==="select")}>
      <span><b>{p.name}</b><small>{CATEGORY_LABEL[p.category]}{latest?" · "+timeAgo(latest.confirmedAt??latest.createdAt):""}</small></span>
      {panel==="demand"?<b>요청 {extra.requests[p.id]??0} · 수요 {extra.demand[p.id]}</b>:info?<span className={styles.badge} style={{background:info.bg,color:info.fg}}>{info.label}</span>:<Icon name="arrow"/>}
    </button>
  }
  const mine=reports?.filter(r=>r.own)??[];
  return <main className={styles.screen}>
    <div className={styles.mapArea}>
      {key?<KakaoMap appKey={key} pins={pins} center={center} onView={setView} onGroup={rows=>{setLimit(40);setGroup(rows);if(panel!=="select")set("search");expand(true)}}/>:<PreviewMap pins={pins.slice(0,30)}/>}
      {!sheet&&<div className={styles.top}>
        <div className="searchBar">
          <Icon name="search"/>
          <input aria-label="장소 검색" placeholder={panel==="select"?"제보할 장소 검색":"어디 가려고 해요?"} value={query}
            onFocus={()=>{setGroup([]);if(panel!=="select")set("search")}}
            onChange={e=>{setGroup([]);search(e.target.value);results([]);setLimit(40)}}
            onKeyDown={e=>{if(e.key==="Enter"&&list.length)open(list[0],panel==="select")}}/>
          {panel==="home" && member && <CoinChip/>}
          {panel==="home"?<button aria-label="내 정보" className="avatar" onClick={()=>set("profile")}><Icon name="user"/>{extra.notices.length>0&&<i/>}</button>:
            <button aria-label="검색 닫기" onClick={home}><Icon name="close"/></button>}
        </div>
        <div className={styles.filters}>
          {filters.map(k=><button key={k} aria-pressed={filter===k} onClick={()=>{
            setGroup([]);filterBy(k);results([]);setLimit(40);if(panel!=="select")set(k==="all"&&!query?"home":"search");
          }}>{k==="all"?"전체":CATEGORY_LABEL[k]}</button>)}
        </div>
      </div>}
    </div>
    {!sheet&&<div className="mapTools">
      {member&&f.favorites&&<button aria-label="즐겨찾기 지도" aria-pressed={panel==="favorites"} onClick={()=>panel==="favorites"?home():(setGroup([]),set("favorites"))}><Icon name="star"/></button>}
      {member&&f.demand&&<button aria-label="제보 수요 지도" aria-pressed={panel==="demand"} onClick={()=>panel==="demand"?home():(setGroup([]),set("demand"))}><Icon name="request"/></button>}
      <button aria-label="내 위치" onClick={locateMe}><Icon name="target"/></button>
      {panel==="home"&&<button className="plus" onClick={()=>set("select")}><Icon name="add"/>제보</button>}
    </div>}
    {!sheet&&member&&extra.notices[0]&&<button className="notice" onClick={()=>set("profile")}><Icon name="bell"/>{extra.notices[0].text}</button>}
    <div className={sheet?"sheetLayer":"trayLayer"}>
    {sheet&&<button className="shade" aria-label="지도로 돌아가기" onClick={home}/>}
    <section key={panel} className={sheet?"drawer":"tray"+(expanded?" tall":"")} aria-label="장소 정보">
      <button className="grip" aria-label={sheet?"닫기":"목록 크기 변경"} onPointerDown={e=>{pointer.current=e.clientY;e.currentTarget.setPointerCapture(e.pointerId)}}
        onPointerUp={e=>{const dy=e.clientY-pointer.current;if(dy>55&&sheet)home();else if(!sheet&&Math.abs(dy)>20)expand(dy<0);pointer.current=dy}}
        onClick={e=>{if(e.detail===0||Math.abs(pointer.current)<15){if(sheet)home();else expand(!expanded)}}}><i/></button>
      {panel==="detail"&&place&&<PlaceDetail key={place.id} place={place} initialFloor={scope.floor} close={home}
        compose={(floor,facility)=>{scopeTo({floor,facility});remember("detail");set("report")}}/>}
      {panel==="report"&&place&&<ReportForm place={place} initialFloor={scope.floor} initialFacility={scope.facility}
        close={()=>previous==="detail"?set("detail"):home()} saved={home}/>}
      {panel==="profile"&&<div className="page detail">
        <div className="line"><h1 className="title">내 정보</h1><button onClick={home} aria-label="닫기"><Icon name="close"/></button></div>
        {!member?<Link className="primary" href="/login">카카오 로그인</Link>:<>
          <p>카카오 회원 · 익명으로 활동 중</p>
          {extra.notices.length>0&&<><div className="line"><b>새 알림</b><button onClick={()=>updatePlace("clear").catch(()=>say("다시 시도해 주세요"))}>모두 읽음</button></div>
          {extra.notices.map(n=><button key={n.id} onClick={()=>{const p=find(n.placeId);if(p)open(p)}}>{n.text}</button>)}</>}
          {[["즐겨찾기",extra.favorites],["헛걸음 방지 중",extra.watch],["내 요청",extra.requested]].map(([name,ids])=>
            <details key={String(name)}><summary>{name} · {ids.length}</summary>{places.filter(p=>ids.includes(p.id)).map(row)}</details>)}
        </>}
        <details><summary>내 제보 · {mine.length}</summary>{mine.map(r=><div className="line" key={r.id}>
          <span>{find(r.placeId)?.name} · {STATUS[r.status].label}</span>
          {f.withdraw&&<button onClick={()=>{if(confirm("이 제보를 철회할까요?"))withdraw(r.id).catch(()=>say("철회하지 못했어요"))}}>철회</button>}</div>)}</details>
        {user&&<form action="/api/auth/kakao/logout" method="post"><button className="plainBack">로그아웃</button></form>}
      </div>}
      {panel==="brief"&&<div className="page detail"><div className="line"><h1 className="title">오늘의 캠퍼스</h1><button aria-label="닫기" onClick={home}><Icon name="close"/></button></div>
        <p>이용이 어려운 곳 {visible.length}곳 · 혼잡한 곳 {pins.filter(p=>p.report?.status==="crowd_high").length}곳</p>
        <small>최근 제보에서 확인 수와 관련 키워드를 반영해 골랐어요.</small>
        {ranked.map(r=>{const p=find(r.placeId);return p&&<div key={p.id}>{row(p)}{r.note&&<p>{r.note}</p>}</div>})}
      </div>}
      {!sheet&&<div className="trayBody">
        {error?<p>제보를 불러오지 못했어요.</p>:panel==="home"&&!member?
          <><Link className="line" href="/login"><b>로그인하고 실시간 상태 보기</b><Icon name="arrow"/></Link>
          <small>직접 제보한 장소는 30분 동안 볼 수 있어요.</small></>:
          <div className="line"><h1>{title}</h1>{panel==="home"&&f.briefing&&<button className="brief" onClick={()=>set("brief")}>브리핑 <Icon name="arrow"/></button>}</div>}
        {panel==="demand"&&<small>최근 30분간 요청 3점, 정보 없는 장소 조회 1점</small>}
        {panel==="home"?(visible.length?visible.map(x=>row(x.place)):member&&<p>현재 이용 제한 제보가 없어요.</p>):
          displayed.length?<>{displayed.slice(0,limit).map(row)}
            {limit<displayed.length&&<button className="line" onClick={()=>setLimit(limit+40)}>더 보기 ({limit}/{displayed.length})</button>}</>:<p>{message||"해당하는 장소가 없어요."}</p>}
      </div>}
    </section>
    </div>
    {toast&&<div className="toast" role="status">{toast}</div>}
  </main>
}
