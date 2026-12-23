"use client";

import { useCallback, useEffect, useState } from "react";

type CompassEvent = DeviceOrientationEvent & { webkitCompassHeading?: number };
type OrientationPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

function readHeading(event: CompassEvent): number | null {
  const angle = window.screen.orientation?.angle ?? 0;
  if (typeof event.webkitCompassHeading === "number") return event.webkitCompassHeading + angle;
  if (event.absolute && event.alpha !== null) return 360 - event.alpha + angle;
  return null;
}

/**
 * 폰이 향한 방향(북쪽 0도, 시계 방향). 나침반이 없는 기기면 null.
 * 회전이 부드럽도록 0~360을 벗어날 수 있다.
 * 안드로이드는 바로 들어오고, 아이폰은 버튼을 누를 때 askHeading()으로 권한을 받아야 들어온다.
 */
export function useHeading(): { heading: number | null; askHeading: () => void } {
  const [heading, setHeading] = useState<number | null>(null);

  const onOrientation = useCallback((event: Event) => {
    const next = readHeading(event as CompassEvent);
    if (next === null) return;
    setHeading((previous) => {
      if (previous === null) return next;
      const turn = ((((next - previous) % 360) + 540) % 360) - 180;
      return Math.abs(turn) < 3 ? previous : previous + turn;
    });
  }, []);

  const stop = useCallback(() => {
    window.removeEventListener("deviceorientationabsolute", onOrientation);
    window.removeEventListener("deviceorientation", onOrientation);
  }, [onOrientation]);

  const start = useCallback(() => {
    stop();
    window.addEventListener("deviceorientationabsolute", onOrientation);
    window.addEventListener("deviceorientation", onOrientation);
  }, [onOrientation, stop]);

  useEffect(() => {
    start();
    return stop;
  }, [start, stop]);

  const askHeading = useCallback(() => {
    if (typeof DeviceOrientationEvent === "undefined") return;
    (DeviceOrientationEvent as unknown as OrientationPermission)
      .requestPermission?.()
      .then((answer) => answer === "granted" && start(), () => {});
  }, [start]);

  return { heading, askHeading };
}
