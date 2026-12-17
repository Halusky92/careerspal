import type { DiscoveryReview } from "./review";

/** The five ATS adapters already used for ingestion. Discovery does not add providers. */
export const CORE_ATS = ["workable", "smartrecruiters", "ashby", "greenhouse", "lever"] as const;

export type CoreAts = (typeof CORE_ATS)[number];

export type DiscoveryStatus = "imported" | "checked" | "api_error" | "not_found";

export type QualificationStatus = "qualified" | "relevant" | "rejected" | "empty" | "unavailable";

export type RegistryDecision = "pending_approval" | "rejected" | "held";

/**
 * One row in sourcing_discovery_boards.
 * atsProvider is the provider column. boardSlug is the identifier column.
 */
export type RegistryRow = {
  companyName: string;
  atsProvider: CoreAts;
  boardSlug: string;
  apiUrl: string;
  firstSeenAt: string | null;
  lastSeenAt: string | null;
  lastCheckedAt: string | null;
  discoveryStatus: DiscoveryStatus | null;
  qualificationStatus: QualificationStatus | null;
  relevantJobsCount: number | null;
  qualifiedJobsCount: number | null;
  decision: RegistryDecision | null;
  qualifyingJobs: number | null;
};

export type DirectoryBoard = {
  companyName: string;
  atsProvider: CoreAts;
  boardSlug: string;
  apiUrl: string;
  boardUrl: string;
  openJobsSnapshot: number;
  snapshotDate: string;
  sourceUrl: string;
};

export type DiscoveryCheckpoint = {
  startedAt: string;
  newKeys: string[];
  done: boolean;
};

export const DELTA_FIELDS = [
  "company_name",
  "ats_provider",
  "board_slug",
  "api_url",
  "first_seen_at",
  "last_seen_at",
  "last_checked_at",
  "discovery_status",
  "qualification_status",
  "relevant_jobs_count",
  "qualified_jobs_count",
] as const;

export const BASELINE_FILES: Array<{ name: string; defaultAts?: CoreAts }> = [
  { name: "careerspal_ashby_2856.csv", defaultAts: "ashby" },
  { name: "careerspal_greenhouse_4966.csv", defaultAts: "greenhouse" },
  { name: "careerspal_lever_2113.csv", defaultAts: "lever" },
  { name: "careerspal_smartrecruiters_206_partial.csv", defaultAts: "smartrecruiters" },
  { name: "historical_exclusions.csv" },
  { name: "shortlist.csv" },
];

export const DERIVERGE_DIRECTORY = "https://deriverge.com/tools/data/ats/";
export const STORE_SIGNAL_DIRECTORY = "https://huggingface.co/datasets/storesignalhq/ats-job-boards/resolve/main/boards.csv";
export const STORE_SIGNAL_SNAPSHOT = "2026-12-05";

const PROVIDER_RANK = new Map<string, number>(CORE_ATS.map((provider, index) => [provider, index]));

export function normalizeAtsProvider(value: string): string {
  const raw = value.trim().toLowerCase().replace(/[\s-]+/g, "");
  if (raw === "smart_recruiters" || raw === "smartrecruiters") return "smartrecruiters";
  return raw;
}

/** Trim, decode once, and case-fold. Hyphens and dots stay part of the slug. */
export function normalizeBoardSlug(value: string): string {
  let slug = value.trim().normalize("NFKC");
  if (slug.includes("%")) {
    try {
      slug = decodeURIComponent(slug);
    } catch {
      slug = value.trim();
    }
  }
  return slug.trim().toLowerCase().replace(/\s+/g, " ");
}

export function isCoreAts(value: string): value is CoreAts {
  return (CORE_ATS as readonly string[]).includes(value);
}

export function registryKey(provider: string, slug: string): string {
  return `${normalizeAtsProvider(provider)}:${normalizeBoardSlug(slug)}`;
}

