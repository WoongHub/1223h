export type LatLng = { lat: number; lng: number };

export const CAMPUS_CENTER: LatLng = { lat: 37.5503, lng: 127.0731 };
export const REPORT_RADIUS_M = 150;
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export function distanceMeters(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** 현재 위치. 시연 모드면 학교 위치를 돌려준다. */
export function getMyPosition(): Promise<LatLng> {
  if (DEMO_MODE) return Promise.resolve(CAMPUS_CENTER);
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("이 브라우저는 위치를 지원하지 않아요"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      reject,
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  });
}
