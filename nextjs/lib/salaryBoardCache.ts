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
const DESCRIPTION_CHUNK = 100;
const SNAPSHOT_ID = "public";
const SNAPSHOT_MAX_AGE_MS = 300_000;
const MEMORY_FRESH_MS = 45_000;

/** Salary rebuild columns. The posting body is loaded separately, then dropped. */
export const SALARY_BOARD_SELECT =
  "id,title,salary,salary_min,salary_max,salary_currency,category,timestamp,published_at,created_at,updated_at,location,remote_policy,origin,companies(name)";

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

export type SalaryBoardSourceRow = {
  id: string;
  title?: string | null;
  description?: string | null;
  salary?: string | null;
  salary_min?: unknown;
  salary_max?: unknown;
  salary_currency?: string | null;
  category?: string | null;
  timestamp?: number | null;
  published_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  location?: string | null;
  remote_policy?: string | null;
  origin?: string | null;
  companies?: { name?: string | null } | { name?: string | null }[] | null;
};

type AdminSb = NonNullable<typeof supabaseAdmin>;

let salaryColumnMode: "unknown" | "on" | "off" = "unknown";
let localSalary: { builtAt: number; loadedAt: number; jobs: SalaryBoardJob[] } | null = null;
let builtSalaryJobs: SalaryBoardJob[] | null = null;
let salaryFlight: Promise<SalaryBoardJob[]> | null = null;

function jobIsCachedUnitedStates(job: SalaryBoardJob) {
  return job.unitedStatesMarket || jobIsUnitedStatesMarket(job);
}

const missingSalaryColumn = (error: { code?: string; message?: string } | null) => {
  const code = error?.code || "";
  const message = (error?.message || "").toLowerCase();
  return (
    code === "42703" ||
    code === "PGRST204" ||
    ((message.includes("salary_payload") || message.includes("salary_built_at")) && message.includes("column"))
  );
};

const missingSnapshotTable = (error: { code?: string; message?: string } | null) => {
  const code = error?.code || "";
  const message = (error?.message || "").toLowerCase();
  return code === "42P01" || code === "PGRST202" || code === "PGRST205" || message.includes("board_index");
};

/** Parse one published row with its posting, then drop the description. */
export function salaryBoardJobFromRow(row: SalaryBoardSourceRow, description: string): SalaryBoardJob | null {
  if (!isLiveBoardJob(row)) return null;
  if (!isOnNicheJob({ title: row.title, category: row.category, description })) return null;
  const companyRel = row.companies as { name?: string | null } | { name?: string | null }[] | null;
  const companyRow = Array.isArray(companyRel) ? companyRel[0] : companyRel;
  const stamp = Number(row.timestamp);
  const postedAt = Number.isFinite(stamp) && stamp > 0 ? (stamp < 1e12 ? stamp * 1000 : stamp) : Date.parse(row.published_at || row.created_at || "");
  const updatedAt = Date.parse(row.updated_at || "");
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
  return {
    id: row.id,
    title: row.title ?? null,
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
  };
}

export function salaryBoardJobsFromPublishedRows(
  rows: SalaryBoardSourceRow[],
  descriptions: Map<string, string>,
): SalaryBoardJob[] {
  const jobs: SalaryBoardJob[] = [];
  for (const row of rows) {
    const job = salaryBoardJobFromRow(row, descriptions.get(row.id) || row.description || "");
    if (job) jobs.push(job);
  }
  return jobs;
}

export function parseSalarySnapshot(payload: unknown): SalaryBoardJob[] | null {
  if (!Array.isArray(payload)) return null;
  const jobs: SalaryBoardJob[] = [];
  for (const item of payload) {
    if (!item || typeof item !== "object") return null;
    const row = item as Partial<SalaryBoardJob>;
    if (typeof row.id !== "string" || !row.id) return null;
    jobs.push({
      id: row.id,
      title: row.title ?? null,
      description: "",
      salary: typeof row.salary === "string" ? row.salary : "",
      salaryMin: salaryColumn(row.salaryMin),
      salaryMax: salaryColumn(row.salaryMax),
      salaryCurrency: typeof row.salaryCurrency === "string" ? row.salaryCurrency : null,
      category: typeof row.category === "string" ? row.category : "",
      location: typeof row.location === "string" ? row.location : "",
      remotePolicy: typeof row.remotePolicy === "string" ? row.remotePolicy : "",
      company: typeof row.company === "string" ? row.company : "",
      postedAt: typeof row.postedAt === "number" && Number.isFinite(row.postedAt) ? row.postedAt : null,
      updatedAt: typeof row.updatedAt === "number" && Number.isFinite(row.updatedAt) ? row.updatedAt : null,
      unitedStatesMarket: row.unitedStatesMarket === true,
    });
  }
  return jobs;
}