export function boardUrlFor(provider: string, slug: string): string {
  const encoded = encodeURIComponent(slug);
  switch (provider) {
    case "workable":
      return `https://apply.workable.com/${encoded}/`;
    case "smartrecruiters":
      return `https://jobs.smartrecruiters.com/${encoded}`;
    case "ashby":
      return `https://jobs.ashbyhq.com/${encoded}`;
    case "greenhouse":
      return `https://job-boards.greenhouse.io/${encoded}`;
    case "lever":
      return `https://jobs.lever.co/${encoded}`;
    default:
      return "";
  }
}

export function apiUrlFor(provider: string, slug: string, hinted?: string): string {
  const hint = (hinted || "").trim();
  if (provider === "lever" && /https:\/\/api\.eu\.lever\.co\//i.test(hint)) {
    return `https://api.eu.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`;
  }
  const encoded = encodeURIComponent(slug);
  switch (provider) {
    case "workable":
      return `https://apply.workable.com/api/v1/widget/accounts/${encoded}?details=true`;
    case "smartrecruiters":
      return `https://api.smartrecruiters.com/v1/companies/${encoded}/postings?limit=100&offset=0`;
    case "ashby":
      return `https://api.ashbyhq.com/posting-api/job-board/${encoded}?includeCompensation=true`;
    case "greenhouse":
      return `https://boards-api.greenhouse.io/v1/boards/${encoded}/jobs?content=true`;
    case "lever":
      return `https://api.lever.co/v0/postings/${encoded}?mode=json`;
    default:
      return hint;
  }
}

/** List URL the existing review path reads. Workable stays the short list, not the details dump. */
export function probeUrlFor(provider: string, slug: string, apiUrl: string): string {
  if (provider === "lever") return apiUrlFor("lever", slug, apiUrl);
  if (provider === "workable") return `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(slug)}`;
  if (provider === "smartrecruiters") {
    return `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings?limit=100&offset=0`;
  }
  return apiUrlFor(provider, slug, apiUrl);
}

export function preferApiUrl(current: string, incoming: string): string {
  const next = incoming.trim();
  const prior = current.trim();
  if (!prior) return next;
  if (!next) return prior;
  if (/api\.eu\.lever\.co/i.test(next)) return next;
  if (/api\.eu\.lever\.co/i.test(prior)) return prior;
  return prior;
}

function preferName(current: string, incoming: string, slug: string): string {
  const next = incoming.trim();
  const prior = current.trim();
  if (!prior) return next;
  if (!next) return prior;
  if (prior.toLowerCase() === slug && next.toLowerCase() !== slug) return next;
  return prior;
}

function isoTime(value: string | null): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

export function earlierIso(left: string | null, right: string | null): string | null {
  const a = isoTime(left);
  const b = isoTime(right);
  if (a == null) return right;
  if (b == null) return left;
  return a <= b ? left : right;
}

export function laterIso(left: string | null, right: string | null): string | null {
  const a = isoTime(left);
  const b = isoTime(right);
  if (a == null) return right;
  if (b == null) return left;
  return a >= b ? left : right;
}

export function parseCsv(text: string): Array<Record<string, string>> {
  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(cell);
      cell = "";
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      continue;
    }
    cell += char;
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) rows.push(row);
  }
  if (rows.length === 0) return [];
  const header = rows[0].map((value) => value.trim().toLowerCase());
  return rows.slice(1).map((values) => {
    const record: Record<string, string> = {};
    header.forEach((name, index) => {
      record[name] = values[index] ?? "";
    });
    return record;
  });
}

function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function renderDeltaCsv(rows: RegistryRow[]): string {
  const lines = [DELTA_FIELDS.join(",")];
  for (const row of rows) {
    const values = [
      row.companyName,
      row.atsProvider,
      row.boardSlug,
      row.apiUrl,
      row.firstSeenAt || "",
      row.lastSeenAt || "",
      row.lastCheckedAt || "",
      row.discoveryStatus || "",
      row.qualificationStatus || "",
      row.relevantJobsCount == null ? "" : String(row.relevantJobsCount),
      row.qualifiedJobsCount == null ? "" : String(row.qualifiedJobsCount),
    ];
    lines.push(values.map(csvCell).join(","));
  }
  return `${lines.join("\n")}\n`;
}

