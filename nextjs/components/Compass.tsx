type CompassProps = {
  className?: string;
  /** Needle eases back and forth while a result list is loading. */
  spinning?: boolean;
  /** Needle rests off north once the board is personalized. */
  oriented?: boolean;
};

/** Minimalist compass in the logo teal. Color comes from `currentColor`. */
export default function Compass({ className = "", spinning = false, oriented = false }: CompassProps) {
  const motion = spinning ? "is-searching" : oriented ? "is-personal" : "";
  return (
    <svg
      viewBox="0 0 64 64"
      className={`cp-compass ${motion} ${className}`.trim()}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="32" cy="32" r="26" stroke="currentColor" strokeWidth="1.25" opacity="0.9" />
      <circle cx="32" cy="32" r="20" stroke="currentColor" strokeWidth="0.75" opacity="0.4" />
      <path d="M32 8v5M32 51v5M8 32h5M51 32h5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
      <g className="cp-compass-needle">
        <path d="M32 16 L35.2 32 L32 30.2 L28.8 32 Z" fill="currentColor" />
        <path d="M32 48 L35.2 32 L32 33.8 L28.8 32 Z" fill="currentColor" opacity="0.35" />
        <circle cx="32" cy="32" r="2" fill="currentColor" />
      </g>
    </svg>
  );
}
