import type { Place } from "./types";

// 예시 장소. 좌표는 임시로 넣은 값이라 실제 위치로 고쳐야 한다.
export const PLACES: Place[] = [
  { id: "student-hall-cafeteria", name: "학생회관 식당", category: "campus", lat: 37.5512, lng: 127.0718 },
  { id: "library-printer", name: "도서관 프린터", category: "campus", lat: 37.5514, lng: 127.0741 },
  { id: "reading-room-1", name: "제1열람실", category: "campus", lat: 37.5497, lng: 127.0746 },
  { id: "sample-gimbap", name: "정문 김밥 (예시)", category: "restaurant", lat: 37.5488, lng: 127.0733 },
  { id: "sample-cafe", name: "모퉁이 카페 (예시)", category: "cafe", lat: 37.5496, lng: 127.0716 },
];

export function getPlace(id: string): Place | undefined {
  return PLACES.find((p) => p.id === id);
}
