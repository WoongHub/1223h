import {Icon} from "./Icon";
import { STATUS, timeAgo } from "@/lib/status";
import type { Place, Report } from "@/lib/types";
import styles from "./map.module.css";

export type PinData = { place:Place; edge?:string; below?:boolean; report?:Report & {confirmedAt?:string}; showAge?:boolean; locked?:boolean; warning?:boolean;
  demand?:number; reward?:number; group?:number; selected?:boolean; open:()=>void };

export function Pin({place,edge,below,report,showAge,warning,demand,reward,group,selected,open}:PinData){
  const info=report && STATUS[report.status];
  const label=[place.name,group?"외 "+group+"곳":"",warning?"제보 충돌":"",info?.label,
    report&&showAge?timeAgo(report.confirmedAt??report.createdAt):"", demand?"수요 "+demand:"",reward?"제보하면 "+reward+"코인":""].filter(Boolean).join(" ");
  const kind=place.id.startsWith("cu-")||place.id.startsWith("emart-")?"store":place.category;
  const [title,building]=kind==="store"?place.name.split(/ (?=[^ ]+(?:층|호)$)/):place.name.split(" · ");
  if(showAge)return <button type="button" className={styles.bubble} aria-label={label}
    data-kind={kind} data-edge={edge} data-below={below} data-selected={selected} onClick={open}>
    <span className={styles.symbol}><Icon name={kind}/></span>
    <span className={styles.caption}>
      <b>{title}</b>
      {demand?<small>수요 {demand}</small>:report && info?
        <small><i style={{background:info.bg}}/>{warning?"충돌":info.label} · {timeAgo(report.confirmedAt??report.createdAt)}</small>
        :building?<small>{building}</small>:null}
    </span>
    {group && <strong>+{group}</strong>}
    {reward && <em className={styles.reward}>+{reward}</em>}
  </button>;
  return <button type="button" aria-label={label} title={label} className={styles.pin}
    data-selected={selected} data-category={place.category} data-active={!!report||!!group||!!demand}
    onClick={open}>
    <span style={{background:info?.bg,color:info?.fg}}>
      {group?group+1:demand|| (warning?"!":<Icon name={kind}/>)}
    </span>
    {reward && <em className={styles.reward}>+{reward}</em>}
  </button>;
}
