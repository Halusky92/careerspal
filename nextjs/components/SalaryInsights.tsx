import Link from "next/link";
import type { SalaryBucket } from "../lib/salaryBoardSummary";

function formatCompact(amount: number) {
  const rounded = Math.round(amount / 1000) * 1000;
  if (rounded >= 10_000) return `$${Math.round(rounded / 1000)}k`;
  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(rounded)}`;
}

function medianShare(bucket: SalaryBucket) {
  const span = bucket.max - bucket.min;
  if (span <= 0) return 50;
  return Math.min(100, Math.max(0, ((bucket.median - bucket.min) / span) * 100));
}

export default function SalaryInsights({ buckets }: { buckets: SalaryBucket[] }) {
  return (
    <div className="bg-[#282241]">
      <div className="mx-auto max-w-xl px-4 py-6">
        <h1 className="text-xl font-semibold tracking-tight text-white">Pay on the board</h1>
        <p className="mt-1.5 text-sm leading-6 text-white/80">
          The bar is the lowest to highest listing midpoint. The mark is the median. USD roles only. Not a market-wide salary survey.
        </p>

        {buckets.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#E0D4AC] bg-[#F8F4E7] px-4 py-6 text-center">
            <p className="text-sm text-[#29243B]">Not enough parsed salaries in one category yet.</p>
            <Link href="/jobs" className="mt-3 inline-flex text-sm font-medium text-[#0F766E] hover:underline">
              Browse jobs
            </Link>
          </div>
        ) : (
          <ul className="mt-4 space-y-2">
            {buckets.map((bucket) => {
              const share = medianShare(bucket);
              return (
                <li key={bucket.category}>
                  <Link
                    href={`/jobs?category=${encodeURIComponent(bucket.category)}`}
                    className="block rounded-xl border border-[#E0D4AC] bg-[#F8F4E7] px-3 py-2.5"
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm font-semibold text-[#0F766E]">{bucket.label}</span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-[#29243B]">
                        {formatCompact(bucket.min)}–{formatCompact(bucket.max)}
                      </span>
                    </span>
                    <span className="relative mt-2 block h-1.5 rounded-full bg-[#EDE3C7]">
                      <span className="absolute inset-y-0 left-0 rounded-full bg-[#0D9488]" style={{ width: "100%" }} />
                      <span
                        className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#F8F4E7] bg-[#29243B]"
                        style={{ left: `${share}%` }}
                      />
                    </span>
                    <span className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#706653]">
                      <span>
                        {bucket.count} {bucket.count === 1 ? "listing" : "listings"}
                        {bucket.count < 8 ? <span className="ml-1.5 rounded-full bg-[#F5EDCF] px-1.5 py-0.5 text-[#29243B]">small sample</span> : null}
                      </span>
                      <span className="tabular-nums">median {formatCompact(bucket.median)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
