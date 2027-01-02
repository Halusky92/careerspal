const ROWS = [
  { feature: "Browse jobs", free: "yes", premium: "yes" },
  { feature: "Published salaries", free: "yes", premium: "yes" },
  { feature: "Advanced filtering", free: "yes", premium: "yes" },
  { feature: "Career Compass", free: "yes", premium: "yes" },
  { feature: "Saved search", free: "1", premium: "2" },
  { feature: "Email alerts", free: "Every Tuesday", premium: "Instant" },
  { feature: "Follow companies", free: "Up to 3", premium: "Unlimited" },
  { feature: "Alerts from followed companies", free: "Weekly", premium: "Instant" },
  { feature: "Unlock Apply", free: "no", premium: "yes" },
  { feature: "Price", free: "$0", premium: "price" },
] as const;

const FREE_FOR_EVERYONE = [
  "Operations niche: Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff.",
  "A listing shows the pay the employer included.",
  "A listing is reviewed before it goes on the public board.",
] as const;

function CompareCell({ value }: { value: string }) {
  if (value === "yes") {
    return (
      <span className="text-base font-semibold text-[#5eead4]" aria-label="Yes">
        ✓
      </span>
    );
  }
  if (value === "no") {
    return (
      <span className="text-white/55" aria-label="No">
        No
      </span>
    );
  }
  return <>{value}</>;
}

export default function PremiumPlanCompare({
  className = "",
  collapsed = false,
  premiumPrice = "$14.99/month",
}: {
  className?: string;
  collapsed?: boolean;
  premiumPrice?: string;
}) {
  const table = (
    <>
      <div className="mx-auto mt-6 max-w-3xl overflow-x-auto">
        <table className="w-full min-w-[20rem] border-collapse text-left text-sm text-white">
          <thead>
            <tr className="border-b border-white/15">
              <th className="px-3 py-3 font-semibold">Feature</th>
              <th className="px-3 py-3 font-semibold">Free</th>
              <th className="bg-[rgba(13,148,136,0.16)] px-3 py-3 font-semibold">Premium</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.feature} className="border-b border-white/10">
                <th className="px-3 py-3 font-medium text-white/90">{row.feature}</th>
                <td className="px-3 py-3 text-white/80">
                  <CompareCell value={row.free} />
                </td>
                <td className="bg-[rgba(13,148,136,0.12)] px-3 py-3 text-white">
                  <CompareCell value={row.feature === "Price" ? premiumPrice : row.premium} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mx-auto mt-6 max-w-3xl">
        <h3 className="text-center text-sm font-semibold text-white">Free for everyone</h3>
        <ul className="mt-3 space-y-2 text-sm leading-5 text-white/75">
          {FREE_FOR_EVERYONE.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </>
  );

  if (collapsed) {
    return (
      <details className={className}>
        <summary className="cursor-pointer text-center text-sm font-semibold text-white">Compare Free and Premium</summary>
        <div className="mt-4" aria-label="Free and Premium">
          {table}
        </div>
      </details>
    );
  }

  return (
    <section className={className} aria-label="Free and Premium">
      <h2 className="text-center text-2xl font-semibold tracking-tight text-white">Free and Premium</h2>
      {table}
    </section>
  );
}
