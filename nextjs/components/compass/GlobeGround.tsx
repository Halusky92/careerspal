/** Faint parallels and meridians. No stars. */
const BLINKS = [
  { cx: 62, cy: 84, delay: "0s" },
  { cx: 118, cy: 70, delay: "1.1s" },
  { cx: 142, cy: 108, delay: "2.2s" },
  { cx: 86, cy: 128, delay: "0.6s" },
  { cx: 108, cy: 96, delay: "1.8s" },
  { cx: 74, cy: 58, delay: "2.8s" },
] as const;

export default function GlobeGround({ turn = false }: { turn?: boolean }) {
  const meridians = [26, 42, 58, 74];
  const parallels = [22, 38, 54, 70];
  return (
    <svg viewBox="0 0 200 200" className={`h-full w-full ${turn ? "cp-globe-turn" : ""}`} aria-hidden="true" focusable="false">
      <circle cx="100" cy="100" r="78" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="0.8" />
      {meridians.map((rx) => (
        <ellipse key={`m-${rx}`} cx="100" cy="100" rx={rx} ry="78" fill="none" stroke="rgba(110,231,183,0.22)" strokeWidth="0.7" />
      ))}
      {parallels.map((ry) => (
        <ellipse key={`p-${ry}`} cx="100" cy="100" rx="78" ry={ry} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="0.7" />
      ))}
      {turn
        ? BLINKS.map((dot) => (
            <circle
              key={`${dot.cx}-${dot.cy}`}
              className="cp-globe-dot"
              cx={dot.cx}
              cy={dot.cy}
              r="2.6"
              fill="#6ee7b7"
              style={{ animationDelay: dot.delay }}
            />
          ))
        : null}
    </svg>
  );
}
