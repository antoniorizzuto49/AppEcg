/** Marchio: un complesso PQRST su un quadrato di carta millimetrata. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <rect width="32" height="32" rx="8" fill="#fff5f5" />
      <path d="M8 0v32M16 0v32M24 0v32M0 8h32M0 16h32M0 24h32" stroke="#f9c5c5" strokeWidth="1" />
      <path
        d="M2 19h6l1.5-2.5L11 19h2.5l1.5 2 2.5-15 2.5 17 1.5-3h2l2-3 2 3H30"
        fill="none"
        stroke="#c9303b"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
