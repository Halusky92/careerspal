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
      <svg data-floating-boat viewBox="0 0 164 36" className="block h-auto w-full overflow-hidden" fill="none">
        <g className="cp-floating-boat-waves" strokeLinecap="round">
          <path
            className="cp-floating-boat-wave"
            d="M98 32.2Q110 30.5 122 32.2T146 32.2T170 32.2T194 32.2"
            stroke="rgba(153,246,228,0.55)"
            strokeWidth="1.35"
          />
          <path
            className="cp-floating-boat-wave cp-floating-boat-wave-soft"
            d="M104 34.2Q116 33.1 128 34.2T152 34.2T176 34.2"
            stroke="rgba(226,224,236,0.32)"
            strokeWidth="1.1"
          />
        </g>
        <g className="cp-floating-boat-craft">
          <path d="M116 23C119 25 121 26.2 123 27" stroke="rgba(153,246,228,0.9)" strokeWidth="1.05" strokeLinecap="round" />
          <g className="cp-floating-boat-flag">
            <path d="M116 14H14l9 9L14 32h102V14Z" fill="#99f6e4" stroke="#083344" strokeWidth="0.9" strokeLinejoin="round" />
            <text
              key={label}
              className="cp-floating-boat-label"
              data-floating-boat-flag
              x="70"
              y="23"
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#083344"
              fontSize="13"
              fontWeight="700"
              style={{
                fontFamily: "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif",
                letterSpacing: "0.02em",
              }}
            >
              {label}
            </text>
          </g>
          {/* Same hull scale as the homepage map boat on a wide desktop (viewBox unit ≈ 0.9155px). */}
          <g transform="translate(140.31 23) scale(0.9155)">
            <path d="M22 3.6C11 3.6-2 7.2-20 6.8L-12 0-20-6.8C-2-7.2 11-3.6 22-3.6Z" fill="#0D9488" stroke="#083344" strokeWidth="0.9" />
            <path d="M-3 -2 L-3 -24 L14 -2.4 Z" fill="#99f6e4" />
          </g>
        </g>
      </svg>
    </div>
  );
}
