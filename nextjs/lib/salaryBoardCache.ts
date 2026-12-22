import { unstable_cache } from "next/cache";
import { BOARD_INDEX_REVALIDATE_SECONDS } from "./boardListQuery";
import { resolveCategoryHub } from "./categories";
import { applyLiveBoardFilter, isLiveBoardJob } from "./liveBoard";
import { isOnNicheJob } from "./nicheScope";
import {
  salaryBucketsFromJobs,
  salaryIndexFromJobs,
  salaryRoleFromJobs,
  usdYearlyRange,
  type SalaryListing,
} from "./salaryBoardSummary";
import { supabaseAdmin } from "./supabaseAdmin";
import { jobIsUnitedStatesMarket } from "./unitedStatesMarket";
import {
  isUnitedStatesSalaryRoleSlug,
  unitedStatesSalaryRoleStaysLive,
} from "./unitedStatesSalary";

function salaryColumn(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

const PAGE = 200;
const MAX_ROWS = 20000;

export type SalaryBoardJob = SalaryListing & {
  title: string | null;
  description: string;
  salary: string;
  category: string;
  location: string;
  remotePolicy: string;
  company: string;
  unitedStatesMarket: boolean;
};

function jobIsCachedUnitedStates(job: SalaryBoardJob) {
  return job.unitedStatesMarket || jobIsUnitedStatesMarket(job);
}

/** Full live board for pay buckets. Cached, and not limited to the first page of roles. */
export async function loadSalaryBoardJobs(): Promise<SalaryBoardJob[]> {
  if (!supabaseAdmin) return [];
  const jobs: SalaryBoardJob[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE) {
    const { data, error } = await applyLiveBoardFilter(
      supabaseAdmin
        .from("jobs")
        .select(
          "id,title,description,salary,salary_min,salary_max,salary_currency,category,timestamp,published_at,created_at,updated_at,location,remote_policy,origin,companies(name)",
        )
        .eq("status", "published")
        .order("timestamp", { ascending: false }),
    ).range(offset, offset + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = data || [];
    for (const row of rows) {
      // origin is required: sourced roles stay live after 30 days.
      if (!isLiveBoardJob(row)) continue;
      if (!isOnNicheJob({ title: row.title, category: row.category, description: row.description })) continue;
      const companyRel = row.companies as { name?: string | null } | { name?: string | null }[] | null;
      const companyRow = Array.isArray(companyRel) ? companyRel[0] : companyRel;
      const stamp = Number(row.timestamp);
      const postedAt = Number.isFinite(stamp) && stamp > 0 ? (stamp < 1e12 ? stamp * 1000 : stamp) : Date.parse(row.published_at || row.created_at || "");
      const updatedAt = Date.parse(row.updated_at || "");
      const description = row.description || "";
      const salary = row.salary || "";
      const location = row.location || "";
      const remotePolicy = row.remote_policy || "";
      const category = row.category || "";
      const salaryMin = salaryColumn(row.salary_min);
      const salaryMax = salaryColumn(row.salary_max);
      const salaryCurrency = row.salary_currency || null;
      const parsed = usdYearlyRange({
        salary,
        description,
        location,
        remotePolicy,
        salaryMin,
        salaryMax,
        salaryCurrency,
      });
      const hub = resolveCategoryHub({ title: row.title, category, description });
      const hubWithoutPosting = resolveCategoryHub({ title: row.title, category });
      jobs.push({
        id: row.id,
        title: row.title,
        // The posting is read once, then dropped so the cached board stays small.
        description: "",
        salary,
        salaryMin: parsed ? parsed.low : salaryMin,
        salaryMax: parsed ? parsed.high : salaryMax,
        salaryCurrency: parsed ? "USD" : salaryCurrency,
        category: hub && !hubWithoutPosting ? hub.dbCategories[0] || category : category,
        location,
        remotePolicy,
        company: (companyRow?.name || "").trim(),
        postedAt: Number.isFinite(postedAt) ? postedAt : null,
        updatedAt: Number.isFinite(updatedAt) ? updatedAt : null,
        unitedStatesMarket: jobIsUnitedStatesMarket({
          title: row.title,
          location,
          remotePolicy,
          description,
        }),
      });
    }
    if (rows.length < PAGE) break;
  }
  return jobs;
}

const readSalaryBoard = unstable_cache(async () => loadSalaryBoardJobs(), ["salary-board-v5"], {
  revalidate: BOARD_INDEX_REVALIDATE_SECONDS,
});

export async function salaryBucketsForBoard() {
  const jobs = await readSalaryBoard();
  return salaryBucketsFromJobs(jobs);
}

export async function salaryIndexForBoard() {
  const jobs = await readSalaryBoard();
  return salaryIndexFromJobs(jobs);
}

export async function salaryRoleForBoard(slug: string) {
  const jobs = await readSalaryBoard();
  return salaryRoleFromJobs(jobs, slug);
}

export async function salaryUnitedStatesJobsForBoard() {
  const jobs = await readSalaryBoard();
  return jobs.filter((job) => jobIsCachedUnitedStates(job));
}

export async function salaryUnitedStatesIndexForBoard() {
  return salaryIndexFromJobs(await salaryUnitedStatesJobsForBoard());
}

export async function salaryUnitedStatesRoleForBoard(slug: string) {
  const want = (slug || "").trim().toLowerCase();
  if (!isUnitedStatesSalaryRoleSlug(want)) return null;
  const jobs = await readSalaryBoard();
  const global = salaryRoleFromJobs(jobs, want);
  const us = salaryRoleFromJobs(
    jobs.filter((job) => jobIsCachedUnitedStates(job)),
    want,
  );
  if (!global || !us || !unitedStatesSalaryRoleStaysLive(want, global.count, us.count)) return null;
  return us;
}

export async function indexableUnitedStatesSalaryRoles() {
  const jobs = await readSalaryBoard();
  const usJobs = jobs.filter((job) => jobIsCachedUnitedStates(job));
  return ["product-operations-manager", "revenue-operations-analyst"].flatMap((slug) => {
    const global = salaryRoleFromJobs(jobs, slug);
    const us = salaryRoleFromJobs(usJobs, slug);
    if (!global || !us || !unitedStatesSalaryRoleStaysLive(slug, global.count, us.count)) return [];
    return [us];
  });
}
