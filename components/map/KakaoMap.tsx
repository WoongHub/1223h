"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {features} from "@/lib/features";
import type {Place} from "@/lib/types";
import type {Services} from "./search";
import { CAMPUS_CENTER, distanceMeters, type LatLng } from "@/lib/geo";
import styles from "./map.module.css";
import { LocalMap } from "./LocalMap";
import { MyLocationDot } from "./MyLocationDot";
import { Pin, type PinData } from "./Pin";
import { useCovered } from "./useCovered";

// 카카오 지도 SDK에서 쓰는 부분만 적은 타입
type KakaoLatLng = object;
type Point = {getLat():number;getLng():number};
export type View = {south:number;west:number;north:number;east:number;lat:number;lng:number;level:number};
type KakaoMapInstance = {
  relayout():void;
  getBounds():{getSouthWest():Point;getNorthEast():Point};
  getCenter():Point;
  setLevel:(level:number)=>void; getLevel:()=>number;
  panTo:(pos:KakaoLatLng)=>void;
};
type KakaoOverlay = { setMap(map: KakaoMapInstance | null): void };
type KakaoMaps = {
  services: Services;
  event:{addListener:(map:KakaoMapInstance,event:string,callback:(e:{latLng:Point})=>void)=>void;
    removeListener:(map:KakaoMapInstance,event:string,callback:(e:{latLng:Point})=>void)=>void};
  load(callback: () => void): void;
  LatLng: new (lat: number, lng: number) => KakaoLatLng;
  Map: new (el: HTMLElement, options: { center: KakaoLatLng; level: number }) => KakaoMapInstance;
  CustomOverlay: new (options: {
    position: KakaoLatLng;
    content: HTMLElement;
    yAnchor: number; zIndex?:number;
    clickable: boolean;
  }) => KakaoOverlay;
};
declare global {
  interface Window {
    kakao?: { maps: KakaoMaps };
  }
}

/** 목록 창이 움직이는 시간. app/globals.css 의 --slide(0.36초)보다 조금 길게. */
const SLIDE_MS = 380;

let sdk: Promise<KakaoMaps> | null = null;

