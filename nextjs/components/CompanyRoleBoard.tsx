"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import FilterMenu from "./FilterMenu";
import JobDetailPanel from "./JobDetailPanel";
import PublicRoleCard, { useSavedJobs } from "./PublicRoleCard";
import { parseSalaryRange } from "../lib/boardListQuery";
import { jobMatchesLocationQuery, locationFacet } from "../lib/locationFilter";
import { displayJobTitle } from "../lib/displayTitle";
import { publicCategoryLabel } from "../lib/categories";
import { relevanceLead } from "../lib/listingWindow";
import { spreadCompanies } from "../lib/companySpread";
import { shownWorkMode } from "../lib/workMode";
import { createJobSlug } from "../lib/jobs";
import type { Job } from "../types";
import SignupPromptSeed from "./SignupPromptSeed";
import { signupPromptFromCompany } from "../lib/signupPrompt";

type RoleSort = "relevant" | "newest" | "salary";

/** Same order as the jobs board: most relevant, newest, then highest salary. */
function sortCompanyRoles(jobs: Job[], sortBy: RoleSort, query: string): Job[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const ranked = jobs.slice();
  ranked.sort((a, b) => {
    if (sortBy === "salary") return parseSalaryRange(b.salary || "").max - parseSalaryRange(a.salary || "").max;
    if (sortBy === "relevant") {
      const lead = relevanceLead(a, b);
      if (lead != null) return lead;
      const score = (job: Job) => {
        const base = job.matchScore ?? 0;
        if (tokens.length === 0) return base;
        const hay = `${displayJobTitle(job.title)} ${job.company} ${(job.tags || []).join(" ")} ${(job.tools || []).join(" ")}`.toLowerCase();
        return base + tokens.reduce((acc, token) => (hay.includes(token) ? acc + 10 : acc), 0);
      };
      const scored = score(b) - score(a);
      if (scored !== 0) return scored;
    }
    return (b.timestamp ?? 0) - (a.timestamp ?? 0);
  });
  return sortBy === "relevant" ? spreadCompanies(ranked) : ranked;
}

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
  sidebar,
}: {
  jobs: Job[];
  companyName: string;
  initialQuery?: string;
  initialPlace?: string;
  initialCategory?: string;
  initialWork?: string;
  profile?: ReactNode;
  extra?: ReactNode;
  sidebar?: ReactNode;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [place, setPlace] = useState(initialPlace);
  const [category, setCategory] = useState(initialCategory);
  const [work, setWork] = useState(initialWork);
  const [sortBy, setSortBy] = useState<RoleSort>("relevant");
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const saved = useSavedJobs();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextQuery = (params.get("q") || "").trim();
    const rawPlace = (params.get("place") || "").trim();
    const nextPlace = rawPlace === "Worldwide" || rawPlace === "Other locations" ? "" : rawPlace;
    const nextCategory = (params.get("category") || "").trim();
    const rawWork = (params.get("work") || "").trim();
    const nextWork = rawWork === "Hybrid" || rawWork === "Remote" ? rawWork : "";
    if (nextQuery) setQuery(nextQuery);
    if (nextPlace) setPlace(nextPlace);
    if (nextCategory) setCategory(nextCategory);
    if (nextWork) setWork(nextWork);
  }, []);
  const needle = query.trim().toLowerCase();

  const matches = (job: Job, skip: "place" | "category" | "work" | null) => {
    if (needle && !displayJobTitle(job.title).toLowerCase().includes(needle)) return false;
    if (skip !== "place" && place && !jobMatchesLocationQuery(job, place)) return false;
    if (skip !== "category" && category && (publicCategoryLabel(job) || "") !== category) return false;
    if (skip !== "work" && work && roleWork(job) !== work) return false;
    return true;
  };

  const savedCount = jobs.filter((job) => saved.isSaved(job.id)).length;
  const visible = sortCompanyRoles(
    jobs.filter((job) => matches(job, null) && (!showSavedOnly || saved.isSaved(job.id))),
    sortBy,
    query,
  );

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

  const filtersOn = Boolean(needle || place || category || work || showSavedOnly);
  const note = jobs.length === 0
    ? "No roles live on the board right now."
    : `${visible.length} of ${jobs.length} live ${jobs.length === 1 ? "role matches" : "roles match"}.`;

  const reset = () => {
    setQuery("");
    setPlace("");
    setCategory("");
    setWork("");
    setSortBy("relevant");
    setShowSavedOnly(false);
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
  const aside = sidebar ?? extra;

  return (
    <>
    <SignupPromptSeed
      entry={signupPromptFromCompany({
        jobs,
        category,
        location: place,
        workMode: work,
      })}
    />
    <div className="cp-jobs-board mt-3 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(16rem,3fr)]">
      <div className="min-w-0 space-y-3">
        <div className="overflow-hidden rounded-xl border border-[#D5CDE3] bg-[#F1EEF7] text-[#231F33]">
          {profile}
          <div className={`cp-filter-panel bg-[#F1EEF7] px-3 py-2.5 text-[#231F33] ${profile ? "border-t border-[#D5CDE3]" : ""}`}>
            <div className="mb-2 flex items-center justify-between">
              <div className="text-sm font-semibold text-[#231F33]">Filters</div>
              {filtersOn ? (
                <button type="button" onClick={reset} className="text-xs font-medium text-[#5F5A6B] hover:text-[#0F766E]">
                  Reset
                </button>
              ) : (
                <span className="text-xs text-[#5F5A6B]">Reset</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
              <input
                value={query}
                placeholder="Title"
                aria-label="Search roles"
                autoComplete="off"
                onChange={(event) => setQuery(event.target.value)}
                className="h-9 w-full rounded-lg border border-[#D5CDE3] bg-[#F8F7FC] px-3 text-base text-[#231F33] outline-none placeholder:text-[#5F5A6B] focus:border-[#0D9488] lg:text-sm"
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
        </div>
        <section id="roles">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-white">{companyName} roles</h2>
            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="board-sort">Sort</label>
              <select
                id="board-sort"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as RoleSort)}
                className="h-9 rounded-md border border-white/20 bg-[#191629] px-2 text-base text-white lg:text-sm"
              >
                <option value="relevant">Most relevant</option>
                <option value="newest">Newest</option>
                <option value="salary">Highest salary</option>
              </select>
              <button
                type="button"
                onClick={() => setShowSavedOnly((prev) => !prev)}
                disabled={savedCount === 0}
                aria-pressed={showSavedOnly}
                className={`inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium ${showSavedOnly ? "border-teal-700 bg-teal-600 text-white" : "border-white/20 bg-[#191629] text-white hover:border-teal-300"} ${savedCount === 0 ? "cursor-not-allowed opacity-50" : ""}`}
              >
                {showSavedOnly ? "Saved" : `Saved (${savedCount})`}
              </button>
            </div>
          </div>
          {filtersOn ? <p className="mt-1 text-xs text-white/70">{note}</p> : null}
          {visible.length > 0 ? (
            <div className="cp-dark-board cp-job-stack mt-1.5">
              {visible.map((job) => (
                <div key={job.id} className="cp-job-slot">
                  <PublicRoleCard
                    job={job}
                    href={`/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`}
                    selected={job.id === selectedJobId}
                    onOpen={() => openJob(job.id)}
                    hideCompany
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-[#D5CDE3] bg-[#E9E5F0] p-4 text-center">
              <p className="text-sm text-[#5F5A6B]">
                {showSavedOnly
                  ? "No saved roles yet."
                  : filtersOn
                    ? "No roles match these filters."
                    : "No roles live on the board right now."}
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
      </div>
      {aside ? <aside className="min-w-0 space-y-3 lg:sticky lg:top-20">{aside}</aside> : null}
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
    </>
  );
}
