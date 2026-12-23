
import type {Place} from "@/lib/types";
import {validNearby} from "@/lib/places";

type Row={address_name:string;road_address_name:string;id:string;place_name:string;x:string;y:string;category_group_code:string};
export type Services={Places:new()=> {
  keywordSearch:(query:string,done:(rows:Row[],status:string)=>void,options:object)=>void;
  categorySearch:(code:string,done:(rows:Row[],status:string)=>void,options:object)=>void;
}};

export async function nearby(term:string,kind:string){
  const maps=window.kakao?.maps;
  if(!maps?.services) throw new Error("지도 검색을 준비하고 있어요.");
  const service=new maps.services.Places();
  const codes=kind==="cafe"?["CE7"]:kind==="restaurant"?["FD6"]:["FD6","CE7"];
  const result=await Promise.all(codes.map(code=>new Promise<Place[]>((resolve,reject)=>{
    const options={size:15,category_group_code:code};
    const done=(rows:Row[],status:string)=>{
      if(status==="ZERO_RESULT")return resolve([]);
      if(status!=="OK")return reject(new Error("카카오 장소 검색에 실패했어요."));
      resolve(rows.filter(r=>r.category_group_code===code && / 광진구 /.test(r.address_name) && !/능동로 209(?![0-9-])/.test(r.road_address_name) && !/군자동 98(?![0-9-])/.test(r.address_name)).map((r):Place=>({
        id:"kakao-"+r.id, name:r.place_name,lat:Number(r.y),lng:Number(r.x),
        category:code==="CE7"?"cafe":"restaurant",
      })).filter(validNearby));
    };
    service.keywordSearch("광진구 "+term,done,options);
  })));
  return result.flat();
}
