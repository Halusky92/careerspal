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
    <div className="flex items-baseline gap-1.5 whitespace-nowrap">
      <dd
        className={[
          "text-sm font-semibold tabular-nums leading-5",
          accent ? "text-indigo-700" : "text-slate-900",
        ].join(" ")}
      >
        {value}
      </dd>
      <dt
        className={[
          "text-sm font-medium leading-5",
          accent ? "text-indigo-600" : "text-slate-500",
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
  const cadence = emailAlertCadence(alertAudience);
  return (
    <section
      aria-label="Live board"
      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between lg:gap-4"
    >
      <div className="flex min-w-0 flex-col justify-center gap-1">
        <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:flex-nowrap">
          <Stat label="Active jobs" value={formatCount(active)} />
          <Stat label="Companies" value={formatCount(companies)} />
          <Stat label="New this week" value={`+${formatCount(newThisWeek)}`} accent />
        </dl>
        {paid ? null : (
          <p className="text-sm leading-5 text-slate-500">
            New roles are on Premium for 24 hours.{" "}
            <Link
              href="/upgrade"
              onClick={onPremiumClick}
              className="font-medium text-indigo-700 underline decoration-indigo-200 underline-offset-2 hover:text-indigo-900"
            >
              See Premium
            </Link>
          </p>
        )}
      </div>
      {alertHref ? (
        <div className="flex shrink-0 items-center gap-3 lg:border-l lg:border-slate-100 lg:pl-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-5 text-indigo-950">Email alert</p>
            {cadence ? <p className="text-sm leading-5 text-indigo-800/80">{cadence}</p> : null}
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
            className="inline-flex h-9 shrink-0 items-center rounded-full bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Set alert
          </Link>
        </div>
      ) : null}
    </section>
  );
}
