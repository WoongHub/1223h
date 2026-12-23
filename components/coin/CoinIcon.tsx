export function CoinIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none", display: "block" }}>
      <circle cx="12" cy="12" r="11" fill="#E9A800" />
      <circle cx="12" cy="12" r="8.6" fill="#FFD23F" />
      <path
        d="M8 9.2l1.7 6L12 10.4l2.3 4.8 1.7-6"
        fill="none"
        stroke="#7A4B00"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
