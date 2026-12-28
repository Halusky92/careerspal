/** CareersPal sailboat. Hull and sail match the homepage boat. The lantern searches ahead. */
export default function CompassLanternBoat({ className = "" }: { className?: string }) {
  return (
    <div className={`cp-compass-lantern-boat pointer-events-none mx-auto ${className}`.trim()} aria-hidden="true">
      <svg viewBox="0 0 168 92" className="mx-auto block h-[88px] w-[168px] overflow-visible sm:h-[100px] sm:w-[188px]" fill="none">
        <defs>
          <linearGradient id="cp-compass-lantern-beam-fill" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(250,204,21,0.78)" />
            <stop offset="100%" stopColor="rgba(250,204,21,0)" />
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
          <g transform="translate(118 46)">
            <g className="cp-compass-lantern-swing">
              <path d="M0 0V12" stroke="#c4b5fd" strokeWidth="1.2" strokeLinecap="round" />
              <rect x="-5.5" y="11" width="11" height="13" rx="2.2" fill="#5eead4" stroke="#083344" strokeWidth="0.8" />
              <path d="M-3 15.5H3" stroke="#0F766E" strokeWidth="0.8" />
              <circle className="cp-compass-lantern-glow" cx="0" cy="17.5" r="7.5" fill="rgba(94,234,212,0.22)" />
            </g>
          </g>
          <g transform="translate(109 54)">
            <g className="cp-compass-lantern-beam">
              <path d="M1.5 0 L40 -14 L40 14 Z" fill="url(#cp-compass-lantern-beam-fill)" />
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
