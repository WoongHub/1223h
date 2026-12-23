"use client";
import {useRef,useState} from "react";
import {features} from "@/lib/features";

export function Photo({change,busy}:{change:(v?:string)=>void;busy:(v:boolean)=>void}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const [message,setMessage]=useState("");
  const [loaded,setLoaded]=useState(false);
  const [working,setWorking]=useState(false);
  async function processFile(file:File){
    change(); setLoaded(false); busy(true);setWorking(true);
    setMessage("얼굴과 글자를 확인하고 있어요…");
    try{
      if(file.size>15_000_000) throw new Error();
      const image=await createImageBitmap(file);
      const c=canvas.current!;
      const ratio=Math.min(1,900/Math.max(image.width,image.height));
      c.width=image.width*ratio;c.height=image.height*ratio;
      const ctx=c.getContext("2d")!;
      ctx.drawImage(image,0,0,c.width,c.height);image.close();
      ctx.fillStyle="#192338";
      if(features.masking){
        const blob=await new Promise<Blob|null>(done=>c.toBlob(done,"image/jpeg",0.78));
        if(!blob)throw new Error();
        const res=await fetch("/api/privacy",{method:"POST",body:blob});
        if(!res.ok)throw new Error();
        const boxes:number[][]=await res.json();
        for(const [x,y,w,h] of boxes)ctx.fillRect(x*c.width-3,y*c.height-3,w*c.width+6,h*c.height+6);
        setMessage(boxes.length+"곳 자동 가림 · 빠진 곳은 사진을 눌러 가려 주세요.");
      }else setMessage("개인정보가 있는 곳을 눌러 가려 주세요.");
      change(c.toDataURL("image/jpeg",0.75));setLoaded(true);
    }catch{setMessage("사진을 확인할 수 없어 첨부하지 않았어요. 다른 사진을 선택하세요.");}
    finally{busy(false);setWorking(false);}
  }
  return <div className="photoInput">
    <label>＋ 사진 첨부<input type="file" accept="image/*" disabled={working} onChange={e=>{
      const f=e.target.files?.[0];if(f)void processFile(f);e.target.value="";
    }}/></label>
    {loaded && <button type="button" onClick={()=>{setLoaded(false);change();setMessage("");}}>사진 삭제</button>}
    <p className="muted" role="status">{message||"선택한 사진은 서버에서 가림 처리 후 미리 확인할 수 있어요."}</p>
    <canvas hidden={!loaded} ref={canvas} onClick={e=>{
      const c=e.currentTarget,rect=c.getBoundingClientRect(),size=c.width*0.17;
      c.getContext("2d")!.fillRect((e.clientX-rect.left)*c.width/rect.width-size/2,(e.clientY-rect.top)*c.height/rect.height-size/2,size,size);
      change(c.toDataURL("image/jpeg",0.75));
    }}/>
  </div>
}
