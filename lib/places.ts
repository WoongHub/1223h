import type { Place } from "./types";

// 예시 장소와 세종대학교 공식 캠퍼스맵 건물 데이터.
export const PLACES: Place[] = [
  { id: "student-hall-cafeteria", name: "학생회관 식당", category: "campus", lat: 37.5512, lng: 127.0718 },
  { id: "library-printer", name: "도서관 프린터", category: "campus", lat: 37.5514, lng: 127.0741 },
  { id: "reading-room-1", name: "제1열람실", category: "campus", lat: 37.5497, lng: 127.0746 },
  { id: "sample-gimbap", name: "정문 김밥 (예시)", category: "restaurant", lat: 37.5488, lng: 127.0733 },
  { id: "sample-cafe", name: "모퉁이 카페 (예시)", category: "cafe", lat: 37.5496, lng: 127.0716 },
  { id: "jiphyeon-gwan", name: "집현관", category: "campus", lat: 37.549148142, lng: 127.0736187271 },
  { id: "daeyang-hall", name: "대양홀", category: "campus", lat: 37.5487331151, lng: 127.0745236243 },
  { id: "mozart-hall", name: "모짜르트홀", category: "campus", lat: 37.5483, lng: 127.07412 },
  { id: "kim-won-gwan", name: "김원관", category: "campus", lat: 37.5481858, lng: 127.0733982 },
  { id: "gunja-gwan", name: "군자관", category: "campus", lat: 37.54966, lng: 127.07388 },
  { id: "gwanggaeto-hall", name: "광개토관", category: "campus", lat: 37.5504008173, lng: 127.0731559797 },
  { id: "idang-gwan", name: "이당관", category: "campus", lat: 37.5506891716, lng: 127.0730996785 },
  { id: "jin-gwan-hall", name: "진관홀", category: "campus", lat: 37.5509773751, lng: 127.0732866848 },
  { id: "yongdeok-gwan", name: "용덕관", category: "campus", lat: 37.55144, lng: 127.07345 },
  { id: "hongjin-structural-center", name: "홍진구조실험센터", category: "campus", lat: 37.5516982275, lng: 127.0731996857 },
  { id: "sejong-elementary-school", name: "세종초등학교", category: "campus", lat: 37.55304, lng: 127.07292 },
  { id: "future-education-annex", name: "미래교육원 별관", category: "campus", lat: 37.5532905875, lng: 127.073447388 },
  { id: "sejong-elementary-auditorium", name: "세종초등학교 강당", category: "campus", lat: 37.55318, lng: 127.07389 },
  { id: "yeongsil-gwan", name: "영실관", category: "campus", lat: 37.55248, lng: 127.07348 },
  { id: "chungmu-gwan", name: "충무관", category: "campus", lat: 37.55239, lng: 127.07399 },
  { id: "yulgok-gwan", name: "율곡관", category: "campus", lat: 37.55197, lng: 127.07413 },
  { id: "dasan-gwan", name: "다산관", category: "campus", lat: 37.55266, lng: 127.07416 },
  { id: "parking-building", name: "주차빌딩", category: "campus", lat: 37.55283, lng: 127.07428 },
  { id: "dongcheon-gwan-library", name: "동천관(학술정보원)", category: "campus", lat: 37.5517, lng: 127.07448 },
  { id: "woojung-dang", name: "우정당", category: "campus", lat: 37.55196, lng: 127.07477 },
  { id: "sejong-museum", name: "박물관", category: "campus", lat: 37.55161, lng: 127.07522 },
  { id: "asadal-yeonmot", name: "아사달 연못", category: "campus", lat: 37.55139, lng: 127.07489 },
  { id: "daeyang-tower", name: "대양 타워", category: "campus", lat: 37.5511, lng: 127.07395 },
  { id: "yeji-heon", name: "예지헌", category: "campus", lat: 37.5509, lng: 127.07408 },
  { id: "daeyang-ai-center", name: "대양 AI 센터", category: "campus", lat: 37.55109, lng: 127.07547 },
  { id: "sports-field", name: "운동장", category: "campus", lat: 37.55032, lng: 127.07481 },
  { id: "sejong-gwan", name: "세종관", category: "campus", lat: 37.55009, lng: 127.07441 },
  { id: "student-hall", name: "학생회관", category: "campus", lat: 37.54975, lng: 127.0752 },
  { id: "saenal-gwan", name: "새날관", category: "campus", lat: 37.5534982094, lng: 127.0728138376 },
  { id: "mubang-gwan", name: "무방관", category: "campus", lat: 37.55381, lng: 127.07305 },
];

export function getPlace(id: string): Place | undefined {
  return PLACES.find((p) => p.id === id);
}
