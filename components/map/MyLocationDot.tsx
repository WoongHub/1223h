import styles from "./map.module.css";

/** 내 위치 점. 방향을 알면 부채꼴을, 모르면 옅은 원을 함께 보여준다. */
export function MyLocationDot({ heading }: { heading: number | null }) {
  return (
    <div className={styles.me} role="img" aria-label="현재 위치">
      <svg width="140" height="140" viewBox="-70 -70 140 140" aria-hidden="true">
        <defs>
          <radialGradient id="my-heading" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="66">
            <stop offset="0" stopColor="#1A73FF" stopOpacity="0.65" />
            <stop offset="1" stopColor="#1A73FF" stopOpacity="0" />
          </radialGradient>
        </defs>
        {heading === null ? (
          <circle r="26" fill="#1A73FF" opacity="0.18" />
        ) : (
          <path
            className={styles.meHeading}
            style={{ transform: `rotate(${heading}deg)` }}
            d="M0 0 L-28 -60 A66 66 0 0 1 28 -60 Z"
            fill="url(#my-heading)"
          />
        )}
        <circle className={styles.meDot} r="9.5" fill="#1A73FF" stroke="#fff" strokeWidth="3" />
      </svg>
    </div>
  );
}