function loadSdk(appKey: string): Promise<KakaoMaps> {
  sdk ??= new Promise<KakaoMaps>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(appKey)}&autoload=false&libraries=services`;
    script.onload = () => {
      const maps = window.kakao?.maps;
      if (maps) maps.load(() => resolve(maps));
      else reject(new Error("카카오 지도 SDK를 찾을 수 없음"));
    };
    script.onerror = () => {
      sdk = null;
      script.remove();
      reject(new Error("카카오 지도 SDK를 불러오지 못함"));
    };
    document.head.append(script);
  });
  return sdk;
}

export function KakaoMap({ appKey, pins, center, location, heading, trayHeight, onView, onGroup, dismiss, onPan }: { trayHeight?:number; heading:number|null; onPan:()=>void; dismiss?:()=>void; location?:LatLng; onGroup:(rows:Place[])=>void; onView:(view:View)=>void; appKey: string; pins: PinData[]; center?:LatLng }) {
  const [level,setLevel]=useState(3);
  const container = useRef<HTMLDivElement>(null);
  const covered=useCovered(trayHeight);
  const [ready, setReady] = useState<{ maps: KakaoMaps; map: KakaoMapInstance } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    loadSdk(appKey).then(
      (maps) => {
        if (!alive || !container.current) return;
        const center = new maps.LatLng(CAMPUS_CENTER.lat, CAMPUS_CENTER.lng);
        setReady({ maps, map: new maps.Map(container.current, { center, level: 3 }) });
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [appKey]);

  useEffect(()=>{
    if(!ready)return;
    const idle=()=>{
      const bounds=ready.map.getBounds(), sw=bounds.getSouthWest(), ne=bounds.getNorthEast();
      const point=ready.map.getCenter();
      onView({south:sw.getLat(),west:sw.getLng(),north:ne.getLat(),east:ne.getLng(),
        lat:point.getLat()+hiddenLat(ready.map,container.current,covered()),lng:point.getLng(),level:ready.map.getLevel()});
    };
    const observer=new ResizeObserver(()=>{
      ready.map.relayout();
      idle();
    });
    if(container.current)observer.observe(container.current);
    idle();
    ready.maps.event.addListener(ready.map,"idle",idle);
    const changed=()=>setLevel(ready.map.getLevel());
    ready.maps.event.addListener(ready.map,"zoom_changed",changed);
    return ()=>{
      observer.disconnect();
      ready.maps.event.removeListener(ready.map,"zoom_changed",changed);
      ready.maps.event.removeListener(ready.map,"idle",idle);
    };
  },[ready,onView,covered]);
  useEffect(()=>{
    if(!ready||!center)return;
    const move=()=>{
      if(!("accuracyMeters" in center))ready.map.setLevel(2);
      const shift=hiddenLat(ready.map,container.current,covered());
      ready.map.panTo(new ready.maps.LatLng(center.lat-shift,center.lng));
    };
    // 확대와 창 움직임이 겹치면 화면이 멈칫해서, 장소로 갈 때는 창이 다 움직인 뒤에 지도를 옮긴다.
    if("accuracyMeters" in center){move();return}
    const timer=setTimeout(move,SLIDE_MS);
    return ()=>clearTimeout(timer);
  },[ready,center,covered]);
  useEffect(()=>{
    if(!ready)return;
    const click=({latLng}: {latLng:Point})=>{
      const point={lat:latLng.getLat(),lng:latLng.getLng()};
      if(dismiss)dismiss();else tapPlace(pins,point,level,onGroup);
    };
    ready.maps.event.addListener(ready.map,"dragstart",onPan);
    ready.maps.event.addListener(ready.map,"click",click);
    return ()=>{ready.maps.event.removeListener(ready.map,"dragstart",onPan);ready.maps.event.removeListener(ready.map,"click",click)};
  },[ready,pins,level,onGroup,dismiss,onPan]);
  if(process.env.NODE_ENV==="development" && failed)
    return <LocalMap {...{pins,center,location,heading,trayHeight,onView,onGroup,onPan}} cluster={clusterPins} tap={dismiss??tapPlace}/>;
  const grouped=clusterPins(pins,level,onGroup);
  return (
    <>
      <div ref={container} className={`${styles.kakao} ${styles.sdk}`} />
      {failed && (
        <p className={styles.mapError}>
          지도를 불러오지 못했어요. 카카오 앱의 JavaScript SDK 도메인에 지금 주소가 등록됐는지 확인하세요.
        </p>
      )}
      {ready && grouped.map((pin) => <PinOverlay key={pin.place.id} {...ready} pin={pin} />)}
      {ready && location && <LocationOverlay {...ready} location={location} heading={heading} />}
    </>
  );
}

function PinOverlay({ maps, map, pin }: { maps: KakaoMaps; map: KakaoMapInstance; pin: PinData }) {
  const [element] = useState(() => document.createElement("div"));
  const { lat, lng } = pin.place;

  useEffect(() => {
    const overlay = new maps.CustomOverlay({
      position: new maps.LatLng(lat, lng),
      content: element,
      yAnchor: 0.5,
      clickable: true,
    });
    overlay.setMap(map);
    return () => overlay.setMap(null);
  }, [maps, map, element, lat, lng]);

  // 카카오는 처음 크기로만 위치를 맞추므로, 크기가 0인 점에 걸어 핀이 말풍선으로 커져도 밀리지 않게 한다.
  return createPortal(
    <div style={{ position: "relative", width: 0, height: 0 }}>
      <div style={{ position: "absolute", width: "max-content", transform: "translate(-50%, -50%)" }}><Pin {...pin} /></div>
    </div>,
    element,
  );
}

/** 목록 창에 가린 만큼, 보이는 부분의 가운데와 지도 가운데의 위도 차이 */
function hiddenLat(map: KakaoMapInstance, element: HTMLElement | null, hidden: number): number {
  if (!element?.clientHeight) return 0;
  const bounds = map.getBounds();
  const span = bounds.getNorthEast().getLat() - bounds.getSouthWest().getLat();
  return (span * hidden) / 2 / element.clientHeight;
}

function LocationOverlay({ maps, map, location, heading }: { maps: KakaoMaps; map: KakaoMapInstance; location: LatLng; heading: number | null }) {
  const [element] = useState(() => document.createElement("div"));
  const { lat, lng } = location;

  useEffect(() => {
    const overlay = new maps.CustomOverlay({
      position: new maps.LatLng(lat, lng),
      content: element,
      yAnchor: 0.5,
      zIndex: 10,
      clickable: false,
    });
    overlay.setMap(map);
    return () => overlay.setMap(null);
  }, [maps, map, element, lat, lng]);

  return createPortal(<MyLocationDot heading={heading} />, element);
}

// 핀을 누르는 영역이 겹치지 않는 간격(픽셀). 확대 단계 3에서 1픽셀이 1m다.
const PIN_GAP=36;

function clusterPins(pins:PinData[],level:number,onGroup:(rows:Place[])=>void){
  const grouped:PinData[]=[];
  const stacks=new Map<PinData,Place[]>();
  for(const pin of pins){
    const near=features.clusters && !pin.selected && grouped.find(g=>!g.selected &&
      distanceMeters(g.place,pin.place)< PIN_GAP * 2**(level-3));
    if(!near){grouped.push({...pin});continue;}
    near.group=(near.group??0)+1;
    near.reward??=pin.reward;
    const rows=stacks.get(near)??[near.place];
    rows.push(pin.place);
    stacks.set(near,rows);
    near.open=()=>onGroup(rows);
  }
  return level===1?withBubbles(grouped):grouped;
}

// 말풍선 크기(픽셀). 이름은 최대 너비에서 잘린다.
const BUBBLE={width:165,height:48,gap:9};

/** 가장 크게 확대했을 때, 다른 핀이나 말풍선을 가리지 않는 핀만 말풍선으로 바꾼다. */
function withBubbles(pins:PinData[]):PinData[]{
  type Box={left:number;top:number;right:number;bottom:number};
  const at=pins.map(({place})=>({x:place.lng*88200*4,y:-place.lat*111195*4}));
  const dots=at.map(({x,y}):Box=>({left:x-12,top:y-12,right:x+12,bottom:y+12}));
  const placed:Box[]=[];
  const hit=(a:Box,b:Box)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
  const result=[...pins];
  const weight=(p:PinData)=>p.selected?2:p.report||p.demand||p.reward?1:0;
  const order=pins.map((_,i)=>i).sort((a,b)=>weight(pins[b])-weight(pins[a]));
  for(const i of order){
    const pin=pins[i],{x,y}=at[i];
    const edges=pin.edge==="left"||pin.edge==="right"?[pin.edge]:["center","left","right"];
    const options=[!!pin.below,!pin.below].flatMap(below=>edges.map(edge=>({below,edge})));
    for(const {below,edge} of options){
      const left=x-BUBBLE.width*(edge==="left"?0.16:edge==="right"?0.84:0.5);
      const top=below?y+BUBBLE.gap:y-BUBBLE.gap-BUBBLE.height;
      const box={left,top,right:left+BUBBLE.width,bottom:top+BUBBLE.height};
      if(placed.some(b=>hit(box,b))||dots.some((d,j)=>j!==i&&hit(box,d)))continue;
      placed.push(box);
      result[i]={...pin,below,edge,showAge:true};
      break;
    }
  }
  return result;
}

function tapPlace(pins:PinData[],point:LatLng,level:number,onGroup:(rows:Place[])=>void){
  const radius=Math.min(40,Math.max(10,16*2**(level-3)));
  const hits=pins.map(pin=>({pin,d:distanceMeters(point,pin.place)}))
    .filter(x=>x.d<=radius).sort((a,b)=>a.d-b.d);
  if(!hits.length)return;
  const same=hits.filter(x=>x.d-hits[0].d<2);
  if(same.length>1)onGroup(same.map(x=>x.pin.place));
  else hits[0].pin.open();
}
