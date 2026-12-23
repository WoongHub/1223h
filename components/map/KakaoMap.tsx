"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {features} from "@/lib/features";
import type {Place} from "@/lib/types";
import type {Services} from "./search";
import { CAMPUS_CENTER, distanceMeters, type LatLng } from "@/lib/geo";
import styles from "./map.module.css";
import { Pin, type PinData } from "./Pin";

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
  event:{addListener:(map:KakaoMapInstance,event:string,callback:()=>void)=>void;
    removeListener:(map:KakaoMapInstance,event:string,callback:()=>void)=>void};
  load(callback: () => void): void;
  LatLng: new (lat: number, lng: number) => KakaoLatLng;
  Map: new (el: HTMLElement, options: { center: KakaoLatLng; level: number }) => KakaoMapInstance;
  CustomOverlay: new (options: {
    position: KakaoLatLng;
    content: HTMLElement;
    yAnchor: number;
    clickable: boolean;
  }) => KakaoOverlay;
};
declare global {
  interface Window {
    kakao?: { maps: KakaoMaps };
  }
}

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

export function KakaoMap({ appKey, pins, center, onView, onGroup }: { onGroup:(rows:Place[])=>void; onView:(view:View)=>void; appKey: string; pins: PinData[]; center?:LatLng }) {
  const [level,setLevel]=useState(3);
  const container = useRef<HTMLDivElement>(null);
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
        lat:point.getLat(),lng:point.getLng(),level:ready.map.getLevel()});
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
  },[ready,onView]);
  useEffect(()=>{
    if(!ready||!center)return;
    ready.map.setLevel(2);
    ready.map.panTo(new ready.maps.LatLng(center.lat-0.00045,center.lng));
  },[ready,center]);
  const grouped:PinData[]=[];
  const stacks=new Map<PinData,Place[]>();
  for(const pin of pins){
    const near=features.clusters && !pin.selected && grouped.find(g=>!g.selected &&
      distanceMeters(g.place,pin.place)< 83 * 2**(level-3));
    if(!near){grouped.push({...pin, showAge: level === 1});continue;}
    near.group=(near.group??0)+1;
    if(level===1){
      const rows=stacks.get(near)??[near.place];
      rows.push(pin.place);
      stacks.set(near,rows);
      near.open=()=>onGroup(rows);
      continue;
    }
    near.open=()=>{
      ready?.map.setLevel(Math.max(1,level-2));
      if(ready) ready.map.panTo(new ready.maps.LatLng(near.place.lat,near.place.lng));
    };
  }
  return (
    <>
      <div ref={container} className={styles.kakao} />
      {failed && (
        <p className={styles.mapError}>
          지도를 불러오지 못했어요. 카카오 앱의 JavaScript SDK 도메인에 지금 주소가 등록됐는지 확인하세요.
        </p>
      )}
      {ready && grouped.map((pin) => <PinOverlay key={pin.place.id} {...ready} pin={pin} />)}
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
      yAnchor: 1,
      clickable: true,
    });
    overlay.setMap(map);
    return () => overlay.setMap(null);
  }, [maps, map, element, lat, lng]);

  return createPortal(<Pin {...pin} />, element);
}
