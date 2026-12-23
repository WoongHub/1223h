import { STATUS, timeAgo } from "@/lib/status";
import type { Place, Report } from "@/lib/types";
import styles from "./map.module.css";

export type PinData = { place:Place; report?:Report & {confirmedAt?:string}; showAge?:boolean; locked?:boolean; warning?:boolean;
  demand?:number; group?:number; selected?:boolean; open:()=>void };

export function Pin({place,report,showAge,warning,demand,group,selected,open}:PinData){
  const info=report && STATUS[report.status];
  return <button type="button" className={styles.pin} data-selected={selected} onClick={open}
    style={{background:info?.bg,color:info?.fg}}>
    <span>{warning ? "⚠ " : ""}{place.name}{group ? " +"+group : ""}</span>
    {demand ? <strong>수요 {demand}</strong> : info && <strong>
      {info.label}
      {showAge && report && <time dateTime={report.confirmedAt ?? report.createdAt}>
        {timeAgo(report.confirmedAt ?? report.createdAt)}
      </time>}
    </strong>}
  </button>;
}
