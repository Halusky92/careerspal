import { isEarlyAccessListing } from "../lib/listingWindow";

export default function PremiumWindowBadge({
  job,
  size = "sm",
}: {
  job: { timestamp?: number | null; publishedAt?: string | null; createdAt?: string | null };
  size?: "sm" | "md";
}) {
  if (!isEarlyAccessListing(job)) return null;
  return (
    <span
      className={[
        "inline-flex items-center rounded bg-[#e4c56a] uppercase tracking-wide text-slate-950",
        size === "md" ? "px-2 py-0.5 text-[11px] font-semibold" : "px-1 py-px text-[9px] font-normal",
      ].join(" ")}
    >
      Premium
    </span>
  );
}
