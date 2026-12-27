import Link from "next/link";
import SalaryFigure from "./SalaryFigure";
import PublicRoleCard from "./PublicRoleCard";
import type { Job } from "../types";
import type { SalaryOpenJob, SalaryRolePage } from "../lib/salaryBoardSummary";
import SignupPromptSeed from "./SignupPromptSeed";
import { signupPromptEntry } from "../lib/signupPrompt";

function listedJob(row: SalaryOpenJob): Job {
  return {
    id: row.id,
    title: row.title,
    company: row.company,
    logo: "",
    location: "",
    type: "Unknown",
    salary: row.salaryText,
    postedAt: "",
    category: "",
    description: "",
    tags: [],
    remotePolicy: "",
    applyUrl: "",
  };
}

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
    <li className="grid grid-cols-1 items-center gap-1 border-t border-[#D5CDE3] bg-[#F1EEF7] px-4 py-3 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_6.5rem] sm:gap-4 sm:px-5">
      <div className="min-w-0">
        <p className="text-sm font-medium text-[#231F33]">{label}</p>
        <p className="text-xs text-[#5F5A6B]">
          {count} {count === 1 ? "posting" : "postings"}
          {detail ? ` · ${detail}` : ""}
        </p>
      </div>
      <div className="relative h-8">
        <span className="absolute left-0 right-0 top-1/2 h-px -translate-y-1/2 bg-[#D5CDE3]" />
        <span
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[#0D9488]"
          style={{ left: `${left}%`, width: `${Math.max(right - left, 0.6)}%` }}
        />
        <span className="absolute top-1/2 h-3.5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-[#231F33]" style={{ left: `${mark}%` }} />
      </div>
      <span className="text-sm font-semibold tabular-nums text-[#231F33] sm:text-right">{money(median)}</span>
    </li>
  );
}

