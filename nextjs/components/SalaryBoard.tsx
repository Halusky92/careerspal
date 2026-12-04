"use client";

import { useState } from "react";
import Link from "next/link";
import type { SalaryCategoryBlock, SalaryIndex, SalaryRoleSummary } from "../lib/salaryBoardSummary";

function money(amount: number) {
  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(amount))}`;
}

function moneyShort(amount: number) {
  const rounded = Math.round(amount / 1000) * 1000;
  if (rounded >= 1000) return `$${Math.round(rounded / 1000)}k`;
  return money(rounded);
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

function RangeBar({ role, axisMax }: { role: SalaryRoleSummary; axisMax: number }) {
  const span = axisMax || 1;
  const left = Math.min(100, Math.max(0, (role.barLow / span) * 100));
  const right = Math.min(100, Math.max(left, (role.barHigh / span) * 100));
  const mark = Math.min(100, Math.max(0, (role.median / span) * 100));
  const range =
    role.barKind === "middle"
      ? `Middle half ${money(role.barLow)} to ${money(role.barHigh)}`
      : `Observed midpoints ${money(role.barLow)} to ${money(role.barHigh)}`;
  return (
    <div className="relative h-8" title={range} aria-label={`${role.label}. ${range}. Median ${money(role.median)}.`}>
      <span className="absolute left-0 right-0 top-1/2 h-px -translate-y-1/2 bg-slate-200" />
      <span
        className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-indigo-500"
        style={{ left: `${left}%`, width: `${Math.max(right - left, 0.6)}%` }}
      />
      <span className="absolute top-1/2 h-3.5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-slate-900" style={{ left: `${mark}%` }} />
    </div>
  );
}

function axisTicks(axisMax: number) {
  const step = axisMax <= 150000 ? 50000 : axisMax / 4;
  const ticks: number[] = [];
  for (let value = 0; value <= axisMax + 1; value += step) ticks.push(Math.round(value));
  if (ticks[ticks.length - 1] !== axisMax) ticks.push(axisMax);
  return ticks;
}

function CategoryCard({ block }: { block: SalaryCategoryBlock }) {
  const ticks = axisTicks(block.axisMax);
  return (
    <section className="overflow-hidden rounded-lg border border-[#c8c2dc] bg-white shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 sm:px-5">
        <Link href={`/jobs?category=${block.slug}`} className="text-base font-semibold text-indigo-700 hover:text-indigo-900">
          {block.label} →
        </Link>
        <p className="text-xs text-slate-500">
          All {block.label} listings: median {money(block.median)} · {block.count} {block.count === 1 ? "posting" : "postings"}
        </p>
      </div>
      <ul>
        {block.roles.map((role) => (
          <li key={role.slug} className="grid grid-cols-1 items-center gap-1 border-t border-slate-100 px-4 py-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_6.5rem] sm:gap-4 sm:px-5">
            <Link href={`/salary-insights/${role.slug}`} className="min-w-0">
              <span className="block truncate text-sm font-medium text-indigo-700 hover:text-indigo-900">{role.label}</span>
              <span className="block text-xs text-slate-500">
                {role.count} {role.count === 1 ? "posting" : "postings"}
              </span>
            </Link>
            <RangeBar role={role} axisMax={block.axisMax} />
            <span className="text-sm font-semibold tabular-nums text-slate-900 sm:text-right">{money(role.median)}</span>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_6.5rem] gap-4 px-5 pb-3 max-sm:hidden">
        <span />
        <div className="relative h-4 text-[10px] text-slate-400">
          {ticks.map((tick) => (
            <span key={tick} className="absolute -translate-x-1/2" style={{ left: `${(tick / block.axisMax) * 100}%` }}>
              {moneyShort(tick)}
            </span>
          ))}
        </div>
        <span />
      </div>
    </section>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="bg-white px-4 py-4 text-center">
      <p className="text-2xl font-semibold tabular-nums text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{label}</p>
    </div>
  );
}

export default function SalaryBoard({ index }: { index: SalaryIndex }) {
  const [hub, setHub] = useState("all");
  const updated = updatedLabel(index.newestAt);
  const roleCount = index.categories.reduce((sum, block) => sum + block.roles.length, 0);
  const shown = hub === "all" ? index.categories : index.categories.filter((block) => block.slug === hub);
  const chipClass = (on: boolean) =>
    `h-8 rounded-full border px-3 text-xs font-medium ${on ? "border-indigo-600 bg-indigo-600 text-white" : "border-[#c8c2dc] bg-white text-slate-700 hover:border-indigo-300"}`;

  return (
    <div className="bg-[#E4E1EE]">
      <section className="bg-[#2A2344] px-4 pb-24 pt-12 text-center text-white sm:pt-16">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-indigo-200">Salary data</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Pay on the board by role</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-indigo-100/80">
          {index.postings > 0
            ? `Listing midpoints from ${index.postings.toLocaleString("en-US")} ${index.postings === 1 ? "posting" : "postings"} with a published USD pay range${index.companies > 0 ? ` at ${index.companies.toLocaleString("en-US")} ${index.companies === 1 ? "company" : "companies"}` : ""}. Not a market-wide salary survey.`
            : "Listing midpoints from published USD pay ranges on the live board. Not a market-wide salary survey."}
        </p>
        {updated ? <p className="mt-3 text-xs text-emerald-200">Updated {updated}</p> : null}
      </section>

      <div className="mx-auto -mt-14 max-w-5xl px-4 pb-16">
        {index.postings > 0 ? (
          <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-[#c8c2dc] bg-[#c8c2dc] shadow-sm sm:grid-cols-4">
            <Stat value={String(roleCount)} label="roles with a salary page" />
            <Stat value={index.postings.toLocaleString("en-US")} label="job postings with a pay range" />
            <Stat value={index.companies.toLocaleString("en-US")} label="companies" />
            <Stat value={money(index.median)} label="median across these listings" />
          </div>
        ) : null}

        {roleCount === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-[#c8c2dc] bg-white px-4 py-8 text-center">
            <p className="text-sm text-slate-700">No role has three listings with a USD range yet.</p>
            <Link href="/jobs" className="mt-3 inline-flex text-sm font-medium text-indigo-700 hover:underline">
              Browse jobs
            </Link>
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className={chipClass(hub === "all")} onClick={() => setHub("all")}>
                All {roleCount}
              </button>
              {index.categories.map((block) => (
                <button key={block.slug} type="button" className={chipClass(hub === block.slug)} onClick={() => setHub(block.slug)}>
                  {block.label} {block.roles.length}
                </button>
              ))}
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-2">
                <span className="inline-block h-1.5 w-8 rounded-full bg-indigo-500" />
                Middle half when a role has at least 4 listings. Otherwise the bar is the observed midpoints.
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="inline-block h-3.5 w-0.5 bg-slate-900" />
                Median, US dollars a year
              </span>
            </p>
            <div className="mt-4 space-y-4">
              {shown.map((block) => (
                <CategoryCard key={block.slug} block={block} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
