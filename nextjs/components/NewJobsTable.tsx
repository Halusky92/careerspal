"use client";

import { useMemo, useState } from "react";
import type { Job } from "../types";
import { boardFacets, filterAndSortBoard, type BoardListFilters } from "../lib/boardListQuery";
import { createJobSlug } from "../lib/jobs";
import { emptySearchTabFilters } from "../lib/searchTabs";
import CompactBoardFilters, { type CompactFilterValue } from "./CompactBoardFilters";
import PublicRoleCard, { useSavedJobs } from "./PublicRoleCard";

/** The new-jobs list uses the same filters and role cards as /jobs. */
export default function NewJobsTable({
  jobs,
  onClose,
  placement = "overlay",
}: {
  jobs: Job[] | null;
  onClose: () => void;
  placement?: "overlay" | "page";
}) {
  const overlay = placement === "overlay";
  const [value, setValue] = useState<CompactFilterValue>(emptySearchTabFilters);
  const [sortBy, setSortBy] = useState<BoardListFilters["sort"]>("relevant");
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const saved = useSavedJobs();
  const source = jobs || [];
  const savedIds = source.filter((job) => saved.isSaved(job.id)).map((job) => job.id);

  const filters = useMemo<BoardListFilters>(
    () => ({
      query: value.query,
      location: value.location,
      category: value.category || "All Roles",
      workMode: value.workMode,
      type: "All",
      employment: value.employment || [],
      sort: sortBy,
      salaryMin: value.salaryMin,
      salaryMax: value.salaryMax,
      salaryMode: value.salaryMode || "floor",
      tools: value.tools,
      toolsMatch: value.toolsMatch,
      tz: "any",
      seniority: value.seniority,
      posted: value.posted,
      verified: false,
      saved: showSavedOnly,
      savedIds,
    }),
    [savedIds, showSavedOnly, sortBy, value],
  );

  const facet = useMemo(() => boardFacets(source, filters), [filters, source]);
  const visible = useMemo(() => (jobs == null ? [] : filterAndSortBoard(source, filters)), [filters, jobs, source]);

  const clear = () => {
    setValue(emptySearchTabFilters());
    setSortBy("relevant");
    setShowSavedOnly(false);
  };

  return (
    <section
      id="new-jobs-table"
      role={overlay ? "dialog" : "region"}
      aria-label="New jobs"
      className={
        overlay
          ? "cp-jobs-board cp-dark-board fixed inset-x-0 bottom-0 top-14 z-[90] overflow-y-auto overscroll-contain bg-[#282241] text-[#F4F1FA]"
          : "cp-jobs-board cp-dark-board relative mb-4 bg-[#282241] text-[#F4F1FA]"
      }
    >
      <div className="sticky top-0 z-30 flex justify-end bg-[#282241] px-4 py-2">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 text-xl leading-none text-[#F4F1FA] hover:bg-white/10"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="mx-auto max-w-6xl px-4 pb-8 sm:px-6">
        <div className="mb-3 flex justify-end">
          <div className="flex shrink-0 items-center gap-2">
            <label className="sr-only" htmlFor="new-jobs-sort">
              Sort
            </label>
            <select
              id="new-jobs-sort"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as BoardListFilters["sort"])}
              className="h-9 rounded-md border border-white/20 bg-[#191629] px-2 text-base text-[#F4F1FA] lg:text-sm"
            >
              <option value="relevant">Most relevant</option>
              <option value="newest">Newest</option>
              <option value="salary">Highest salary</option>
            </select>
            <button
              type="button"
              onClick={() => setShowSavedOnly((prev) => !prev)}
              disabled={savedIds.length === 0}
              aria-pressed={showSavedOnly}
              className={`inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium ${showSavedOnly ? "border-teal-700 bg-teal-600 text-white" : "border-white/20 bg-[#191629] text-[#F4F1FA] hover:border-teal-300"} ${savedIds.length === 0 ? "cursor-not-allowed opacity-50" : ""}`}
            >
              {showSavedOnly ? "Saved" : `Saved (${savedIds.length})`}
            </button>
          </div>
        </div>
        <div className="lg:grid lg:grid-cols-[13.75rem_minmax(0,1fr)] lg:items-start lg:gap-4">
          <CompactBoardFilters
            value={value}
            onChange={setValue}
            locations={facet.locations}
            locationDepth={facet.locationDepth}
            locationCounts={facet.locationCounts}
            locationTotal={facet.locationTotal}
            categoryCounts={facet.categories}
            workCounts={facet.work}
            seniorityCounts={facet.seniority}
            toolCounts={facet.toolCounts}
            onClear={clear}
          />
          <div className="min-w-0 max-w-xl">
            {jobs == null ? (
              <p className="text-sm text-[#F4F1FA]">Loading the roles from your alerts.</p>
            ) : visible.length === 0 ? (
              <p className="text-sm text-[#F4F1FA]">
                {source.length === 0 ? "No new roles for the alerts you have on." : "No roles match your current filters."}
              </p>
            ) : (
              <div className="cp-job-stack min-w-0">
                {visible.map((job) => (
                  <div key={job.id} className="cp-job-slot">
                    <PublicRoleCard job={job} href={`/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
