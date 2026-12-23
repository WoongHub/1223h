import {useEffect,useRef,useState} from "react";
import {CAMPUS_CENTER,type LatLng} from "@/lib/geo";
import type {Place} from "@/lib/types";
import type {View} from "./KakaoMap";
import {MyLocationDot} from "./MyLocationDot";
import {Pin,type PinData} from "./Pin";
import {useCovered} from "./useCovered";
import styles from "./map.module.css";

type Point={x:number;y:number};
const rad=Math.PI/180;
function project(p:LatLng,size:number){
  return {x:(p.lng+180)/360*size,y:(1-Math.asinh(Math.tan(p.lat*rad))/Math.PI)*size/2};
}
function unproject(x:number,y:number,size:number){
  return {lng:x/size*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*y/size)))/rad};
}
type Props={
  onPan:()=>void; pins:PinData[];center?:LatLng;location?:LatLng;heading:number|null;trayHeight?:number;tap:(pins:PinData[],p:LatLng,level:number,group:Props["onGroup"])=>void;onView:(view:View)=>void;onGroup:(places:Place[])=>void;
  cluster:(pins:PinData[],level:number,group:Props["onGroup"])=>PinData[];
};

export function LocalMap({pins,center,location,heading,trayHeight,onView,onGroup,onPan,cluster,tap}:Props){
  const root=useRef<HTMLDivElement>(null);
  const covered=useCovered(trayHeight);
  const start=useRef<Point|null>(null);
  const drag=useRef<Point|null>(null);
  const [bounds,resize]=useState({width:0,height:0});
  const [pos,move]=useState<LatLng>(center??CAMPUS_CENTER);
  const [zoom,setZoom]=useState(17);
  const size=256*2**zoom;
  const {width,height}=bounds;
  const latestSize=useRef(size);
  useEffect(()=>{latestSize.current=size},[size]);
  const {x,y}=project(pos,size);
  const left=x-width/2,top=y-height/2;
  function change(delta:number){setZoom(z=>Math.max(13,Math.min(19,z+delta)))}

  useEffect(()=>{
    const el=root.current!;
    const observer=new ResizeObserver(()=>resize({width:el.clientWidth,height:el.clientHeight}));
    observer.observe(el);
    let last=0;
    function wheel(e:WheelEvent){
      e.preventDefault();
      if(Date.now()-last<220)return;
      last=Date.now();
      change(e.deltaY<0?1:-1);
    }
    el.addEventListener("wheel",wheel,{passive:false});
    return ()=>{observer.disconnect();el.removeEventListener("wheel",wheel)};
  },[]);
  useEffect(()=>{
    if(!center)return;
    const frame=requestAnimationFrame(()=>{const s="accuracyMeters" in center?latestSize.current:256*2**18,p=project(center,s);move(unproject(p.x,p.y+covered()/2,s));if(!("accuracyMeters" in center))setZoom(18)});
    return ()=>cancelAnimationFrame(frame);
  },[center,covered]);
  useEffect(()=>{
    if(!width||!height)return;
    const a=unproject(left,top,size),b=unproject(left+width,top+height,size);
    const timer=setTimeout(()=>onView({lat:pos.lat,lng:pos.lng,north:a.lat,west:a.lng,south:b.lat,east:b.lng,level:20-zoom}),70);
    return ()=>clearTimeout(timer);
  },[pos,left,top,width,height,size,zoom,onView]);

  const dot=location&&project(location,size);
  const tiles=[];
  if(width&&height)for(let i=Math.floor(left/256);i*256<left+width;i++)
    for(let j=Math.floor(top/256);j*256<top+height;j++){
      const url="https://tile.openstreetmap.org/"+zoom+"/"+i+"/"+j+".png";
      tiles.push(<div key={url} style={{position:"absolute",left:i*256-Math.round(left),top:j*256-Math.round(top),width:256,height:256,backgroundImage:"url("+url+")"}}/>);
    }
  const groups=cluster(pins,20-zoom,onGroup);
  return <div ref={root} className={styles.kakao} style={{overflow:"hidden",touchAction:"none",background:"#e8eee9",userSelect:"none"}}
    onPointerDown={e=>{
      if(!e.isPrimary||(e.target as HTMLElement).closest("button,a"))return;
      e.currentTarget.setPointerCapture(e.pointerId);
      start.current={x:e.clientX,y:e.clientY};
      drag.current={x:x+e.clientX,y:y+e.clientY};
    }}
    onPointerMove={e=>{
      if(!drag.current||!e.isPrimary)return;
      if(start.current && Math.hypot(e.clientX-start.current.x,e.clientY-start.current.y)>5)onPan();
      move(unproject(drag.current.x-e.clientX,drag.current.y-e.clientY,size));
    }}
    onPointerUp={e=>{
      if(!drag.current||!start.current||!e.isPrimary)return;
      const rect=e.currentTarget.getBoundingClientRect();
      if(Math.hypot(e.clientX-start.current.x,e.clientY-start.current.y)<5)
        tap(pins,unproject(left+e.clientX-rect.left,top+e.clientY-rect.top,size),20-zoom,onGroup);
      drag.current=null;
    }}
    onLostPointerCapture={()=>drag.current=null}>
    {tiles}
    {groups.map(pin=>{
      const pt=project(pin.place,size);
      return <div key={pin.place.id} className={styles.previewPin} style={{left:pt.x-left,top:pt.y-top}}><Pin {...pin}/></div>;
    })}
    {dot&&<div style={{position:"absolute",left:dot.x-left,top:dot.y-top}}><MyLocationDot heading={heading}/></div>}
    <div style={{position:"absolute",left:14,bottom:"calc(30px + var(--covered))",display:"grid",borderRadius:12,overflow:"hidden",background:"white",boxShadow:"0 2px 8px #0002"}}>
      {[1,-1].map(d=><button key={d} aria-label={d===1?"지도 확대":"지도 축소"} onClick={()=>change(d)} style={{width:40,height:40,fontSize:22}}>{d===1?"+":"−"}</button>)}
    </div>
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" style={{position:"absolute",bottom:"var(--covered)",left:0,background:"white",fontSize:11,padding:"2px 5px"}}>© OpenStreetMap contributors</a>
  </div>;
}
