import Link from "next/link";
import { emailAlertCadence, type AlertAudience } from "./EmailAlertBar";

type BoardAccess = "guest" | "registered" | "paid";

function formatCount(value: number) {
  const n = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  return n.toLocaleString("en-US");
}

function Stat({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="flex items-baseline gap-1 whitespace-nowrap">
      <dd
        className={[
          "text-base font-semibold tabular-nums leading-none",
          accent ? "text-indigo-700" : "text-slate-900",
        ].join(" ")}
      >
        {value}
      </dd>
      <dt
        className={[
          "text-[10px] font-medium uppercase tracking-[0.08em]",
          accent ? "text-indigo-500" : "text-slate-400",
        ].join(" ")}
      >
        {label}
      </dt>
    </div>
  );
}

export default function BoardStatsStrip({
  active,
  companies,
  newThisWeek,
  access = "guest",
  onPremiumClick,
  alertHref,
  alertAudience = "guest",
}: {
  active: number;
  companies: number;
  newThisWeek: number;
  access?: BoardAccess;
  onPremiumClick?: () => void;
  alertHref?: string;
  alertAudience?: AlertAudience;
}) {
  const paid = access === "paid";
  return (
    <section
      aria-label="Live board"
      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between lg:gap-6"
    >
      <div className="min-w-0">
        <dl className="flex flex-wrap items-baseline gap-x-3 gap-y-1 sm:flex-nowrap">
          <Stat label="Active jobs" value={formatCount(active)} />
          <Stat label="Companies" value={formatCount(companies)} />
          <Stat label="New this week" value={`+${formatCount(newThisWeek)}`} accent />
        </dl>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          {paid ? "You're seeing new roles first." : "New roles are on Premium for 24 hours."}
          {paid ? null : (
            <>
              {" "}
              <Link
                href="/upgrade"
                onClick={onPremiumClick}
                className="font-medium text-indigo-700 underline decoration-indigo-200 underline-offset-2 hover:text-indigo-900"
              >
                See Premium
              </Link>
            </>
          )}
        </p>
      </div>
      {alertHref ? (
        <div className="flex shrink-0 items-center gap-3 lg:border-l lg:border-slate-100 lg:pl-5">
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-5 text-indigo-950">Email alert</p>
            <p className="text-sm leading-5 text-indigo-800/80">
              {emailAlertCadence(alertAudience)}
            </p>
            {alertAudience === "account" ? (
              <Link
                href="/upgrade"
                className="text-sm font-medium leading-5 text-indigo-700 underline decoration-indigo-200 underline-offset-2 hover:text-indigo-900"
              >
                Instant email
              </Link>
            ) : null}
          </div>
          <Link
            href={alertHref}
            className="inline-flex h-10 shrink-0 items-center rounded-full bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Set alert
          </Link>
        </div>
      ) : null}
    </section>
  );
}
