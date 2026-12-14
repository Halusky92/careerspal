/** Faint parallels and meridians. No stars. */
export default function GlobeGround() {
  const meridians = [26, 42, 58, 74];
  const parallels = [22, 38, 54, 70];
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full" aria-hidden="true" focusable="false">
      <circle cx="100" cy="100" r="78" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="0.8" />
      {meridians.map((rx) => (
        <ellipse key={`m-${rx}`} cx="100" cy="100" rx={rx} ry="78" fill="none" stroke="rgba(110,231,183,0.22)" strokeWidth="0.7" />
      ))}
      {parallels.map((ry) => (
        <ellipse key={`p-${ry}`} cx="100" cy="100" rx="78" ry={ry} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="0.7" />
      ))}
    </svg>
  );
}
