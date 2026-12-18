type FloatingBoatProps = {
  /** Short flag text. The alerts page passes JOBS or COMPANIES. */
  label: string;
  className?: string;
};

/**
 * The homepage map boat, moored. Other pages can drop the same piece in a corner.
 * Hull and sail paths are the HeroMapBoat graphic.
 */
export default function FloatingBoat({ label, className = "" }: FloatingBoatProps) {
  return (
    <div className={`cp-floating-boat pointer-events-none ${className}`.trim()} aria-hidden="true">
      <svg data-floating-boat viewBox="0 0 186 84" className="block h-auto w-full overflow-hidden" fill="none">
        <g className="cp-floating-boat-waves" strokeLinecap="round">
          <path
            className="cp-floating-boat-wave"
            d="M-36 78Q-24 75-12 78T12 78T36 78T60 78T84 78T108 78T132 78T156 78T180 78T204 78T228 78"
            stroke="rgba(153,246,228,0.55)"
            strokeWidth="1.35"
          />
          <path
            className="cp-floating-boat-wave cp-floating-boat-wave-soft"
            d="M-28 81.5Q-14 79.5 0 81.5T28 81.5T56 81.5T84 81.5T112 81.5T140 81.5T168 81.5T196 81.5T224 81.5"
            stroke="rgba(226,224,236,0.32)"
            strokeWidth="1.1"
          />
        </g>
        <g className="cp-floating-boat-craft">
          <path d="M92 57C96 62 98 65 100 66" stroke="rgba(153,246,228,0.9)" strokeWidth="1.05" strokeLinecap="round" />
          <g className="cp-floating-boat-flag">
            <path d="M92 46.5H6l8 10L6 66.5h86V46.5Z" fill="#99f6e4" stroke="#083344" strokeWidth="0.9" strokeLinejoin="round" />
            <text
              key={label}
              className="cp-floating-boat-label"
              data-floating-boat-flag
              x="52"
              y="56.5"
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#083344"
              fontSize="9.6"
              fontWeight="700"
              style={{
                fontFamily: "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif",
                letterSpacing: "0.02em",
              }}
            >
              {label}
            </text>
          </g>
          <g transform="translate(136 64) scale(1.95)">
            <path d="M22 3.6C11 3.6-2 7.2-20 6.8L-12 0-20-6.8C-2-7.2 11-3.6 22-3.6Z" fill="#0D9488" stroke="#083344" strokeWidth="0.9" />
            <path d="M-3 -2 L-3 -24 L14 -2.4 Z" fill="#99f6e4" />
          </g>
        </g>
      </svg>
    </div>
  );
}
