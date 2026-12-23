"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * 목록 창이 지도를 덮은 높이(px)를 돌려주는 함수. 지도 아래 26px은 원래 비어 있다.
 * 창이 움직이는 중에도 움직임이 끝났을 때의 높이로 계산한다. 값이 바뀌어도 지도를 다시 옮기지 않도록 함수로 준다.
 */
export function useCovered(trayHeight: number | undefined): () => number {
  const latest = useRef(trayHeight);
  useEffect(() => {
    latest.current = trayHeight;
  }, [trayHeight]);
  return useCallback(() => Math.max(0, (latest.current ?? window.innerHeight * 0.19) - 26), []);
}