export function salarySnapshotFresh(args: {
  builtAt: number;
  sourceUpdatedAt: string | null;
  latestSourceUpdatedAt: string | null;
  now: number;
}): boolean {
  if (!(args.builtAt > 0)) return false;
  if (args.now - args.builtAt >= SNAPSHOT_MAX_AGE_MS) return false;
  if (args.latestSourceUpdatedAt) {
    const latest = Date.parse(args.latestSourceUpdatedAt);
    if (Number.isFinite(latest) && args.builtAt < latest) return false;
  }
  return (args.sourceUpdatedAt || "") >= (args.latestSourceUpdatedAt || "") || !args.latestSourceUpdatedAt;
}

async function descriptionsFor(sb: AdminSb, ids: string[]) {
  const found = new Map<string, string>();
  for (let i = 0; i < ids.length; i += DESCRIPTION_CHUNK) {
    const chunk = ids.slice(i, i + DESCRIPTION_CHUNK);
    const { data, error } = await sb.from("jobs").select("id,description").in("id", chunk);
    if (error) throw new Error(error.message);
    for (const row of data || []) {
      if (row?.id) found.set(String(row.id), String(row.description || ""));
    }
  }
  return found;
}

/** Full live board for pay buckets. Cached, and not limited to the first page of roles. */
export async function loadSalaryBoardJobs(): Promise<SalaryBoardJob[]> {
  if (!supabaseAdmin) return [];
  const rows: SalaryBoardSourceRow[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE) {
    const { data, error } = await applyLiveBoardFilter(
      supabaseAdmin
        .from("jobs")
        .select(SALARY_BOARD_SELECT)
        .eq("status", "published")
        .order("timestamp", { ascending: false })
        .order("id", { ascending: true }),
    ).range(offset, offset + PAGE - 1);
    if (error) throw new Error(error.message);
    const page = (data || []) as SalaryBoardSourceRow[];
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  const descriptions = await descriptionsFor(
    supabaseAdmin,
    rows.map((row) => row.id),
  );
  return salaryBoardJobsFromPublishedRows(rows, descriptions);
}

/** Board rebuild already loaded the postings. Keep the parsed salary rows for the shared snapshot. */
export function rememberSalaryBoardJobsFromBoardRows(
  rows: SalaryBoardSourceRow[],
  descriptions: Map<string, string>,
) {
  builtSalaryJobs = salaryBoardJobsFromPublishedRows(rows, descriptions);
}

export function lastBuiltSalaryBoardJobs(): SalaryBoardJob[] | null {
  return builtSalaryJobs;
}

export async function writeSharedSalarySnapshot(sb: AdminSb, jobs: SalaryBoardJob[], builtAt = Date.now()) {
  if (salaryColumnMode === "off") return;
  const { error } = await sb
    .from("board_index_snapshot")
    .update({ salary_payload: jobs, salary_built_at: new Date(builtAt).toISOString() })
    .eq("id", SNAPSHOT_ID);
  if (!error) {
    salaryColumnMode = "on";
    localSalary = { builtAt, loadedAt: Date.now(), jobs };
    return;
  }
  if (missingSalaryColumn(error) || missingSnapshotTable(error)) {
    salaryColumnMode = "off";
  }
}

async function latestJobUpdate(sb: AdminSb) {
  const { data, error } = await sb.from("jobs").select("updated_at").order("updated_at", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  const value = data?.[0]?.updated_at;
  return typeof value === "string" && value ? value : null;
}

async function readSharedSalarySnapshot(sb: AdminSb): Promise<{
  builtAt: number;
  sourceUpdatedAt: string | null;
  jobs: SalaryBoardJob[] | null;
} | "off"> {
  if (salaryColumnMode === "off") return "off";
  const { data, error } = await sb
    .from("board_index_snapshot")
    .select("salary_payload,salary_built_at,built_at,source_updated_at")
    .eq("id", SNAPSHOT_ID)
    .maybeSingle();
  if (error) {
    if (missingSalaryColumn(error) || missingSnapshotTable(error)) {
      salaryColumnMode = "off";
      return "off";
    }
    throw new Error(error.message);
  }
  salaryColumnMode = "on";
  const row = (data || null) as {
    salary_payload?: unknown;
    salary_built_at?: string | null;
    built_at?: string | null;
    source_updated_at?: string | null;
  } | null;
  const salaryBuiltAt = row?.salary_built_at ? Date.parse(row.salary_built_at) || 0 : 0;
  const boardBuiltAt = row?.built_at ? Date.parse(row.built_at) || 0 : 0;
  return {
    builtAt: salaryBuiltAt || boardBuiltAt,
    sourceUpdatedAt: row?.salary_built_at || row?.source_updated_at || null,
    jobs: parseSalarySnapshot(row?.salary_payload),
  };
}

async function rebuildSalaryBoard(sb: AdminSb): Promise<SalaryBoardJob[]> {
  const jobs = await loadSalaryBoardJobs();
  const builtAt = Date.now();
  localSalary = { builtAt, loadedAt: builtAt, jobs };
  void writeSharedSalarySnapshot(sb, jobs, builtAt);
  return jobs;
}

function salarySingleFlight(sb: AdminSb) {
  if (!salaryFlight) {
    salaryFlight = rebuildSalaryBoard(sb).finally(() => {
      salaryFlight = null;
    });
  }
  return salaryFlight;
}

/** One shared salary snapshot. A hit does not read posting bodies. */
export async function readSalaryBoard(): Promise<SalaryBoardJob[]> {
  if (localSalary && Date.now() - localSalary.loadedAt < MEMORY_FRESH_MS) return localSalary.jobs;
  if (!supabaseAdmin) return [];
  const sb = supabaseAdmin;
  if (salaryColumnMode !== "off") {
    try {
      const [source, snap] = await Promise.all([latestJobUpdate(sb), readSharedSalarySnapshot(sb)]);
      if (snap !== "off" && snap.jobs && salarySnapshotFresh({
        builtAt: snap.builtAt,
        sourceUpdatedAt: snap.sourceUpdatedAt,
        latestSourceUpdatedAt: source,
        now: Date.now(),
      })) {
        localSalary = { builtAt: snap.builtAt, loadedAt: Date.now(), jobs: snap.jobs };
        return snap.jobs;
      }
    } catch (error) {
      if (!missingSalaryColumn(error as { code?: string; message?: string }) && !missingSnapshotTable(error as { code?: string; message?: string })) {
        // A snapshot miss still rebuilds from published rows.
      }
    }
  }
  return salarySingleFlight(sb);
}

const readCachedSalaryBoard = unstable_cache(async () => readSalaryBoard(), ["salary-board-v6"], {
  revalidate: BOARD_INDEX_REVALIDATE_SECONDS,
});

export async function salaryBucketsForBoard() {
  const jobs = await readCachedSalaryBoard();
  return salaryBucketsFromJobs(jobs);
}

export async function salaryIndexForBoard() {
  const jobs = await readCachedSalaryBoard();
  return salaryIndexFromJobs(jobs);
}

export async function salaryRoleForBoard(slug: string) {
  const jobs = await readCachedSalaryBoard();
  return salaryRoleFromJobs(jobs, slug);
}

export async function salaryUnitedStatesJobsForBoard() {
  const jobs = await readCachedSalaryBoard();
  return jobs.filter((job) => jobIsCachedUnitedStates(job));
}

export async function salaryUnitedStatesIndexForBoard() {
  return salaryIndexFromJobs(await salaryUnitedStatesJobsForBoard());
}

export async function salaryUnitedStatesRoleForBoard(slug: string) {
  const want = (slug || "").trim().toLowerCase();
  if (!isUnitedStatesSalaryRoleSlug(want)) return null;
  const jobs = await readCachedSalaryBoard();
  const global = salaryRoleFromJobs(jobs, want);
  const us = salaryRoleFromJobs(
    jobs.filter((job) => jobIsCachedUnitedStates(job)),
    want,
  );
  if (!global || !us || !unitedStatesSalaryRoleStaysLive(want, global.count, us.count)) return null;
  return us;
}

export async function indexableUnitedStatesSalaryRoles() {
  const jobs = await readCachedSalaryBoard();
  const usJobs = jobs.filter((job) => jobIsCachedUnitedStates(job));
  return ["product-operations-manager", "revenue-operations-analyst"].flatMap((slug) => {
    const global = salaryRoleFromJobs(jobs, slug);
    const us = salaryRoleFromJobs(usJobs, slug);
    if (!global || !us || !unitedStatesSalaryRoleStaysLive(slug, global.count, us.count)) return [];
    return [us];
  });
}
