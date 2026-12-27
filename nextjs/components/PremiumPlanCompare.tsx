const ROWS = [
  { feature: "Browse jobs", free: "Yes", premium: "Yes" },
  { feature: "Published salaries", free: "Yes", premium: "Yes" },
  { feature: "Saved search", free: "Yes", premium: "Yes" },
  { feature: "Job alerts", free: "Weekly", premium: "Instant" },
  { feature: "Direct applications", free: "No", premium: "Yes" },
] as const;

export default function PremiumPlanCompare({ className = "" }: { className?: string }) {
  return (
    <section className={className} aria-label="Free and Premium">
      <h2 className="text-center text-2xl font-semibold tracking-tight text-white">Free and Premium</h2>
      <div className="mx-auto mt-6 max-w-3xl overflow-x-auto">
        <table className="w-full min-w-[20rem] border-collapse text-left text-sm text-white">
          <thead>
            <tr className="border-b border-white/15">
              <th className="px-3 py-3 font-semibold">Features</th>
              <th className="px-3 py-3 font-semibold">Free</th>
              <th className="px-3 py-3 font-semibold">Premium</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.feature} className="border-b border-white/10">
                <th className="px-3 py-3 font-medium text-white/90">{row.feature}</th>
                <td className="px-3 py-3 text-white/80">{row.free}</td>
                <td className="px-3 py-3 text-white">{row.premium}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
