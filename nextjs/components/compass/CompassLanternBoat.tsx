/** CareersPal sailboat. Hull and sail match the homepage boat. The lantern shines ahead. */
export default function CompassLanternBoat({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={`cp-compass-lantern-boat pointer-events-none mx-auto ${className}`.trim()} aria-hidden="true">
      <svg viewBox="0 0 292 92" className={`mx-auto block overflow-visible ${compact ? "h-[68px] w-[220px] sm:h-[76px] sm:w-[248px]" : "h-[88px] w-[280px] sm:h-[100px] sm:w-[316px]"}`} fill="none">
        <defs>
          <linearGradient id="cp-compass-lantern-beam-fill" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(250,204,21,0.92)" />
            <stop offset="48%" stopColor="rgba(250,204,21,0.5)" />
            <stop offset="100%" stopColor="rgba(250,204,21,0.1)" />
          </linearGradient>
        </defs>
        <g className="cp-compass-lantern-waves" strokeLinecap="round">
          <path
            className="cp-compass-lantern-wave"
            d="M8 74Q28 68 48 74T88 74T128 74T168 74"
            stroke="rgba(94,234,212,0.55)"
            strokeWidth="1.6"
          />
          <path
            className="cp-compass-lantern-wave cp-compass-lantern-wave-soft"
            d="M4 82Q26 77 48 82T92 82T136 82T176 82"
            stroke="rgba(196,181,253,0.38)"
            strokeWidth="1.3"
          />
        </g>
        <g className="cp-compass-lantern-craft">
          <g transform="translate(78 58) scale(1.35)">
            <path d="M22 3.6C11 3.6-2 7.2-20 6.8L-12 0-20-6.8C-2-7.2 11-3.6 22-3.6Z" fill="#0D9488" stroke="#083344" strokeWidth="0.9" />
            <path d="M-3 -2 L-3 -24 L14 -2.4 Z" fill="#99f6e4" />
          </g>
          <g transform="translate(109 54)">
            <g className="cp-compass-lantern-beam">
              <path d="M1.5 0 L156 -20 L156 20 Z" fill="url(#cp-compass-lantern-beam-fill)" />
            </g>
            <rect x="-3.4" y="-4.4" width="6.8" height="8.6" rx="1.5" fill="#FACC15" stroke="#083344" strokeWidth="0.7" />
            <path d="M-1.7 -1.4H1.7" stroke="#A16207" strokeWidth="0.7" />
            <circle cx="0" cy="0.5" r="1.35" fill="#FEF08A" />
          </g>
        </g>
      </svg>
    </div>
  );
}
