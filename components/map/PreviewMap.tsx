import { CAMPUS_CENTER } from "@/lib/geo";
import styles from "./map.module.css";
import { Pin, type PinData } from "./Pin";

/** 카카오 키가 없을 때 쓰는 임시 지도. 화면 개발은 이것만으로도 할 수 있다. */
export function PreviewMap({ pins }: { pins: PinData[] }) {
  return (
    <div className={styles.preview}>
      {pins.map((pin) => (
        <div
          key={pin.place.id}
          className={styles.previewPin}
          style={{
            left: `${50 + (pin.place.lng - CAMPUS_CENTER.lng) * 17_000}%`,
            top: `${62 - (pin.place.lat - CAMPUS_CENTER.lat) * 20_000}%`,
          }}
        >
          <Pin {...pin} />
        </div>
      ))}
      <p className={styles.previewNote}>임시 지도 (카카오 키를 넣으면 바뀌어요)</p>
    </div>
  );
}
