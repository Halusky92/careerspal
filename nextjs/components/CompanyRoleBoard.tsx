"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import FilterMenu from "./FilterMenu";
import WorkModeMark from "./WorkModeMark";
import { jobMatchesLocationQuery, locationFacet } from "../lib/locationFilter";
import { displayJobTitle } from "../lib/displayTitle";
import { longerPublicCardClass } from "../lib/longerPublicCard";

export type CompanyRoleItem = {
  id: string;
  title: string;
  location: string;
  postedAt: string;
  salary: string;
  href: string;
  rawLocation: string;
  remotePolicy: string;
  work: string;
  category: string;
};

const WORKS = ["Remote", "Hybrid"] as const;

export default function CompanyRoleBoard({
  roles,
  companyName,
  initialQuery = "",
  initialPlace = "",
  initialCategory = "",
  initialWork = "",
  profile,
  extra,
}: {
  roles: CompanyRoleItem[];
  companyName: string;
  initialQuery?: string;
  initialPlace?: string;
  initialCategory?: string;
  initialWork?: string;
  profile?: ReactNode;
  extra: ReactNode;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [place, setPlace] = useState(initialPlace);
  const [category, setCategory] = useState(initialCategory);
  const [work, setWork] = useState(initialWork);
  const needle = query.trim().toLowerCase();

  const matches = (role: CompanyRoleItem, skip: "place" | "category" | "work" | null) => {
    if (needle && !role.title.toLowerCase().includes(needle)) return false;
    if (skip !== "place" && place && !jobMatchesLocationQuery({ location: role.rawLocation, remotePolicy: role.remotePolicy }, place)) return false;
    if (skip !== "category" && category && role.category !== category) return false;
    if (skip !== "work" && work && role.work !== work) return false;
    return true;
  };

  const visible = useMemo(
    () => roles.filter((role) => matches(role, null)),
    [roles, needle, place, category, work],
  );

  const categories = useMemo(() => {
    const labels = Array.from(new Set(roles.map((role) => role.category).filter(Boolean)));
    return labels
      .map((label) => ({
        label,
        count: roles.filter((role) => matches(role, "category") && role.category === label).length,
      }))
      .filter((row) => row.count > 0 || row.label === category);
  }, [roles, needle, place, work, category]);

  const workOptions = WORKS.map((label) => ({
    label,
    count: roles.filter((role) => matches(role, "work") && role.work === label).length,
  })).filter((row) => row.count > 0 || row.label === work);

  const placeOptions = useMemo(() => {
    const pool = roles.filter((role) => matches(role, "place"));
    const facet = locationFacet(pool.map((role) => ({ location: role.rawLocation, remotePolicy: role.remotePolicy })));
    return facet.options
      .map((option) => ({ label: option.label, count: facet.counts[option.label] || 0, depth: option.depth }))
      .filter((row) => row.count > 0 || row.label === place);
  }, [roles, needle, category, work, place]);

  const filtersOn = Boolean(needle || place || category || work);
  const note = roles.length === 0
    ? "No roles live on the board right now."
    : filtersOn
      ? `${visible.length} of ${roles.length} live ${roles.length === 1 ? "role matches" : "roles match"}.`
      : "Live roles from this company.";

  const reset = () => {
    setQuery("");
    setPlace("");
    setCategory("");
    setWork("");
  };

  return (
    <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-12">
      <aside className="lg:col-span-4">
        <div className={`overflow-hidden rounded-xl border lg:sticky lg:top-20 ${longerPublicCardClass}`}>
          {profile}
          <div className={`space-y-2 px-4 py-3 ${profile ? "border-t border-slate-100" : ""}`}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-slate-900">Filters</div>
              {filtersOn ? (
                <button type="button" onClick={reset} className="text-xs font-medium text-slate-500 hover:text-slate-900">
                  Reset
                </button>
              ) : (
                <span className="text-xs text-slate-400">Reset</span>
              )}
            </div>
            <input
              value={query}
              placeholder="Title"
              aria-label="Search roles"
              autoComplete="off"
              onChange={(event) => setQuery(event.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none"
            />
            <FilterMenu
              label="Job categories"
              value={category}
              options={[{ label: "All categories", count: roles.filter((role) => matches(role, "category")).length }, ...categories]}
              onPick={(label) => setCategory(label === "All categories" ? "" : label)}
            />
            <FilterMenu
              label="Work type"
              value={work}
              options={workOptions}
              onPick={(label) => setWork((current) => (current === label ? "" : label))}
            />
            <FilterMenu
              label="Location"
              value={place}
              options={placeOptions}
              onPick={(label) => setPlace((current) => (current === label ? "" : label))}
            />
          </div>
        </div>
      </aside>
      <div className="space-y-3 lg:col-span-8">
        <section id="roles" className={`rounded-xl border p-4 sm:p-5 ${longerPublicCardClass}`}>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Roles</div>
          <h2 className="mt-1 text-base font-semibold text-slate-900">{companyName} roles on the board</h2>
          <p className="mt-1 text-sm text-slate-600">{note}</p>
          {visible.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {visible.map((job) => (
                <li key={job.id} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 hover:border-teal-300">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={job.href} className="block truncate text-sm font-semibold text-slate-900 hover:text-teal-800">
                        {displayJobTitle(job.title)}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-slate-500">
                        {job.work ? <WorkModeMark mode={job.work} /> : null}
                        {job.location ? <span className="truncate">{job.location}</span> : null}
                        {job.postedAt ? <span className="truncate">· {job.postedAt}</span> : null}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="whitespace-nowrap text-sm font-semibold tabular-nums text-emerald-700">{job.salary}</div>
                      <Link href={job.href} className="mt-1 inline-flex text-xs font-medium text-teal-700 hover:underline">
                        View role
                      </Link>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center">
              <p className="text-sm text-slate-600">
                {filtersOn ? "No roles match these filters." : "Browse the job board for other live roles."}
              </p>
              <Link
                href="/jobs"
                className="mt-3 inline-flex h-9 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-black"
              >
                Browse jobs
              </Link>
            </div>
          )}
        </section>
        {extra}
      </div>
    </div>
  );
}