function column(row: Record<string, string>, names: string[]): string {
  for (const name of names) {
    const value = row[name];
    if (value != null && value.trim()) return value.trim();
  }
  return "";
}

function parseSeenAt(value: string): string | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T00:00:00.000Z`;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  return new Date(time).toISOString();
}

function importStatus(row: Record<string, string>): "imported" | "api_error" {
  const parts = Object.entries(row)
    .filter(([name]) => name === "status" || name.startsWith("check_status"))
    .map(([, value]) => value.toLowerCase());
  const text = parts.join(" ");
  if (text.includes("inaccessible") || text.includes("api_error") || /\berror\b/.test(text) || text.includes("failed")) {
    return "api_error";
  }
  return "imported";
}

function blankRow(provider: CoreAts, slug: string, now: string): RegistryRow {
  return {
    companyName: "",
    atsProvider: provider,
    boardSlug: slug,
    apiUrl: "",
    firstSeenAt: now,
    lastSeenAt: now,
    lastCheckedAt: null,
    discoveryStatus: "imported",
    qualificationStatus: null,
    relevantJobsCount: null,
    qualifiedJobsCount: null,
    decision: null,
    qualifyingJobs: null,
  };
}

/** A file row becomes an unchecked registry row. Import time is never written to last_checked_at. */
export function rowFromImport(record: Record<string, string>, now: string, defaultAts?: string): RegistryRow | null {
  const provider = normalizeAtsProvider(column(record, ["ats", "ats_provider", "provider", "source_type"]) || defaultAts || "");
  const slug = normalizeBoardSlug(column(record, ["board_slug", "slug", "identifier"]));
  if (!isCoreAts(provider) || !slug) return null;
  const seen = parseSeenAt(column(record, ["last_crawled", "snapshot_date", "first_seen_at", "last_seen_at"]));
  const hinted = column(record, ["api_url"]);
  return {
    ...blankRow(provider, slug, seen || now),
    companyName: column(record, ["company_name", "company", "name"]) || slug,
    apiUrl: apiUrlFor(provider, slug, hinted),
    firstSeenAt: seen || now,
    lastSeenAt: seen || now,
    lastCheckedAt: null,
    discoveryStatus: importStatus(record),
    qualificationStatus: null,
    relevantJobsCount: null,
    qualifiedJobsCount: null,
  };
}

/**
 * Existing check fields stay as they are. A repeated import cannot mark a row checked
 * and cannot clear a failed check that still needs a retry.
 */
export function mergeImport(existing: RegistryRow | null, incoming: RegistryRow): RegistryRow | null {
  if (!existing) return { ...incoming, lastCheckedAt: null, qualificationStatus: null, relevantJobsCount: null, qualifiedJobsCount: null };
  const next: RegistryRow = {
    ...existing,
    companyName: preferName(existing.companyName, incoming.companyName, existing.boardSlug),
    apiUrl: preferApiUrl(existing.apiUrl, incoming.apiUrl),
    firstSeenAt: earlierIso(existing.firstSeenAt, incoming.firstSeenAt),
    lastSeenAt: laterIso(existing.lastSeenAt, incoming.lastSeenAt),
    lastCheckedAt: existing.lastCheckedAt,
    discoveryStatus: existing.discoveryStatus,
    qualificationStatus: existing.qualificationStatus,
    relevantJobsCount: existing.relevantJobsCount,
    qualifiedJobsCount: existing.qualifiedJobsCount,
    decision: existing.decision,
    qualifyingJobs: existing.qualifyingJobs,
  };
  if (
    next.companyName === existing.companyName &&
    next.apiUrl === existing.apiUrl &&
    next.firstSeenAt === existing.firstSeenAt &&
    next.lastSeenAt === existing.lastSeenAt
  ) {
    return null;
  }
  return next;
}

export function buildBaseline(files: Array<{ text: string; defaultAts?: string }>, now: string): RegistryRow[] {
  const byKey = new Map<string, RegistryRow>();
  for (const file of files) {
    for (const record of parseCsv(file.text)) {
      const incoming = rowFromImport(record, now, file.defaultAts);
      if (!incoming) continue;
      const key = registryKey(incoming.atsProvider, incoming.boardSlug);
      const merged = mergeImport(byKey.get(key) || null, incoming);
      if (merged) byKey.set(key, merged);
    }
  }
  return [...byKey.values()];
}

function positiveInt(value: unknown): number | null {
  const number = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!Number.isFinite(number) || number <= 0) return null;
  return Math.floor(number);
}

export function parseDerivergeDirectory(provider: string, payload: unknown, sourceUrl: string): DirectoryBoard[] {
  const ats = normalizeAtsProvider(provider);
  if (!isCoreAts(ats)) return [];
  const data = payload as { updated?: unknown; columns?: unknown; rows?: unknown };
  if (!Array.isArray(data.columns) || !Array.isArray(data.rows)) return [];
  const columns = data.columns.map((column) => String(column));
  const snapshot = String(data.updated || "").trim();
  const boards: DirectoryBoard[] = [];
  for (const raw of data.rows) {
    if (!Array.isArray(raw)) continue;
    const record: Record<string, unknown> = {};
    columns.forEach((name, index) => {
      record[name] = raw[index];
    });
    const slug = normalizeBoardSlug(String(record.key || ""));
    const jobs = positiveInt(record.openJobs);
    if (!slug || jobs == null) continue;
    boards.push({
      companyName: String(record.company || "").trim() || slug,
      atsProvider: ats,
      boardSlug: slug,
      apiUrl: apiUrlFor(ats, slug),
      boardUrl: boardUrlFor(ats, slug),
      openJobsSnapshot: jobs,
      snapshotDate: snapshot,
      sourceUrl,
    });
  }
  return boards;
}

export function parseStoreSignalBoards(text: string, snapshotDate = STORE_SIGNAL_SNAPSHOT): DirectoryBoard[] {
  const boards: DirectoryBoard[] = [];
  for (const record of parseCsv(text)) {
    const ats = normalizeAtsProvider(column(record, ["ats"]));
    const slug = normalizeBoardSlug(column(record, ["slug", "board_slug"]));
    const jobs = positiveInt(column(record, ["open_jobs", "open_jobs_snapshot"]));
    if (!isCoreAts(ats) || !slug || jobs == null) continue;
    const hinted = column(record, ["api_url"]);
    boards.push({
      companyName: column(record, ["company_name", "company"]) || slug,
      atsProvider: ats,
      boardSlug: slug,
      apiUrl: apiUrlFor(ats, slug, hinted),
      boardUrl: boardUrlFor(ats, slug),
      openJobsSnapshot: jobs,
      snapshotDate,
      sourceUrl: STORE_SIGNAL_DIRECTORY,
    });
  }
  return boards;
}

export function mergeDirectoryBoards(boards: DirectoryBoard[]): DirectoryBoard[] {
  const byKey = new Map<string, DirectoryBoard>();
  for (const board of boards) {
    const key = registryKey(board.atsProvider, board.boardSlug);
    const prior = byKey.get(key);
    if (!prior) {
      byKey.set(key, board);
      continue;
    }
    const newer = board.snapshotDate > prior.snapshotDate ? board : prior;
    const older = newer === board ? prior : board;
    byKey.set(key, { ...newer, apiUrl: preferApiUrl(newer.apiUrl, older.apiUrl) });
  }
  return [...byKey.values()];
}

export async function loadExternalDirectories(
  fetchText: (url: string) => Promise<string>,
): Promise<{ boards: DirectoryBoard[]; errors: Array<{ source: string; error: string }> }> {
  const boards: DirectoryBoard[] = [];
  const errors: Array<{ source: string; error: string }> = [];
  for (const provider of CORE_ATS) {
    const source = `${DERIVERGE_DIRECTORY}${provider}.json`;
    try {
      const text = await fetchText(source);
      boards.push(...parseDerivergeDirectory(provider, JSON.parse(text) as unknown, source));
    } catch (error) {
      errors.push({ source, error: error instanceof Error ? error.message : "directory failed" });
    }
  }
  try {
    const text = await fetchText(STORE_SIGNAL_DIRECTORY);
    boards.push(...parseStoreSignalBoards(text));
  } catch (error) {
    errors.push({ source: STORE_SIGNAL_DIRECTORY, error: error instanceof Error ? error.message : "directory failed" });
  }
  return { boards: mergeDirectoryBoards(boards), errors };
}

export type DirectorySighting = {
  key: string;
  seenAt: string;
  companyName: string;
  apiUrl: string;
};

export type DiscoveryPlan = {
  toCheck: DirectoryBoard[];
  retries: DirectoryBoard[];
  sightings: DirectorySighting[];
  alreadyKnown: number;
};

function byProviderThenName(left: DirectoryBoard, right: DirectoryBoard): number {
  const provider = (PROVIDER_RANK.get(left.atsProvider) ?? 9) - (PROVIDER_RANK.get(right.atsProvider) ?? 9);
  if (provider !== 0) return provider;
  const name = left.companyName.localeCompare(right.companyName);
  if (name !== 0) return name;
  return left.boardSlug.localeCompare(right.boardSlug);
}

export function planIncrementalDiscovery(args: {
  directory: DirectoryBoard[];
  registry: Array<Pick<RegistryRow, "atsProvider" | "boardSlug" | "discoveryStatus" | "lastCheckedAt">>;
  ingestionKeys?: Iterable<string>;
}): DiscoveryPlan {
  const registryByKey = new Map(args.registry.map((row) => [registryKey(row.atsProvider, row.boardSlug), row]));
  const ingestion = new Set(args.ingestionKeys || []);
  const toCheck: DirectoryBoard[] = [];
  const retries: DirectoryBoard[] = [];
  const sightings: DirectorySighting[] = [];
  let alreadyKnown = 0;
  for (const board of mergeDirectoryBoards(args.directory)) {
    const key = registryKey(board.atsProvider, board.boardSlug);
    const row = registryByKey.get(key);
    if (row?.discoveryStatus === "api_error") {
      retries.push(board);
      continue;
    }
    if (row || ingestion.has(key)) {
      alreadyKnown += 1;
      if (row) {
        sightings.push({
          key,
          seenAt: parseSeenAt(board.snapshotDate) || board.snapshotDate,
          companyName: board.companyName,
          apiUrl: board.apiUrl,
        });
      }
      continue;
    }
    toCheck.push(board);
  }
  toCheck.sort(byProviderThenName);
  retries.sort((left, right) => {
    const a = registryByKey.get(registryKey(left.atsProvider, left.boardSlug))?.lastCheckedAt || "";
    const b = registryByKey.get(registryKey(right.atsProvider, right.boardSlug))?.lastCheckedAt || "";
    if (a !== b) return a < b ? -1 : 1;
    return byProviderThenName(left, right);
  });
  return { toCheck, retries, sightings, alreadyKnown };
}

export function noteSighting(existing: RegistryRow, sighting: DirectorySighting): RegistryRow | null {
  const seenAt = parseSeenAt(sighting.seenAt) || sighting.seenAt || null;
  const next: RegistryRow = {
    ...existing,
    companyName: preferName(existing.companyName, sighting.companyName, existing.boardSlug),
    apiUrl: preferApiUrl(existing.apiUrl, sighting.apiUrl),
    lastSeenAt: laterIso(existing.lastSeenAt, seenAt),
  };
  if (next.companyName === existing.companyName && next.apiUrl === existing.apiUrl && next.lastSeenAt === existing.lastSeenAt) {
    return null;
  }
  return next;
}

export function probeOutcome(status: number): "ok" | "not_found" | "retry" {
  if (status >= 200 && status < 300) return "ok";
  if (status === 404 || status === 410) return "not_found";
  return "retry";
}

export function qualificationFromReview(review: DiscoveryReview): {
  qualificationStatus: QualificationStatus;
  relevantJobsCount: number;
  qualifiedJobsCount: number;
  decision: RegistryDecision;
  qualifyingJobs: number;
} {
  const relevant = Math.max(0, review.sampledNicheJobs + review.unsampledNicheJobs);
  const qualified = Math.max(0, review.qualifyingJobCount);
  if (review.openJobCount === 0) {
    return { qualificationStatus: "empty", relevantJobsCount: 0, qualifiedJobsCount: 0, decision: "rejected", qualifyingJobs: 0 };
  }
  if (qualified > 0) {
    return {
      qualificationStatus: "qualified",
      relevantJobsCount: Math.max(relevant, qualified),
      qualifiedJobsCount: qualified,
      decision: "pending_approval",
      qualifyingJobs: qualified,
    };
  }
  if (review.decision === "held" || relevant > 0) {
    return {
      qualificationStatus: "relevant",
      relevantJobsCount: relevant,
      qualifiedJobsCount: 0,
      decision: review.decision === "held" ? "held" : "rejected",
      qualifyingJobs: 0,
    };
  }
  return { qualificationStatus: "rejected", relevantJobsCount: 0, qualifiedJobsCount: 0, decision: "rejected", qualifyingJobs: 0 };
}

export function rowFromCheck(args: {
  board: DirectoryBoard;
  existing: RegistryRow | null;
  now: string;
  probeStatus: number;
  review: DiscoveryReview | null;
}): RegistryRow {
  const base = args.existing || blankRow(args.board.atsProvider, args.board.boardSlug, args.now);
  const shared: RegistryRow = {
    ...base,
    companyName: preferName(base.companyName, args.board.companyName, args.board.boardSlug),
    apiUrl: preferApiUrl(base.apiUrl, args.board.apiUrl),
    firstSeenAt: base.firstSeenAt || args.now,
    lastSeenAt: args.now,
    lastCheckedAt: args.now,
  };
  const outcome = probeOutcome(args.probeStatus);
  if (outcome === "not_found") {
    return {
      ...shared,
      discoveryStatus: "not_found",
      qualificationStatus: "unavailable",
      relevantJobsCount: 0,
      qualifiedJobsCount: 0,
      decision: "rejected",
      qualifyingJobs: 0,
    };
  }
  if (outcome === "retry" || !args.review || args.review.reason === "ats_unavailable" || args.review.reason === "no_official_ats") {
    return {
      ...shared,
      discoveryStatus: "api_error",
      qualificationStatus: null,
      relevantJobsCount: null,
      qualifiedJobsCount: null,
      decision: null,
      qualifyingJobs: null,
    };
  }
  const qualification = qualificationFromReview(args.review);
  return {
    ...shared,
    discoveryStatus: "checked",
    qualificationStatus: qualification.qualificationStatus,
    relevantJobsCount: qualification.relevantJobsCount,
    qualifiedJobsCount: qualification.qualifiedJobsCount,
    decision: qualification.decision,
    qualifyingJobs: qualification.qualifyingJobs,
  };
}

export function openRun(existing: DiscoveryCheckpoint | null, now: string): DiscoveryCheckpoint {
  if (existing && existing.done === false && Array.isArray(existing.newKeys)) {
    return { startedAt: existing.startedAt, newKeys: [...existing.newKeys], done: false };
  }
  return { startedAt: now, newKeys: [], done: false };
}

export function rememberNewKey(run: DiscoveryCheckpoint, key: string): DiscoveryCheckpoint {
  if (run.newKeys.includes(key)) return run;
  return { ...run, newKeys: [...run.newKeys, key] };
}

export function selectDeltaRows(rows: RegistryRow[], newKeys: Iterable<string>): RegistryRow[] {
  const wanted = new Set(newKeys);
  return rows
    .filter((row) => wanted.has(registryKey(row.atsProvider, row.boardSlug)))
    .sort((left, right) => left.atsProvider.localeCompare(right.atsProvider) || left.companyName.localeCompare(right.companyName) || left.boardSlug.localeCompare(right.boardSlug));
}

export function summarizeRegistry(rows: RegistryRow[]) {
  return {
    rows: rows.length,
    imported: rows.filter((row) => row.discoveryStatus === "imported").length,
    apiError: rows.filter((row) => row.discoveryStatus === "api_error").length,
    checked: rows.filter((row) => row.lastCheckedAt != null || row.discoveryStatus === "checked" || row.discoveryStatus === "not_found").length,
  };
}

export async function eachPage<T>(
  load: (from: number, to: number) => Promise<{ rows: T[]; error: string | null }>,
  pageSize = 1000,
): Promise<T[]> {
  if (pageSize < 1) throw new Error("page size must be at least 1");
  const all: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const page = await load(from, from + pageSize - 1);
    if (page.error) throw new Error(page.error);
    all.push(...page.rows);
    if (page.rows.length < pageSize) break;
  }
  return all;
}

export function sightingPayload(row: RegistryRow) {
  return {
    provider: row.atsProvider,
    identifier: row.boardSlug,
    company_name: row.companyName || null,
    api_url: row.apiUrl || null,
    first_seen_at: row.firstSeenAt,
    last_seen_at: row.lastSeenAt,
  };
}

export function insertPayload(row: RegistryRow, foundUrl: string | null) {
  return {
    ...sightingPayload(row),
    found_url: foundUrl,
    last_checked_at: row.lastCheckedAt,
    discovery_status: row.discoveryStatus,
    qualification_status: row.qualificationStatus,
    relevant_jobs_count: row.relevantJobsCount,
    qualified_jobs_count: row.qualifiedJobsCount,
    decision: row.decision,
    qualifying_jobs: row.qualifyingJobs,
  };
}

export function registryFromDb(row: {
  provider?: string | null;
  identifier?: string | null;
  company_name?: string | null;
  api_url?: string | null;
  first_seen_at?: string | null;
  last_seen_at?: string | null;
  last_checked_at?: string | null;
  discovery_status?: string | null;
  qualification_status?: string | null;
  relevant_jobs_count?: number | null;
  qualified_jobs_count?: number | null;
  decision?: string | null;
  qualifying_jobs?: number | null;
}): RegistryRow | null {
  const provider = normalizeAtsProvider(row.provider || "");
  const slug = normalizeBoardSlug(row.identifier || "");
  if (!isCoreAts(provider) || !slug) return null;
  const discovery = row.discovery_status;
  const qualification = row.qualification_status;
  const decision = row.decision;
  return {
    companyName: (row.company_name || "").trim(),
    atsProvider: provider,
    boardSlug: slug,
    apiUrl: (row.api_url || "").trim(),
    firstSeenAt: row.first_seen_at || null,
    lastSeenAt: row.last_seen_at || null,
    lastCheckedAt: row.last_checked_at || null,
    discoveryStatus: discovery === "imported" || discovery === "checked" || discovery === "api_error" || discovery === "not_found" ? discovery : null,
    qualificationStatus:
      qualification === "qualified" || qualification === "relevant" || qualification === "rejected" || qualification === "empty" || qualification === "unavailable"
        ? qualification
        : null,
    relevantJobsCount: row.relevant_jobs_count ?? null,
    qualifiedJobsCount: row.qualified_jobs_count ?? null,
    decision: decision === "pending_approval" || decision === "rejected" || decision === "held" ? decision : null,
    qualifyingJobs: row.qualifying_jobs ?? null,
  };
}
