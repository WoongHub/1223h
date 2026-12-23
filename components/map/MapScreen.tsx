"use client";
import { CoinChip } from "@/components/coin/CoinChip";
import { syncPush } from "../push/push";
import Link from "next/link";
import {useCallback,useEffect,useRef,useState,type CSSProperties} from "react";
import { PLACES, onCampus, matches, searchParts } from "@/lib/places";
import { CATEGORY_LABEL, STATUS, conflict, timeAgo } from "@/lib/status";
import type { Place, PlaceCategory } from "@/lib/types";
import { ANSWER_REWARD,COINS_PER_REPORT } from "@/lib/coins";
import { useReports } from "@/lib/useReports";
import { updatePlace,withdraw } from "@/lib/reports";
import { CAMPUS_CENTER, PLACE_RADIUS_M, distanceMeters, verifyPlaceLocation, type LatLng, type PositionReading } from "@/lib/geo";
import { features as f } from "@/lib/features";
import { briefing } from "@/lib/briefing";
import { PlaceDetail } from "../report/PlaceDetail";
import { ReportForm } from "../report/ReportForm";
import { KakaoMap, type View } from "./KakaoMap";
import { Icon } from "./Icon";
import { nearby } from "./search";
import styles from "./map.module.css";
import { PreviewMap } from "./PreviewMap";
import { useHeading } from "./useHeading";

