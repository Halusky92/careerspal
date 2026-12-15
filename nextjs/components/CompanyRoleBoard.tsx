"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import FilterMenu from "./FilterMenu";
import PublicRoleCard from "./PublicRoleCard";
import { jobMatchesLocationQuery, locationFacet } from "../lib/locationFilter";
import { displayJobTitle } from "../lib/displayTitle";
import { publicCategoryLabel } from "../lib/categories";
import { shownWorkMode } from "../lib/workMode";
import type { Job } from "../types";

const WORKS = ["Remote", "Hybrid"] as const;
const panelClass = "border border-[#e4dff2] bg-white text-slate-900";

function roleWork(job: Job) {
  const mode = shownWorkMode(job);
  return mode === "Remote" || mode === "Hybrid" ? mode : "";
}

export default function CompanyRoleBoard({
  jobs,
  companyName,
  initialQuery = "",
  initialPlace = "",
  initialCategory = "",
  initialWork = "",
  profile,
  extra,
}: {
  jobs: Job[];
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

  const matches = (job: Job, skip: "place" | "category" | "work" | null) => {
    if (needle && !displayJobTitle(job.title).toLowerCase().includes(needle)) return false;
    if (skip !== "place" && place && !jobMatchesLocationQuery(job, place)) return false;
    if (skip !== "category" && category && (publicCategoryLabel(job) || "") !== category) return false;
    if (skip !== "work" && work && roleWork(job) !== work) return false;
    return true;
  };

  const visible = jobs.filter((job) => matches(job, null));

  const categories = Array.from(new Set(jobs.map((job) => publicCategoryLabel(job) || "").filter(Boolean)))
    .map((label) => ({
      label,
      count: jobs.filter((job) => matches(job, "category") && (publicCategoryLabel(job) || "") === label).length,
    }))
    .filter((row) => row.count > 0 || row.label === category);

  const workOptions = WORKS.map((label) => ({
    label,
    count: jobs.filter((job) => matches(job, "work") && roleWork(job) === label).length,
  })).filter((row) => row.count > 0 || row.label === work);

  const placePool = jobs.filter((job) => matches(job, "place"));
  const placeFacet = locationFacet(placePool.map((job) => ({ location: job.location || "", remotePolicy: job.remotePolicy || "" })));
  const placeOptions = placeFacet.options
    .map((option) => ({ label: option.label, count: placeFacet.counts[option.label] || 0, depth: option.depth }))
    .filter((row) => row.count > 0 || row.label === place);

  const filtersOn = Boolean(needle || place || category || work);
  const note = jobs.length === 0
    ? "No roles live on the board right now."
    : filtersOn
      ? `${visible.length} of ${jobs.length} live ${jobs.length === 1 ? "role matches" : "roles match"}.`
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
        <div className={`overflow-hidden rounded-xl border lg:sticky lg:top-20 ${panelClass}`}>
          {profile}
          <div className={`cp-filter-panel space-y-2 bg-[#F8F4E7] px-4 py-3 text-[#29243B] ${profile ? "border-t border-[#D8CEB2]" : ""}`}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-[#29243B]">Filters</div>
              {filtersOn ? (
                <button type="button" onClick={reset} className="text-xs font-medium text-[#706653] hover:text-[#0D9488]">
                  Reset
                </button>
              ) : (
                <span className="text-xs text-[#706653]">Reset</span>
              )}
            </div>
            <input
              value={query}
              placeholder="Title"
              aria-label="Search roles"
              autoComplete="off"
              onChange={(event) => setQuery(event.target.value)}
              className="h-9 w-full rounded-lg border border-[#D8CEB2] bg-[#FFFCF5] px-3 text-sm text-[#29243B] outline-none placeholder:text-[#706653] focus:border-[#0D9488]"
            />
            <FilterMenu
              label="Job categories"
              value={category}
              options={[{ label: "All categories", count: jobs.filter((job) => matches(job, "category")).length }, ...categories]}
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
        <section id="roles">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-white/60">Roles</div>
          <h2 className="mt-1 text-base font-semibold text-white">{companyName} roles on the board</h2>
          <p className="mt-1 text-sm text-white/80">{note}</p>
          {visible.length > 0 ? (
            <div className="cp-dark-board cp-job-stack mt-3">
              {visible.map((job) => (
                <PublicRoleCard key={job.id} job={job} />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-lg border border-dashed border-white/25 bg-[#302943] p-4 text-center">
              <p className="text-sm text-white/80">
                {filtersOn ? "No roles match these filters." : "Browse the job board for other live roles."}
              </p>
              <Link
                href="/jobs"
                className="mt-3 inline-flex h-9 items-center justify-center rounded-lg bg-teal-600 px-4 text-sm font-medium text-white hover:bg-teal-500"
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
