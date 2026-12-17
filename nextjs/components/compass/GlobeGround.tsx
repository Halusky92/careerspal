/** Thin teal and lavender meridians. The meridian group drifts one full turn every 120s. */
const BLINKS = [
  { cx: 62, cy: 84, delay: "0s" },
  { cx: 118, cy: 70, delay: "1.1s" },
  { cx: 142, cy: 108, delay: "2.2s" },
  { cx: 86, cy: 128, delay: "0.6s" },
  { cx: 108, cy: 96, delay: "1.8s" },
  { cx: 74, cy: 58, delay: "2.8s" },
] as const;

const TEAL = "rgba(94,234,212,0.10)";
const LAVENDER = "rgba(196,181,253,0.11)";

export default function GlobeGround({ turn = false }: { turn?: boolean }) {
  const meridians = [18, 34, 50, 66];
  const parallels = [24, 40, 56, 72];
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="cp-globe-fade" cx="50%" cy="50%" r="50%">
          <stop offset="52%" stopColor="white" />
          <stop offset="100%" stopColor="black" />
        </radialGradient>
        <mask id="cp-globe-mask">
          <rect width="200" height="200" fill="url(#cp-globe-fade)" />
        </mask>
      </defs>
      <g mask="url(#cp-globe-mask)">
        <circle cx="100" cy="100" r="78" fill="none" stroke={LAVENDER} strokeWidth="0.6" />
        <g className={turn ? "cp-globe-turn" : ""}>
          {meridians.map((rx) => (
            <ellipse key={`m-${rx}`} cx="100" cy="100" rx={rx} ry="78" fill="none" stroke={TEAL} strokeWidth="0.55" />
          ))}
        </g>
        {parallels.map((ry) => (
          <ellipse key={`p-${ry}`} cx="100" cy="100" rx="78" ry={ry} fill="none" stroke={LAVENDER} strokeWidth="0.55" />
        ))}
        {turn
          ? BLINKS.map((dot) => (
              <circle
                key={`${dot.cx}-${dot.cy}`}
                className="cp-globe-dot"
                cx={dot.cx}
                cy={dot.cy}
                r="1.4"
                fill="#5eead4"
                style={{ animationDelay: dot.delay }}
              />
            ))
          : null}
      </g>
    </svg>
  );
}
