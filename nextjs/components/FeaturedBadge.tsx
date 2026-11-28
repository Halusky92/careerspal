import { featuredLabel } from "../lib/featuredListing";
import type { Job } from "../types";

export default function FeaturedBadge({
  job,
  size = "sm",
}: {
  job: Pick<Job, "planType" | "plan">;
  size?: "sm" | "md";
}) {
  const label = featuredLabel(job);
  if (!label) return null;
  return (
    <span
      className={[
        "inline-flex items-center rounded bg-[#e4c56a] font-semibold uppercase tracking-wide text-slate-950",
        size === "md" ? "px-2 py-0.5 text-[11px]" : "px-1.5 py-px text-[9px]",
      ].join(" ")}
    >
      {label}
    </span>
  );
}
