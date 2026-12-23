"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CAMPUS_CENTER } from "@/lib/geo";
import styles from "./map.module.css";
import { Pin, type PinData } from "./Pin";

// 카카오 지도 SDK에서 쓰는 부분만 적은 타입
type KakaoLatLng = object;
type KakaoMapInstance = object;
type KakaoOverlay = { setMap(map: KakaoMapInstance | null): void };
type KakaoMaps = {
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

export function KakaoMap({ appKey, pins }: { appKey: string; pins: PinData[] }) {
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

  return (
    <>
      <div ref={container} className={styles.kakao} />
      {failed && (
        <p className={styles.mapError}>
          지도를 불러오지 못했어요. 카카오 앱의 JavaScript SDK 도메인에 지금 주소가 등록됐는지 확인하세요.
        </p>
      )}
      {ready && pins.map((pin) => <PinOverlay key={pin.place.id} {...ready} pin={pin} />)}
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
