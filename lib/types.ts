// 팀 전체가 같이 쓰는 데이터 형식. 바꾸려면 팀원에게 먼저 말하기.

export type ReportStatus =
  | "unavailable" // 이용 불가
  | "sold_out" // 재료 소진
  | "crowd_low" // 여유
  | "crowd_mid" // 보통
  | "crowd_high"; // 혼잡

export type PlaceCategory = "campus" | "restaurant" | "cafe";

export type Place = {
  id: string;
  name: string;
  category: PlaceCategory;
  lat: number;
  lng: number;
};

export type Report = {
  id: string;
  placeId: string;
  status: ReportStatus;
  nickname: string;
  createdAt: string; // ISO 8601 (UTC)
  expiresAt: string; // ISO 8601 (UTC)
};
