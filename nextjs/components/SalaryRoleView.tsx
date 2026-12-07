import Link from "next/link";
import SalaryFigure from "./SalaryFigure";
import { formatSalaryDisplay } from "../lib/formatSalary";
import type { SalaryRolePage } from "../lib/salaryBoardSummary";

function money(amount: number) {
  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(amount))}`;
}

function moneyShort(amount: number) {
  const rounded = Math.round(amount / 1000) * 1000;
  if (Math.abs(rounded) >= 1000) return `$${Math.round(rounded / 1000)}k`;
  return money(amount);
}

function updatedLabel(ms: number | null) {
  if (ms == null) return null;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Bratislava",
  }).format(new Date(ms));
}

function RangeRow({
  label,
  detail,
  count,
  median,
  barLow,
  barHigh,
  axisMax,
}: {
  label: string;
  detail?: string;
  count: number;
  median: number;
  barLow: number;
  barHigh: number;
  axisMax: number;
}) {
  const span = axisMax || 1;
  const left = Math.min(100, Math.max(0, (barLow / span) * 100));
  const right = Math.min(100, Math.max(left, (barHigh / span) * 100));
  const mark = Math.min(100, Math.max(0, (median / span) * 100));
  return (
    <li className="grid grid-cols-1 items-center gap-1 border-t border-slate-100 px-4 py-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_6.5rem] sm:gap-4 sm:px-5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900">{label}</p>
        <p className="text-xs text-slate-500">
          {count} {count === 1 ? "posting" : "postings"}
          {detail ? ` · ${detail}` : ""}
        </p>
      </div>
      <div className="relative h-8">
        <span className="absolute left-0 right-0 top-1/2 h-px -translate-y-1/2 bg-slate-200" />
        <span
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-teal-600"
          style={{ left: `${left}%`, width: `${Math.max(right - left, 0.6)}%` }}
        />
        <span className="absolute top-1/2 h-3.5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-slate-900" style={{ left: `${mark}%` }} />
      </div>
      <span className="text-sm font-semibold tabular-nums text-slate-900 sm:text-right">{money(median)}</span>
    </li>
  );
}

export default function SalaryRoleView({ role }: { role: SalaryRolePage }) {
  const updated = updatedLabel(role.newestAt);
  const half =
    role.barKind === "middle"
      ? `Half of these listings fall between ${money(role.barLow)} and ${money(role.barHigh)} a year.`
      : `The observed midpoints run from ${money(role.barLow)} to ${money(role.barHigh)} a year.`;
  const peak = Math.max(role.barHigh, ...role.experience.map((row) => row.barHigh), ...role.bins.map((bin) => bin.end), 1);
  const axisMax = Math.max(25000, Math.ceil(peak / 25000) * 25000);
  const binMax = Math.max(1, ...role.bins.map((bin) => bin.count));

  return (
    <div className="bg-[#f4f6f8]">
      <section className="bg-[#2A2344] px-4 pb-28 pt-12 text-center text-white sm:pt-16">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-100">{role.categoryLabel}</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{role.label} pay</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-white/80">
          The median listing midpoint for {role.label} on CareersPal is {money(role.median)} a year. {half} Based on {role.count}{" "}
          {role.count === 1 ? "listing" : "listings"}
          {role.companies > 0 ? ` from ${role.companies} ${role.companies === 1 ? "company" : "companies"}` : ""}. Not a market-wide salary survey.
        </p>
        {updated ? <p className="mt-3 text-xs text-emerald-200">Updated {updated}</p> : null}
      </section>

      <div className="mx-auto -mt-16 max-w-3xl px-4 pb-16">
        <div className="rounded-lg border border-[#c8c2dc] bg-white px-5 py-6 text-center shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Median listing midpoint</p>
          <div className="mt-3">
            <SalaryFigure yearly={role.median} />
          </div>
          <div className={`mt-5 grid gap-3 text-sm text-slate-700 ${role.lowTail != null ? "sm:grid-cols-3" : ""}`}>
            {role.lowTail != null ? (
              <p>
                Lowest 10% under <span className="font-semibold">{moneyShort(role.lowTail)}</span>
              </p>
            ) : null}
            <p>
              {role.barKind === "middle" ? "Middle half" : "Observed range"}{" "}
              <span className="font-semibold">
                {moneyShort(role.barLow)} to {moneyShort(role.barHigh)}
              </span>
            </p>
            {role.highTail != null ? (
              <p>
                Top 10% over <span className="font-semibold">{moneyShort(role.highTail)}</span>
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 overflow-hidden rounded-lg border border-[#c8c2dc] bg-[#c8c2dc] shadow-sm">
          <div className="bg-white px-4 py-4 text-center">
            <p className="text-2xl font-semibold tabular-nums text-slate-900">{role.count.toLocaleString("en-US")}</p>
            <p className="mt-1 text-xs text-slate-500">job postings</p>
          </div>
          <div className="bg-white px-4 py-4 text-center">
            <p className="text-2xl font-semibold tabular-nums text-slate-900">{role.companies.toLocaleString("en-US")}</p>
            <p className="mt-1 text-xs text-slate-500">companies</p>
          </div>
        </div>

        {role.bins.length > 0 ? (
          <section className="mt-8">
            <h2 className="text-lg font-semibold text-slate-900">How pay is spread</h2>
            <p className="mt-1 text-sm text-slate-600">Share of these listings in each step of yearly midpoint.</p>
            <div className="mt-4 rounded-lg border border-[#c8c2dc] bg-white px-4 py-4">
              <div className="flex h-36 items-end gap-1">
                {role.bins.map((bin) => {
                  const shaded = role.barKind === "middle" && bin.end > role.barLow && bin.start < role.barHigh;
                  return (
                    <div key={bin.start} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                      <div
                        className={`rounded-sm ${shaded ? "bg-teal-600" : "bg-teal-200"}`}
                        style={{ height: bin.count === 0 ? "0%" : `${Math.max(6, (bin.count / binMax) * 100)}%` }}
                        title={`${moneyShort(bin.start)} to ${moneyShort(bin.end)}: ${bin.count}`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-between text-[10px] text-slate-400">
                <span>{moneyShort(role.bins[0].start)}</span>
                <span>{moneyShort(role.bins[role.bins.length - 1].end)}</span>
              </div>
              <ul className="mt-3 space-y-1 text-xs text-slate-600">
                {role.bins.map((bin) => (
                  <li key={bin.start}>
                    {moneyShort(bin.start)} to {moneyShort(bin.end)}: {bin.count} {bin.count === 1 ? "posting" : "postings"}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        {role.experience.length > 0 ? (
          <section className="mt-8">
            <h2 className="text-lg font-semibold text-slate-900">By experience level</h2>
            <p className="mt-1 text-sm text-slate-600">Bar: the same range as the role list. Mark: the median.</p>
            <ul className="mt-3 overflow-hidden rounded-lg border border-[#c8c2dc] bg-white">
              {role.experience.map((row) => (
                <RangeRow
                  key={row.id}
                  label={row.label}
                  count={row.count}
                  median={row.median}
                  barLow={row.barLow}
                  barHigh={row.barHigh}
                  axisMax={axisMax}
                />
              ))}
            </ul>
          </section>
        ) : null}

        {role.jobs.length > 0 ? (
          <section className="mt-8">
            <h2 className="text-lg font-semibold text-slate-900">Open listings with pay</h2>
            <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-lg border border-[#c8c2dc] bg-white">
              {role.jobs.map((job) => (
                <li key={job.id}>
                  <Link href={job.href} className="block px-4 py-3 hover:bg-indigo-50/40">
                    <span className="block text-sm font-medium text-slate-900">{job.title}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">{job.company || "Company"}</span>
                    {job.salaryText ? <span className="mt-1 block text-sm text-slate-700">{formatSalaryDisplay(job.salaryText)}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="mt-8 max-w-2xl text-sm leading-6 text-slate-600">
          <h2 className="text-lg font-semibold text-slate-900">About these numbers</h2>
          <h3 className="mt-4 font-semibold text-slate-800">Source</h3>
          <p>Pay ranges employers published on listings on CareersPal. This is posted pay, not what people report earning.</p>
          <h3 className="mt-4 font-semibold text-slate-800">Method</h3>
          <p>
            Each listing counts once, at the midpoint of its published range, in US dollars a year. A role page needs at least three of those
            listings. The middle half is the 25th to 75th percentile of the midpoints, and only when there are at least four. With fewer, the bar
            is the lowest and highest midpoint.
          </p>
          <p className="mt-4">
            <Link href="/salary-insights" className="font-medium text-teal-800 hover:underline">
              All roles
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}