const key=process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
/** 로그인했을 때 오른쪽 버튼 네 개가 차지하는 높이(px). 버튼이 숨은 화면에서 쓴다. */
const TOOLS_HEIGHT=225;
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
  const [trayHeight,resizeTray]=useState<number>();
  const [following,follow]=useState(false);
  const followRef=useRef(false);
  const lastCenter=useRef<LatLng|null>(null);
  const [location,locate]=useState<LatLng>();
  const [gpsMessage,gpsStatus]=useState("");
  const waitingForFix=useRef(false);
  const lastFix=useRef<{point:PositionReading;time:number}|undefined>(undefined);
  const [tracking,track]=useState(0);
  const [locating,setLocating]=useState(false);
  const {heading,askHeading}=useHeading();
  const [dragging,drags]=useState(false);

  const stopFollow=useCallback(()=>{
    followRef.current=false;
    follow(false);
    waitingForFix.current=false;
    setLocating(false);
    gpsStatus("");
  },[]);
  useEffect(()=>{if(!following){followRef.current=false;waitingForFix.current=false}},[following]);
  function findMe(now:number){
    askHeading();
    if(!navigator.geolocation){gpsStatus("위치를 지원하는 브라우저에서 열어 주세요.");return}
    home();
    followRef.current=true;
    follow(true);
    const fix=lastFix.current;
    if(fix && now-fix.time<30000){
      lastCenter.current=fix.point;
      focusMap({...fix.point});
      gpsStatus("");
      return;
    }
    waitingForFix.current=true;
    setLocating(true);
    gpsStatus("현재 위치를 찾고 있어요…");
    track(n=>n+1);
  }

  useEffect(()=>{
    if(!navigator.geolocation)return;
    let alive=true;
    if(!tracking){
      navigator.permissions?.query({name:"geolocation"}).then(p=>{
        if(alive && p.state==="granted")track(1);
      }).catch(()=>{});
      return ()=>{alive=false};
    }
    const slow=window.setTimeout(()=>{
      if(!waitingForFix.current)return;
      setLocating(false);
      gpsStatus("아직 위치 신호가 없어요. 위치 접근을 허용하거나 Safari에서 열어 주세요.");
    },5000);
    let precise=false;
    function receive(p:GeolocationPosition){
      if(!alive)return;
      const point={lat:p.coords.latitude,lng:p.coords.longitude,accuracyMeters:p.coords.accuracy};
      const previous=lastFix.current;
      if(previous && p.timestamp<previous.time)return;
      lastFix.current={point,time:p.timestamp};
      locate(point);
      clearTimeout(slow);
      setLocating(false);
      gpsStatus("");
      if(followRef.current && (waitingForFix.current || !lastCenter.current || distanceMeters(lastCenter.current,point)>=1)){
        waitingForFix.current=false;
        lastCenter.current=point;
        focusMap(point);
      }
    }
    // 지도 표시용 빠른 좌표와 고정밀 추적을 동시에 시작한다.
    navigator.geolocation.getCurrentPosition(p=>{
      if(!precise)receive(p);
    },()=>{}, {enableHighAccuracy:false,maximumAge:30000,timeout:3500});
    const id=navigator.geolocation.watchPosition(p=>{precise=true;receive(p)},e=>{
      if(!alive)return;
      if(e.code===1){
        followRef.current=false;follow(false);
        lastFix.current=undefined;
        locate(undefined);
        clearTimeout(slow);
      }
      if(!waitingForFix.current)return;
      setLocating(false);
      if(e.code===1){
        waitingForFix.current=false;
        gpsStatus("브라우저와 기기 설정에서 위치 접근을 허용해 주세요.");
      }else gpsStatus("위치 신호를 기다리는 중입니다. 기기의 위치 서비스를 확인해 주세요.");
    },{enableHighAccuracy:true,maximumAge:30000});
    return ()=>{alive=false;clearTimeout(slow);navigator.geolocation.clearWatch(id)};
  },[tracking]);
  useEffect(()=>{syncPush(user!==null).catch(()=>{})},[user]);
  const [toast,say]=useState("");
  const [previous,remember]=useState<Panel>("home");
  const pointer=useRef({start:0,height:0,dragged:false});
  // 장소를 눌러 목록 창을 최대로 올린 상태면 그 장소, 장소 없이 올린 상태(겹친 장소 목록, 내 정보)면 "group"
  const [raised,raise]=useState<Place|"group">();
  const {term,floor}=searchParts(query);
  const searching=panel==="search"||panel==="select";
  const sheet=panel==="detail"||panel==="report"||panel==="profile"||panel==="brief";
  const additions=new Map([...extra.places,...remote,...(place?[place]:[])].map(p=>[p.id,p]));
  const places=[...PLACES,...[...additions.values()].filter(p=>p.id.startsWith("kakao-"))];
  const find=(id:string)=>places.find(p=>p.id===id);
  function home(){setGroup([]);set("home");search("");filterBy("all");choose(undefined);results([]);msg("");lower();}
  function profile(){raise(raised??"group");resizeTray(window.innerHeight*0.8);set("profile")}
  // 창을 원래 높이로 내리고, 보던 장소가 검색창에 가리지 않게 다시 가운데로 맞춘다.
  function lower(){
    if(!raised)return;
    if(raised!=="group")focusMap({...raised});
    raise(undefined);
    resizeTray(undefined);
  }
  function reportNearby(now:number){
    const cached=lastFix.current;
    if(!cached || now-cached.time>30000){
      set("select");
      if(navigator.geolocation)track(n=>n+1);
      return;
    }
    const p=cached.point;
    const nearest=places.filter(place=>verifyPlaceLocation(p,place).allowed)
        .sort((a,b)=>distanceMeters(p,a)-distanceMeters(p,b));
    if(nearest.length===1){open(nearest[0],true);return}
    if(nearest.length>1){stopFollow();focusMap(p);setGroup(nearest);set("select");return}
    set("select");
    say(PLACE_RADIUS_M+"m 안에 확인된 장소가 없어요.");
  }
  function resetMap(){
    home();
    resizeTray(undefined);
    if(!raised||raised==="group")focusMap(undefined);
    setLimit(40);
    say("");
  }
  // 어느 창이든 오른쪽 버튼 위에서 버튼 높이까지 끌어내리면 지도를 누른 것처럼 닫는다.
  // 처음부터 버튼보다 낮던 창은 더 내려도 닫지 않아서, 즐겨찾기 지도 등을 넓게 볼 수 있다.
  function letGo(sheet:HTMLElement){
    const top=document.querySelector(".mapTools")?.getBoundingClientRect().top;
    const limit=top===undefined?TOOLS_HEIGHT:window.innerHeight-top;
    if(pointer.current.height>limit && sheet.offsetHeight<=limit)resetMap();
  }
  function open(p:Place,report=false){
    follow(false);setGroup([]);choose(p);focusMap({...p});scopeTo({floor:p.id==="dongcheon-gwan-library"?floor:"",facility:""});
    raise(p);resizeTray(window.innerHeight*0.8);
    remember(panel);set(report?"report":"detail");
    if(member && f.demand && !report)void updatePlace("hit",p).catch(()=>{});
  }
  useEffect(()=>{
    if(!toast)return;
    const id=setTimeout(()=>say(""),3600);return()=>clearTimeout(id);
  },[toast]);
  useEffect(()=>{
    function keyDown(e:KeyboardEvent){if(e.key==="Escape")home()}
    window.addEventListener("keydown",keyDown);
    return()=>window.removeEventListener("keydown",keyDown);
  });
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
  // 다른 사람이 상황을 요청한 곳에 제보하면 받는 코인
  const reward=(id:string)=>(extra.requests[id]??0)>(extra.requested.includes(id)?1:0)?COINS_PER_REPORT+ANSWER_REWARD:undefined;
  const activeIds=new Set([...reports?.map(r=>r.placeId)??[],...Object.keys(extra.requests)]);
  const origin=(panel==="select" && location) || view || CAMPUS_CENTER;
  const distance=(p:Place)=>(p.lat-origin.lat)**2+0.63*(p.lng-origin.lng)**2;
  const inView=(p:Place)=>view ? p.lat>=view.south && p.lat<=view.north &&
    p.lng>=view.west && p.lng<=view.east : distance(p)<0.00002;
  const inFilter=(p:Place)=>filter==="all"||(filter==="campus"?onCampus(p):filter===p.category);
  const list=places.filter(p=>{
    if(panel==="favorites")return extra.favorites.includes(p.id)&&inFilter(p);
    if(panel==="demand")return !!extra.demand[p.id];
    if(!searching)return activeIds.has(p.id) || place?.id===p.id ||
      (inView(p) && (onCampus(p) || (view?.level??3)<=3));
    if(!inFilter(p))return false;
    if(floor && p.category!=="campus")return false;
    if(!term)return filter==="campus" || inView(p) || (panel==="select" && !!location && distanceMeters(location,p)<=30);
    return matches(p,term,f.aliases)||remote.some(r=>r.id===p.id);
  });
  if(searching)list.sort((a,b)=>distance(a)-distance(b));
  if(panel==="demand") list.sort((a,b)=>extra.demand[b.id]-extra.demand[a.id]);
  const pins=[];
  for(const p of list){
    if(!inView(p)&&place?.id!==p.id&&(searching||!activeIds.has(p.id)))continue;
    const rows=reports?.filter(r=>r.placeId===p.id)??[];
    pins.push({place:p,report:rows[0],warning:f.conflicts&&conflict(rows),demand:panel==="demand"?extra.demand[p.id]:0,reward:reward(p.id),
      edge:view && p.lng<view.west+(view.east-view.west)*0.22?"left":view && p.lng>view.east-(view.east-view.west)*0.22?"right":"center",
      below:!!view && p.lat>view.north-(view.north-view.south)*0.30,
      selected:p.id===place?.id,open:()=>open(p,panel==="select")});
  }
  pins.sort((a,b)=>Number(!!b.report)-Number(!!a.report));
  const displayed=group.length?group:list;
  const visible=pins.filter(p=>p.report && STATUS[p.report.status].blocked);
  const ranked=briefing(reports??[]);
  const title=group.length?"이 위치의 장소":panel==="select"?"제보할 장소 선택":panel==="favorites"?"즐겨찾기":panel==="demand"?"제보가 필요한 곳":panel==="search"?"장소 검색":"헛걸음하지 마세요";
  // 첫 화면: 즐겨찾기를 못 가는 곳, 제보가 있는 곳, 나머지 순으로
  const latestOf=(p:Place)=>reports?.find(r=>r.placeId===p.id);
  const rank=(p:Place)=>{const r=latestOf(p);return !r?2:STATUS[r.status].blocked?0:1};
  const saved=places.filter(p=>extra.favorites.includes(p.id))
    .sort((a,b)=>rank(a)-rank(b)||(latestOf(b)?.createdAt??"").localeCompare(latestOf(a)?.createdAt??""));
  function row(p:Place){
    const latest=reports?.find(r=>r.placeId===p.id),info=latest&&STATUS[latest.status];
    return <button key={p.id} className={styles.row} onClick={()=>open(p,panel==="select")}>
      <span><b>{p.name}</b><small>{CATEGORY_LABEL[p.category]}{latest?" · "+timeAgo(latest.confirmedAt??latest.createdAt):""}</small></span>
      {reward(p.id)&&<em className={styles.reward}>+{reward(p.id)}</em>}
      {panel==="demand"?<b>요청 {extra.requests[p.id]??0} · 수요 {extra.demand[p.id]}</b>:info?<span className={styles.badge} style={{background:info.bg,color:info.fg}}>{info.label}</span>:<Icon name="arrow"/>}
    </button>
  }
  const mine=reports?.filter(r=>r.own)??[];
  return <main className={styles.screen} data-dragging={dragging} style={{"--tray":trayHeight?trayHeight+"px":"19dvh"} as CSSProperties}>
    <div className={styles.mapArea}>
      {key?<KakaoMap appKey={key} pins={pins} onPan={stopFollow} dismiss={group.length?resetMap:undefined} location={location} heading={heading} trayHeight={trayHeight} center={center} onView={setView} onGroup={rows=>{stopFollow();setLimit(40);setGroup(rows);raise("group");resizeTray(window.innerHeight*0.8);if(panel!=="select")set("search")}}/>:<PreviewMap pins={pins.slice(0,30)}/>}
    </div>
    <div className={styles.top}>
      <div className="searchBar">
        <Icon name="search"/>
        <input aria-label="장소 검색" placeholder={panel==="select"?"제보할 장소 검색":"어디 가려고 해요?"} value={query}
          onFocus={()=>{if(sheet)home();setGroup([]);if(trayHeight && trayHeight<120)resizeTray(undefined);if(panel!=="select")set("search")}}
          onChange={e=>{setGroup([]);search(e.target.value);results([]);setLimit(40)}}
          onKeyDown={e=>{if(e.key==="Enter"&&list.length)open(list[0],panel==="select")}}/>
        {member && <><span className="divider" aria-hidden="true"/><CoinChip/></>}
        <button aria-label="내 정보" className="avatar" onClick={profile}><Icon name="user"/>{extra.notices.length>0&&<i/>}</button>
      </div>
      {!sheet&&<div className={styles.filters}>
        {filters.map(k=><button key={k} aria-pressed={filter===k} onClick={()=>{
          setGroup([]);if(trayHeight && trayHeight<120)resizeTray(undefined);filterBy(k);results([]);setLimit(40);if(panel!=="select"&&panel!=="favorites")set(k==="all"&&!query?"home":"search");
        }}>{k==="all"?"전체":CATEGORY_LABEL[k]}</button>)}
      </div>}
      {!sheet&&!user&&!(trayHeight && trayHeight>window.innerHeight*0.6)&&<Link className={styles.loginHint} href="/login">로그인하면 실시간 상태를 볼 수 있어요<Icon name="arrow"/></Link>}
    </div>
    {(!sheet||panel==="detail")&&<div className="mapTools" onClickCapture={()=>{if(sheet)home()}}>
      {member&&f.favorites&&<button aria-label="즐겨찾기 지도" aria-pressed={panel==="favorites"} onClick={()=>panel==="favorites"?home():(setGroup([]),set("favorites"))}><Icon name="star"/></button>}
      {member&&f.demand&&<button aria-label="제보 수요 지도" aria-pressed={panel==="demand"} onClick={()=>panel==="demand"?home():(setGroup([]),set("demand"))}><Icon name="request"/></button>}
      <button aria-label="내 위치" aria-pressed={following} onClick={e=>findMe(performance.timeOrigin+e.timeStamp)} disabled={locating} aria-busy={locating}><Icon name="target"/></button>
      <button className="plus" style={{visibility:panel==="select"?"hidden":undefined}} onClick={e=>{if(trayHeight && trayHeight<120)resizeTray(undefined);reportNearby(performance.timeOrigin+e.timeStamp)}}><Icon name="add"/>제보</button>
    </div>}
    {!sheet&&member&&extra.notices[0]&&<button className="notice" onClick={profile}><Icon name="bell"/>{extra.notices[0].text}</button>}
    <div className={sheet?"sheetLayer":"trayLayer"}>
    {sheet&&<button className="shade" aria-label="지도로 돌아가기" onClick={resetMap}/>}
    <section data-dragging={dragging} className={sheet?"drawer":"tray"} aria-label="장소 정보"
      style={{height:trayHeight??"19dvh"}}>
      <button className="grip" aria-label="목록 크기 변경"
        onPointerDown={e=>{
          pointer.current={start:e.clientY,height:e.currentTarget.parentElement!.offsetHeight,dragged:false};
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e=>{
          if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
          const drag=pointer.current,delta=drag.start-e.clientY;
          if(Math.abs(delta)>4){drag.dragged=true;drags(true)}
          if(drag.dragged){resizeTray(Math.max(36,Math.min(window.innerHeight*0.8,drag.height+delta)))}
        }}

        onLostPointerCapture={e=>{drags(false);if(pointer.current.dragged)letGo(e.currentTarget.parentElement!)}}
        onClick={e=>{
          if(e.detail && pointer.current.dragged)return;
          resizeTray(e.currentTarget.parentElement!.offsetHeight>window.innerHeight*0.46?undefined:window.innerHeight*0.65);
        }}><i/></button>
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
      {!sheet&&<div key={panel} className="trayBody" data-list={panel!=="home"||saved.length>0} data-home={panel==="home"}>
        {error?<p>제보를 불러오지 못했어요.</p>:panel==="home"&&!member?
          <><Link className="line" href="/login"><b>로그인하고 실시간 상태 보기</b><Icon name="arrow"/></Link>
          <small>직접 제보한 장소는 30분 동안 볼 수 있어요.</small></>:
          <div className="line"><h1>{title}</h1>{panel==="home"?f.briefing&&<button className="brief" onClick={()=>set("brief")}>브리핑 <Icon name="arrow"/></button>:
            <button aria-label="목록 닫기" onClick={home}><Icon name="close"/></button>}</div>}
        {panel==="demand"&&<small>최근 30분간 요청 3점, 정보 없는 장소 조회 1점</small>}
        {panel==="home"&&member&&<small>{saved.length?"즐겨찾기한 곳의 지금 상태예요.":"자주 가는 곳을 즐겨찾기해 보세요."}</small>}
        {panel==="home"?member&&saved.map(row):
          displayed.length?<>{displayed.slice(0,limit).map(row)}
            {limit<displayed.length&&<button className="line" onClick={()=>setLimit(limit+40)}>더 보기 ({limit}/{displayed.length})</button>}</>:<p>{message||"해당하는 장소가 없어요."}</p>}
      </div>}
    </section>
    </div>
    {gpsMessage&&!sheet&&<div className="gpsStatus" role="status">{gpsMessage}
      {!locating&&<button aria-label="위치 안내 닫기" onClick={stopFollow}><Icon name="close"/></button>}</div>}
    {toast&&<div className="toast" role="status">{toast}</div>}
  </main>
}
