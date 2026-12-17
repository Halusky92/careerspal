import { unstable_cache } from "next/cache";
import { BOARD_INDEX_REVALIDATE_SECONDS } from "./boardListQuery";
import { applyLiveBoardFilter, isLiveBoardJob } from "./liveBoard";
import { isOnNicheJob } from "./nicheScope";
import { salaryBucketsFromJobs, salaryIndexFromJobs, salaryRoleFromJobs, type SalaryListing } from "./salaryBoardSummary";
import { supabaseAdmin } from "./supabaseAdmin";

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
};

/** Full live board for pay buckets. Cached, and not limited to the first page of roles. */
export async function loadSalaryBoardJobs(): Promise<SalaryBoardJob[]> {
  if (!supabaseAdmin) return [];
  const jobs: SalaryBoardJob[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE) {
    const { data, error } = await applyLiveBoardFilter(
      supabaseAdmin
        .from("jobs")
        .select("id,title,description,salary,salary_min,salary_max,salary_currency,category,timestamp,published_at,created_at,updated_at,location,remote_policy,companies(name)")
        .eq("status", "published")
        .order("timestamp", { ascending: false }),
    ).range(offset, offset + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = data || [];
    for (const row of rows) {
      if (!isLiveBoardJob(row)) continue;
      if (!isOnNicheJob({ title: row.title, category: row.category, description: row.description })) continue;
      const companyRel = row.companies as { name?: string | null } | { name?: string | null }[] | null;
      const companyRow = Array.isArray(companyRel) ? companyRel[0] : companyRel;
      const stamp = Number(row.timestamp);
      const postedAt = Number.isFinite(stamp) && stamp > 0 ? (stamp < 1e12 ? stamp * 1000 : stamp) : Date.parse(row.published_at || row.created_at || "");
      const updatedAt = Date.parse(row.updated_at || "");
      jobs.push({
        id: row.id,
        title: row.title,
        description: row.description || "",
        salary: row.salary || "",
        salaryMin: typeof row.salary_min === "number" ? row.salary_min : null,
        salaryMax: typeof row.salary_max === "number" ? row.salary_max : null,
        salaryCurrency: row.salary_currency || null,
        category: row.category || "",
        location: row.location || "",
        remotePolicy: row.remote_policy || "",
        company: (companyRow?.name || "").trim(),
        postedAt: Number.isFinite(postedAt) ? postedAt : null,
        updatedAt: Number.isFinite(updatedAt) ? updatedAt : null,
      });
    }
    if (rows.length < PAGE) break;
  }
  return jobs;
}

const readSalaryBoard = unstable_cache(async () => loadSalaryBoardJobs(), ["salary-board-v3"], {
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
