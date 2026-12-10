import Link from "next/link";
import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "../lib/boardAccess";
import { trackFunnel } from "../lib/funnelTrack";

function FogRow({ titleWidth, companyWidth }: { titleWidth: string; companyWidth: string }) {
  return (
    <div className="cp-job-card border border-[#c6a15b] bg-[#fbf8f2] px-2.5 py-2.5" aria-hidden="true">
      <div className="flex items-center gap-2.5 blur-[6px]">
        <div className="h-9 w-9 shrink-0 rounded-md border border-[#e7d7a8] bg-white" />
        <div className="min-w-0 flex-1">
          <div className={`h-3 rounded bg-slate-300/90 ${titleWidth}`} />
          <div className={`mt-1.5 h-2.5 rounded bg-slate-200 ${companyWidth}`} />
        </div>
        <div className="h-3 w-16 shrink-0 rounded bg-teal-200" />
      </div>
    </div>
  );
}

const GENERIC_HEADLINE = "New roles from the first 72 hours are open to Premium";

/** A category count is written only when more than three hidden roles are in that category. */
export function premiumFogHeadline(hidden: number | null | undefined, categoryLabel: string | null | undefined): string {
  const count = typeof hidden === "number" && Number.isFinite(hidden) ? Math.floor(hidden) : 0;
  const label = (categoryLabel || "").trim();
  if (!label || count <= 3) return GENERIC_HEADLINE;
  return `${count.toLocaleString("en-US")} roles in ${label} are on Premium for the first 72 hours`;
}

/** Two fogged role cards. The middle line is the real Premium offer and opens /upgrade. */
export default function PremiumFogCards({
  hidden = null,
  categoryLabel = null,
  from,
  className = "",
}: {
  hidden?: number | null;
  categoryLabel?: string | null;
  from: string;
  className?: string;
}) {
  const headline = premiumFogHeadline(hidden, categoryLabel);
  const price = `Premium is ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month, or ${formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year. Cancel any time.`;

  return (
    <div className={className}>
      <div className="relative">
        <div className="pointer-events-none select-none space-y-1">
          <FogRow titleWidth="w-3/5" companyWidth="w-2/5" />
          <FogRow titleWidth="w-2/5" companyWidth="w-1/3" />
        </div>
        <Link
          href="/upgrade"
          onClick={() => trackFunnel("premium_click", { from })}
          className="absolute inset-0 flex items-center justify-center px-3 text-center"
        >
          <span className="max-w-md rounded-lg bg-[#f4f6f8]/85 px-3 py-2">
            <svg viewBox="0 0 24 24" className="mx-auto h-5 w-5 text-teal-700" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" strokeLinecap="round" />
            </svg>
            <span className="mt-1.5 block text-sm font-semibold leading-5 text-slate-900">{headline}</span>
            <span className="mt-1 block text-xs leading-5 text-slate-600">{price}</span>
          </span>
        </Link>
      </div>
    </div>
  );
}
