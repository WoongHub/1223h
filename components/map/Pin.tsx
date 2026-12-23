import Link from "next/link";
import { STATUS } from "@/lib/status";
import type { Place, Report } from "@/lib/types";
import styles from "./map.module.css";

export type PinData = { place: Place; report?: Report; locked?: boolean };

export function Pin({ place, report, locked }: PinData) {
  const info = report && STATUS[report.status];
  return (
    <Link
      href={`/place/${place.id}`}
      className={styles.pin}
      style={{ background: info?.bg ?? "#FFFFFF", color: info?.fg ?? "#14202B" }}
    >
      <span>{place.name}</span>
      {!locked && <strong>{info?.label ?? "제보 없음"}</strong>}
    </Link>
  );
}
