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
          "text-[13px] font-semibold tabular-nums leading-none",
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
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 sm:flex-nowrap sm:px-3"
    >
      <div className="min-w-0">
        <dl className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 sm:flex-nowrap">
          <Stat label="Active jobs" value={formatCount(active)} />
          <Stat label="Companies" value={formatCount(companies)} />
          <Stat label="New this week" value={`+${formatCount(newThisWeek)}`} accent />
        </dl>
        <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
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
        <div className="flex shrink-0 items-center gap-2 sm:border-l sm:border-slate-100 sm:pl-3">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold leading-4 text-indigo-950">Email alert</p>
            <p className="text-[11px] leading-4 text-indigo-800/80">
              {emailAlertCadence(alertAudience)}
            </p>
            {alertAudience === "account" ? (
              <Link
                href="/upgrade"
                className="text-[11px] font-medium leading-4 text-indigo-700 underline decoration-indigo-200 underline-offset-2 hover:text-indigo-900"
              >
                Instant email
              </Link>
            ) : null}
          </div>
          <Link
            href={alertHref}
            className="inline-flex h-7 shrink-0 items-center rounded-full bg-indigo-600 px-2.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
          >
            Set alert
          </Link>
        </div>
      ) : null}
    </section>
  );
}
