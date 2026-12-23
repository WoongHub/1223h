import type { Place } from "./types";
import district from "./gwangjin.json";
import border from "./gwangjin-border.json";

// 세종대 편의시설 안내 기준. 위치는 카카오맵에 등록된 각 매장의 좌표.
export const PLACES: Place[] = [
  { id: "cu-student", name: "CU 학생회관 106호", category: "campus", lat: 37.549629, lng: 127.075153 },
  { id: "cu-ai", name: "CU 대양AI센터 1층", category: "campus", lat: 37.55092, lng: 127.075505 },
  { id: "emart-gwang", name: "이마트24 광개토관 지하1층", category: "campus", lat: 37.5503, lng: 127.073179 },
  { id: "emart-yulgok", name: "이마트24 율곡관 지하1층", category: "campus", lat: 37.551855, lng: 127.074027 },
  { id: "dongcheon-gwan-library", name: "학술정보원", category: "campus", lat: 37.551664, lng: 127.07436 },
];

// https://www.sejong.ac.kr/kor/unilife/amenities.do
const shops=[
  ["seasons","계절밥상","군자관","6층","restaurant",37.549646,127.07384],
  ["jin","진관키친","진관홀","지하1층","restaurant",37.550883,127.073321],
  ["sandeul","산들푸드","학생회관","지하1층","restaurant",37.549548,127.075119],
  ["bear","빅베어레스토랑","대양AI센터","2층","restaurant",37.550949,127.075627],
  ["saigon","미스사이공","학생회관","103호","restaurant",37.549501,127.075114],
  ["yamsam","얌샘김밥","학생회관","101호","restaurant",37.549656,127.075249],
  // 석관동떡볶이는 카카오맵에 없어서 학생회관 좌표를 쓴다.
  ["tteok","석관동떡볶이","학생회관","105호","restaurant",37.549599,127.075114],
  ["burger","뉴욕버거","학생회관","102호","restaurant",37.549602,127.075175],
  ["starbucks","스타벅스 세종대점","학생회관","1층","cafe",37.54942,127.075065],
  ["dictionary","카페딕셔너리","광개토관","지하1층","cafe",37.550428,127.073264],
  ["dream","카페드림","학술정보원","2층","cafe",37.551656,127.074383],
  ["twosome","투썸플레이스","대양AI센터","1층","cafe",37.550868,127.075514],
  ["compose","컴포즈커피 세종대학교점","김원관","1층","cafe",37.548101,127.07318],
  ["waffle","와플대학","학생회관","지하1층","cafe",37.549706,127.075198],
  ["youcan","유캔두잇","광개토관","15층","cafe",37.550143,127.073233],
] as const;
for(const [id,title,building,floor,category,lat,lng] of shops){
  PLACES.push({id:"sejong-"+id,name:title+" · "+building+" "+floor,category,lat,lng});
}
export const onCampus=(p:Place)=>p.category==="campus"||p.id.startsWith("sejong-");

export function inGwangjin(lat:number,lng:number) {
  let inside=false;
  for(let i=1;i<border.length;i++){
    const [x,y]=border[i-1], [u,v]=border[i];
    if ((y>lat)!==(v>lat) && lng < (u-x)*(lat-y)/(v-y)+x) inside=!inside;
  }
  return inside;
}

for (const [id,name,lat,lng,cafe] of district as [string,string,number,number,number][]) {
  if (id==="3040000-104-2022-00084") continue; // 김원관 위치 사용
  if (id.startsWith("3040000-")) PLACES.push({id:"gj-"+id,name,lat,lng,category:cafe?"cafe":"restaurant"});
}
const index = new Map(PLACES.map(p=>[p.id,p]));
export function getPlace(id:string) { return index.get(id); }

const aliases: Record<string, string[]> = {
  "gj-3040000-101-2011-00286": ["오스테리어현"],
  "emart-gwang": ["광토", "광개", "편의점"],
  "emart-yulgok": ["편의점"],
  "cu-ai": ["대센", "대양에이아이센터","편의점","씨유"],
  "dongcheon-gwan-library": ["학정", "도서관"],
  "cu-student": ["학관","편의점","씨유"],
};
const compact = (s: string) => s.toLowerCase().replace(/\s/g, "");
function initials(text: string) {
  return text.replace(/[가-힣]/g, c => "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[Math.floor((c.charCodeAt(0)-44032)/588)]);
}
export function searchParts(query: string) {
  const match = /(?:지하\s*|B)?\d{1,2}\s*층/i.exec(query);
  return {term: match ? query.replace(match[0],"").trim() : query.trim(),
    floor: match?.[0].replace(/\s/g,"").replace(/^b/i,"지하") ?? ""};
}
export function matches(place: Place, term: string, shorthand = true) {
  const q = compact(term);
  return [place.name, ...(shorthand ? aliases[place.id] ?? [] : [])]
    .some(s => compact(s).includes(q) || (shorthand && initials(compact(s)).includes(q)));
}
export function validNearby(p: Place) {
  return p && typeof p.id === "string" && /^kakao-\d{1,20}$/.test(p.id)
    && typeof p.name === "string" && !!p.name.trim() && p.name.length <= 100
    && ["restaurant","cafe"].includes(p.category) && Number.isFinite(p.lat)
    && Number.isFinite(p.lng) && inGwangjin(p.lat,p.lng);
}