export default function SalaryRoleView({
  role,
  jobsHref = null,
  jobsLabel = null,
  indexHref = "/salary-insights",
  indexLabel = "All roles",
  relatedHref = null,
  relatedLabel = null,
  heading,
  scope,
}: {
  role: SalaryRolePage;
  jobsHref?: string | null;
  jobsLabel?: string | null;
  indexHref?: string;
  indexLabel?: string;
  relatedHref?: string | null;
  relatedLabel?: string | null;
  heading?: string;
  scope?: string;
}) {
  const updated = updatedLabel(role.newestAt);
  const half =
    role.barKind === "middle"
      ? `Half of these listings fall between ${money(role.barLow)} and ${money(role.barHigh)} a year.`
      : `The observed midpoints run from ${money(role.barLow)} to ${money(role.barHigh)} a year.`;
  const peak = Math.max(role.barHigh, ...role.experience.map((row) => row.barHigh), ...role.bins.map((bin) => bin.end), 1);
  const axisMax = Math.max(25000, Math.ceil(peak / 25000) * 25000);
  const binMax = Math.max(1, ...role.bins.map((bin) => bin.count));

  return (
    <div className="bg-[#282241] text-white">
      <SignupPromptSeed
        entry={signupPromptEntry({
          source: "salary",
          category: role.categorySlug,
          salaryMin: role.median,
          location: (scope || "").includes("United States") || (indexHref || "").includes("united-states") ? "United States" : "",
        })}
      />
      <section className="bg-[#282241] px-4 pb-28 pt-12 text-center text-white sm:pt-16">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-100">{role.categoryLabel}</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{heading || `${role.label} pay`}</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-white/80">
          The median listing midpoint for {role.label}
          {scope ? ` ${scope}` : ""} on CareersPal is {money(role.median)} a year. {half} Based on {role.count}{" "}
          {role.count === 1 ? "listing" : "listings"}
          {role.companies > 0 ? ` from ${role.companies} ${role.companies === 1 ? "company" : "companies"}` : ""}. Not a market-wide salary survey.
        </p>
        {updated ? <p className="mt-3 text-xs text-emerald-200">Updated {updated}</p> : null}
      </section>

      <div className="mx-auto -mt-16 max-w-3xl px-4 pb-16">
        <div className="rounded-lg border border-[#D5CDE3] bg-[#E9E5F0] px-5 py-6 text-center text-[#231F33]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5F5A6B]">Median listing midpoint</p>
          <div className="mt-3">
            <SalaryFigure yearly={role.median} />
          </div>
          <div className={`mt-5 grid gap-3 text-sm text-[#231F33] ${role.lowTail != null ? "sm:grid-cols-3" : ""}`}>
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

        <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#D5CDE3] bg-[#D5CDE3]">
          <div className="bg-[#E9E5F0] px-4 py-4 text-center">
            <p className="text-2xl font-semibold tabular-nums text-[#231F33]">{role.count.toLocaleString("en-US")}</p>
            <p className="mt-1 text-xs text-[#5F5A6B]">job postings</p>
          </div>
          <div className="bg-[#E9E5F0] px-4 py-4 text-center">
            <p className="text-2xl font-semibold tabular-nums text-[#231F33]">{role.companies.toLocaleString("en-US")}</p>
            <p className="mt-1 text-xs text-[#5F5A6B]">companies</p>
          </div>
        </div>

        {role.bins.length > 0 ? (
          <section className="mt-8">
            <h2 className="text-lg font-semibold text-white">How pay is spread</h2>
            <p className="mt-1 text-sm text-white/75">Share of these listings in each step of yearly midpoint.</p>
            <div className="mt-4 rounded-lg border border-[#D5CDE3] bg-[#F1EEF7] px-4 py-4">
              <div className="flex h-36 items-end gap-1">
                {role.bins.map((bin) => {
                  const shaded = role.barKind === "middle" && bin.end > role.barLow && bin.start < role.barHigh;
                  return (
                    <div key={bin.start} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                      <div
                        className={`rounded-sm bg-[#0D9488] ${shaded ? "" : "opacity-40"}`}
                        style={{ height: bin.count === 0 ? "0%" : `${Math.max(6, (bin.count / binMax) * 100)}%` }}
                        title={`${moneyShort(bin.start)} to ${moneyShort(bin.end)}: ${bin.count}`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-between text-[10px] text-[#5F5A6B]">
                <span>{moneyShort(role.bins[0].start)}</span>
                <span>{moneyShort(role.bins[role.bins.length - 1].end)}</span>
              </div>
              <ul className="mt-3 space-y-1 text-xs text-[#5F5A6B]">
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
            <h2 className="text-lg font-semibold text-white">By experience level</h2>
            <p className="mt-1 text-sm text-white/75">Bar: the same range as the role list. Mark: the median.</p>
            <ul className="mt-3 overflow-hidden rounded-lg border border-[#D5CDE3] bg-[#F1EEF7]">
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
            <h2 className="text-lg font-semibold text-white">Open listings with pay</h2>
            <div className="cp-dark-board cp-job-stack mt-3">
              {role.jobs.map((job) => (
                <PublicRoleCard key={job.id} job={listedJob(job)} href={job.href} />
              ))}
            </div>
          </section>
        ) : null}

        <section className="mt-8 max-w-2xl text-sm leading-6 text-white/80">
          <h2 className="text-lg font-semibold text-white">About these numbers</h2>
          <h3 className="mt-4 font-semibold text-white">Source</h3>
          <p>Pay ranges employers published on listings on CareersPal. This is posted pay, not what people report earning.</p>
          <h3 className="mt-4 font-semibold text-white">Method</h3>
          <p>
            Each listing counts once, at the midpoint of its published range, in US dollars a year. A role page needs at least three of those
            listings. The middle half is the 25th to 75th percentile of the midpoints, and only when there are at least four. With fewer, the bar
            is the lowest and highest midpoint.
          </p>
          <p className="mt-4">
            <Link href={indexHref} className="font-medium text-[#5eead4] hover:text-white">
              {indexLabel}
            </Link>
            {jobsHref && jobsLabel ? (
              <>
                {" · "}
                <Link href={jobsHref} className="font-medium text-[#5eead4] hover:text-white">
                  {jobsLabel}
                </Link>
              </>
            ) : null}
            {relatedHref && relatedLabel ? (
              <>
                {" · "}
                <Link href={relatedHref} className="font-medium text-[#5eead4] hover:text-white">
                  {relatedLabel}
                </Link>
              </>
            ) : null}
          </p>
        </section>
      </div>
    </div>
  );
}
