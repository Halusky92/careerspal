import type { Job } from "../types";
import {
  filterAndSortBoard,
  jobMatchesBoardListFilters,
  salaryMeetsMinimum,
  type BoardListFilters,
} from "./boardListQuery";
import { experienceLevelOf } from "./experienceLevel";
import { inferWorkMode } from "./workMode";

export type MatchTrace = {
  filters: BoardListFilters;
  before: number;
  after: number;
  ids: string[];
  rejected: Record<string, number>;
};

/** Dev-only summary. Callers must not run this in production. */
export function traceMatch(jobs: Job[], filters: BoardListFilters, now = Date.now()): MatchTrace {
  const rejected: Record<string, number> = {};
  const bump = (reason: string) => {
    rejected[reason] = (rejected[reason] || 0) + 1;
  };
  for (const job of jobs) {
    if (job.status && job.status !== "published") {
      bump("inactive");
      continue;
    }
    if (jobMatchesBoardListFilters(job, filters, now)) continue;
    if (filters.seniority !== "any" && experienceLevelOf(job) !== filters.seniority) bump("seniority");
    else if (!salaryMeetsMinimum(job.salary || "", filters.salaryMin, filters.salaryMode || "floor")) bump("salary");
    else if (filters.workMode !== "All" && !filters.workMode.split(",").includes(inferWorkMode(job))) bump("work");
    else bump("other");
  }
  const matched = filterAndSortBoard(jobs, filters, now);
  return {
    filters,
    before: jobs.length,
    after: matched.length,
    ids: matched.slice(0, 5).map((job) => job.id),
    rejected,
  };
}

export function logMatchTrace(jobs: Job[], filters: BoardListFilters, now = Date.now()) {
  if (process.env.NODE_ENV === "production") return;
  const trace = traceMatch(jobs, filters, now);
  console.info(
    "[match]",
    JSON.stringify({
      salaryMin: trace.filters.salaryMin,
      salaryMode: trace.filters.salaryMode,
      seniority: trace.filters.seniority,
      workMode: trace.filters.workMode,
      category: trace.filters.category,
      location: trace.filters.location,
      before: trace.before,
      after: trace.after,
      ids: trace.ids,
      rejected: trace.rejected,
    }),
  );
}
