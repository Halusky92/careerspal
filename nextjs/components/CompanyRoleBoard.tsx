"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import FilterMenu from "./FilterMenu";
import JobDetailPanel from "./JobDetailPanel";
import PublicRoleCard, { useSavedJobs } from "./PublicRoleCard";
import { jobMatchesLocationQuery, locationFacet } from "../lib/locationFilter";
import { displayJobTitle } from "../lib/displayTitle";
import { publicCategoryLabel } from "../lib/categories";
import { shownWorkMode } from "../lib/workMode";
import type { Job } from "../types";

const WORKS = ["Remote", "Hybrid"] as const;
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
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const saved = useSavedJobs();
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

  const closeJobInfo = () => {
    setDetailOpen(false);
    setSelectedJobId(null);
  };

  const openJob = (jobId: string) => {
    if (!jobId) return;
    if (selectedJobId === jobId && detailOpen) {
      closeJobInfo();
      return;
    }
    setSelectedJobId(jobId);
    setDetailOpen(true);
  };

  useEffect(() => {
    if (!detailOpen) return;
    const onBoardClick = (event: MouseEvent) => {
      if (window.matchMedia("(max-width: 1023px)").matches) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[role='dialog']")) return;
      if (target.closest(".cp-job-card")) return;
      if (!target.closest(".cp-jobs-board")) return;
      setDetailOpen(false);
    };
    document.addEventListener("click", onBoardClick);
    return () => document.removeEventListener("click", onBoardClick);
  }, [detailOpen]);

  useEffect(() => {
    if (!selectedJobId) return;
    if (visible.some((job) => job.id === selectedJobId)) return;
    setSelectedJobId(null);
    setDetailOpen(false);
  }, [visible, selectedJobId]);

  const selectedJob = jobs.find((job) => job.id === selectedJobId) || null;

  return (
    <div className="cp-jobs-board mt-2 grid grid-cols-1 items-start gap-3 lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="lg:w-[250px]">
        <div className="overflow-hidden rounded-xl border border-[#D5CDE3] bg-[#F1EEF7] text-[#231F33] lg:sticky lg:top-20">
          {profile}
          <div className={`cp-filter-panel space-y-2 bg-[#F1EEF7] px-3 py-3 text-[#231F33] ${profile ? "border-t border-[#D5CDE3]" : ""}`}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-[#231F33]">Filters</div>
              {filtersOn ? (
                <button type="button" onClick={reset} className="text-xs font-medium text-[#5F5A6B] hover:text-[#0F766E]">
                  Reset
                </button>
              ) : (
                <span className="text-xs text-[#5F5A6B]">Reset</span>
              )}
            </div>
            <input
              value={query}
              placeholder="Title"
              aria-label="Search roles"
              autoComplete="off"
              onChange={(event) => setQuery(event.target.value)}
              className="h-9 w-full rounded-lg border border-[#D5CDE3] bg-[#F8F7FC] px-3 text-sm text-[#231F33] outline-none placeholder:text-[#5F5A6B] focus:border-[#0D9488]"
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
      <div className="min-w-0 space-y-3">
        <section id="roles">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2 className="text-sm font-semibold leading-5 text-white">{companyName} roles on the board</h2>
            <p className="text-xs leading-4 text-white/75">{note}</p>
          </div>
          {visible.length > 0 ? (
            <div className="cp-dark-board cp-job-stack mt-2 max-w-xl">
              {visible.map((job) => (
                <div key={job.id} className="cp-job-slot">
                  <PublicRoleCard
                    job={job}
                    selected={job.id === selectedJobId}
                    onOpen={() => openJob(job.id)}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-[#D5CDE3] bg-[#E9E5F0] p-4 text-center">
              <p className="text-sm text-[#5F5A6B]">
                {filtersOn ? "No roles match these filters." : "Browse the job board for other live roles."}
              </p>
              <Link
                href="/jobs"
                className="mt-3 inline-flex h-9 items-center justify-center rounded-lg bg-[#0F766E] px-4 text-sm font-medium text-white hover:bg-[#0D9488]"
              >
                Browse jobs
              </Link>
            </div>
          )}
        </section>
        {extra}
      </div>
      {detailOpen && selectedJob ? (
        <JobDetailPanel
          job={selectedJob}
          allJobs={jobs}
          onClose={closeJobInfo}
          onSelectJobId={openJob}
          onToggleSave={saved.toggle}
          isSaved={saved.isSaved}
          roleCatalog={jobs}
        />
      ) : null}
    </div>
  );
}
