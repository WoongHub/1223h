export type LatLng = { lat: number; lng: number };
export type PositionReading = LatLng & { accuracyMeters: number };

export const CAMPUS_CENTER: LatLng = { lat: 37.5503, lng: 127.0731 };
export const CAMPUS_RADIUS_M = 500;
export const REPORT_RADIUS_M = 150;
export const PLACE_RADIUS_M = 30;
export const MAX_GPS_ACCURACY_M = 50;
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
export function getMyPosition(): Promise<PositionReading> {
  if (DEMO_MODE) {
    return Promise.resolve({ ...CAMPUS_CENTER, accuracyMeters: 0 });
  }
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("이 브라우저는 위치를 지원하지 않아요"));
      return;
    }
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error("위치 확인 시간이 초과됐어요"));
    }, 10_000);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        resolve({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracyMeters: p.coords.accuracy,
        });
      },
      (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        reject(error);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  });
}

export function isWithinCampus(position: LatLng): boolean {
  return distanceMeters(position, CAMPUS_CENTER) <= CAMPUS_RADIUS_M;
}

export function isNearPlace(position: LatLng, place: LatLng): boolean {
  return distanceMeters(position, place) <= PLACE_RADIUS_M;
}

export function hasUsableGpsAccuracy(position: PositionReading): boolean {
  return (
    Number.isFinite(position.accuracyMeters) &&
    position.accuracyMeters >= 0 &&
    position.accuracyMeters <= MAX_GPS_ACCURACY_M
  );
}

export function verifyPlaceLocation(position: PositionReading, place: LatLng & { category?: string }) {
  const campusDistanceMeters = distanceMeters(position, CAMPUS_CENTER);
  const placeDistanceMeters = distanceMeters(position, place);
  const campus = campusDistanceMeters <= CAMPUS_RADIUS_M;
  const nearPlace = placeDistanceMeters <= PLACE_RADIUS_M;
  const accurate = hasUsableGpsAccuracy(position);

  return {
    allowed: (campus || place.category === "restaurant" || place.category === "cafe") && nearPlace && accurate,
    campus,
    nearPlace,
    accurate,
    campusDistanceMeters,
    placeDistanceMeters,
    accuracyMeters: position.accuracyMeters,
  };
}
