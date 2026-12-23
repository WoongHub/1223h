import type { VerifiedReport } from "./reports";
import { STATUS } from "./status";

// 장소별 최신 제보에서 유사한 키워드를 연결하고, TextRank에 이용 제한·확인 수를 반영한다.
export function briefing(rows:VerifiedReport[]) {
  const latest = [...new Map([...rows].reverse().map(r=>[r.placeId,r])).values()].slice(-60);
  const words = latest.map(r=>new Set([r.status,...(r.note??"").split(/\s+/).filter(x=>x.length>1)]));
  const weights=words.map((a,i)=>words.map((b,j)=>i===j?0:[...a].filter(x=>b.has(x)).length/Math.sqrt(a.size*b.size)));
  const sums=weights.map(row=>row.reduce((a,b)=>a+b,0)||1);
  let scores=latest.map(()=>1);
  for(let n=0;n<10;n++) scores=weights.map(row=>0.15+0.85*row.reduce((v,w,j)=>v+w*scores[j]/sums[j],0));
  const priority=latest.map((r,i)=>scores[i]+(STATUS[r.status].blocked?4:r.status==="crowd_high"?2:0)
    +Math.min(1,r.agree/3)-Math.min(1,r.disagree/3));
  return latest.map((r,i)=>({r,score:priority[i]})).sort((a,b)=>b.score-a.score ||
    b.r.createdAt.localeCompare(a.r.createdAt)).slice(0,4).map(x=>x.r);
}
