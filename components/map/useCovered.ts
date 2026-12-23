"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * 지도 아래쪽이 위쪽보다 얼마나 더 가려졌는지(px) 돌려주는 함수. 보이는 부분의 가운데를 맞출 때 쓴다.
 * 아래는 목록 창(지도 아래 26px은 원래 비어 있음), 위는 검색창(68px)이 가린다.
 * 창이 움직이는 중에도 움직임이 끝났을 때의 높이로 계산한다. 값이 바뀌어도 지도를 다시 옮기지 않도록 함수로 준다.
 */
export function useCovered(trayHeight: number | undefined): () => number {
  const latest = useRef(trayHeight);
  useEffect(() => {
    latest.current = trayHeight;
  }, [trayHeight]);
  return useCallback(() => (latest.current ?? window.innerHeight * 0.19) - 26 - 68, []);
}
