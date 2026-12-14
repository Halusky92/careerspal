const POINTS = ["We read company boards.", "New roles are checked.", "You apply first."] as const;

/** Three short points under the homepage jobs. The hero button lights these dots, then opens Career Compass. */
export default function CompassHomeStart() {
  return (
    <section id="career-compass-start" aria-label="Career Compass" className="mt-6 border-t border-[#e4e0ee] pt-5">
      <ol className="space-y-2.5">
        {POINTS.map((point) => (
          <li key={point} className="flex items-center gap-2.5 text-sm text-slate-700">
            <span className="cp-start-dot h-2 w-2 shrink-0 rounded-full bg-[#e4e0ee]" aria-hidden="true" />
            {point}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm font-medium text-slate-900">Then a short list of Operations roles, with pay.</p>
    </section>
  );
}
