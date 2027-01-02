/**
 * Read-only Historical ATS Monitoring scanner.
 * Does not publish, write production, enable boards, or call AI/Tavily.
 */
import { createHash } from "crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

import { probeApplyUrl } from "../lib/jobs/applyLinkHealth";
import { titleNeedsBoardDetail } from "../lib/nicheScope";
import type { CandidateForDedupe } from "../lib/sourcing/evaluation/dedupe";
import { evaluateHistoricalCandidate, type HistoricalBoard } from "../lib/historicalAts/evaluate";
import { loadLiveDeriverge, refreshDeriverge, shouldRefreshDeriverge, type DerivergeBoard } from "../lib/historicalAts/deriverge";
import { boardKey, identityKey } from "../lib/historicalAts/identity";
import {
  enqueueScanCandidates,
  restorePreviousScanQueue,
  type CandidateQueueRow,
} from "../lib/historicalAts/queue";
import {
  boardsForScan,
  boardsFromDiscoveryRows,
  enqueuePriority,
  growRegistry,
  mergeRegistry,
  remainingPriority,
  type DiscoveryBoardRow,
  type PriorityBoard,
  type RegistryAddition,
} from "../lib/historicalAts/registry";
import {
  acquireLease,
  advanceAfterGroup,
  blockingWorkflowRunning,
  BOARD_RESCAN_COOLDOWN_MS,
  completeCurrentGroup,
  cooldownUntilFromStop,
  groupIsProcessed,
  leaseIsHeld,
  markBoardDeferred,
  markBoardDone,
  markBoardRetry,
  migrateCursorFromDayIndex,
  nextWorkableRateState,
  parseWorkableRateState,
  releaseLease,
  remainingGroupBoards,
  restoreScanCursor,
  startCycle,
  workableCooldownWaitMs,
  workableGapWaitMs,
  emptyWorkableRateState,
  type ScanCursor,
  type WorkableRateState,
} from "../lib/historicalAts/cycle";
import { bratislavaDayIndex } from "../lib/historicalAts/slice";
import { mergeSnapshots, temporaryBoardError } from "../lib/historicalAts/snapshots";
import { historicalMonitoringEnabled } from "../lib/historicalAts/switches";
import {
  mergeUnreadBacklog,
  oldestUnreadAgeMs,
  plannedWorkableWaitMs,
  runWorkableQueue,
  selectWorkableScanBoards,
  unreadFromPreviousErrors,
  workableQueueConfig,
  type UnreadWorkableBoard,
} from "../lib/historicalAts/workableQueue";

type Listed = { id: string; title: string | null; payload: unknown; needsDetail: boolean };
type Snapshot = {
  key: string;
  ats: string;
  slug: string;
  region: string;
  job_id: string;
  title: string | null;
  location: string | null;
  remote: string | null;
  pay: string;
  apply_url: string | null;
  content_hash: string;
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "data/historical-ats");
const OUT = process.env.HISTORICAL_ATS_OUT || join(ROOT, "historical-ats-out");
const PREV = process.env.HISTORICAL_ATS_PREV || join(OUT, "prev-snapshots.json");
const PREV_ERRORS = process.env.HISTORICAL_ATS_PREV_ERRORS || join(OUT, "prev-errors.json");
const PREV_DERIVERGE = process.env.HISTORICAL_ATS_PREV_DERIVERGE || join(OUT, "prev-deriverge.json");
const PREV_ADDITIONS = process.env.HISTORICAL_ATS_PREV_ADDITIONS || join(OUT, "prev-additions.json");
const PREV_PRIORITY = process.env.HISTORICAL_ATS_PREV_PRIORITY || join(OUT, "prev-priority.json");
const PREV_QUEUE = process.env.HISTORICAL_ATS_PREV_QUEUE || join(OUT, "prev-candidate-queue.json");
const PREV_HANDOFF_QUEUE = process.env.HISTORICAL_ATS_PREV_HANDOFF_QUEUE || join(OUT, "prev-handoff-candidate-queue.json");
const PREV_PUBLISH_CANDIDATES = process.env.HISTORICAL_ATS_PREV_PUBLISH_CANDIDATES || join(OUT, "prev-publish-candidates.json");
const PREV_UNREAD = process.env.HISTORICAL_ATS_PREV_UNREAD || join(OUT, "prev-unread-boards.json");
const PREV_CURSOR = process.env.HISTORICAL_ATS_PREV_CURSOR || join(OUT, "prev-scan-cursor.json");
const PREV_CURSOR_FALLBACK = process.env.HISTORICAL_ATS_PREV_CURSOR_FALLBACK || join(OUT, "prev-scan-cursor-fallback.json");
const PREV_PARTIAL = process.env.HISTORICAL_ATS_PREV_PARTIAL || join(OUT, "prev-partial-snapshots.json");
const PREV_SUMMARY = process.env.HISTORICAL_ATS_PREV_SUMMARY || join(OUT, "prev-summary.json");
const PREV_BOARDS = process.env.HISTORICAL_ATS_PREV_BOARDS || join(OUT, "prev-boards.json");
const PREV_WORKABLE_RATE = process.env.HISTORICAL_ATS_PREV_WORKABLE_RATE || join(OUT, "prev-workable-rate-state.json");
const IN_PROGRESS = process.env.HISTORICAL_ATS_IN_PROGRESS || join(OUT, "in-progress.json");
const ACTIVE_RUNS = process.env.HISTORICAL_ATS_ACTIVE_RUNS || join(OUT, "active-monitoring-runs.json");

const WORKABLE = workableQueueConfig();
const OTHER = { concurrency: 4, gap_ms: 120 };

const started = Date.now();
let requestCount = 0;
const statusCounts: Record<string, number> = {};
const hostNext = new Map<string, number>();

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function sha(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

async function pace(host: string, gapMs: number) {
  const now = Date.now();
  const next = hostNext.get(host) || 0;
  const wait = Math.max(0, next - now);
  hostNext.set(host, Math.max(now, next) + gapMs);
  if (wait) await sleep(wait);
}

async function getJson(
  url: string,
  timeoutMs: number,
  opts: { gapMs: number; workable?: boolean },
): Promise<{ ok: boolean; status: number | "timeout"; json: unknown; retryAfter: string | null }> {
  const host = new URL(url).host;
  const attempts = opts.workable ? 1 : 2;
  let last: { ok: boolean; status: number | "timeout"; json: unknown; retryAfter: string | null } = {
    ok: false,
    status: 0 as unknown as number,
    json: null,
    retryAfter: null,
  };
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    await pace(host, opts.gapMs);
    requestCount += 1;
    try {
      const res = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json", "User-Agent": "CareersPalSourcing/1.0" },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      statusCounts[String(res.status)] = (statusCounts[String(res.status)] || 0) + 1;
      const retryAfter = res.headers.get("retry-after");
      if (res.ok) return { ok: true, status: res.status, json: await res.json(), retryAfter };
      last = { ok: false, status: res.status, json: null, retryAfter };
      const temporary = res.status === 429 || res.status >= 500;
      if (!temporary || attempt >= attempts - 1) return last;
      await sleep(800);
    } catch (error) {
      const timeout = error instanceof Error && /abort|timeout/i.test(error.message);
      statusCounts[timeout ? "timeout" : "fetch_error"] = (statusCounts[timeout ? "timeout" : "fetch_error"] || 0) + 1;
      last = { ok: false, status: timeout ? "timeout" : 0, json: null, retryAfter: null };
      if (attempt >= attempts - 1) return last;
      await sleep(400);
    }
  }
  return last;
}

async function listBoard(board: HistoricalBoard): Promise<{ host: string; jobs: Listed[]; error?: string; status?: number | "timeout"; retryAfter?: string | null }> {
  const slug = board.slug;
  const workable = board.ats === "workable";
  const gapMs = workable ? WORKABLE.gap_ms : OTHER.gap_ms;
  if (board.ats === "greenhouse") {
    const host = "boards-api.greenhouse.io";
    const res = await getJson(`https://${host}/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`, 20_000, { gapMs });
    if (!res.ok) return { host, jobs: [], error: res.status === 404 ? "http_404" : `http_${res.status}`, status: res.status };
    const jobs = (((res.json as { jobs?: Array<{ id?: number; title?: string | null }> })?.jobs || []) as Array<{ id?: number; title?: string | null }>)
      .filter((job) => typeof job.id === "number")
      .map((job) => ({ id: String(job.id), title: job.title || null, payload: job, needsDetail: false }));
    return { host, jobs };
  }
  if (board.ats === "ashby") {
    const host = "api.ashbyhq.com";
    const res = await getJson(`https://${host}/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`, 20_000, { gapMs });
    if (!res.ok) return { host, jobs: [], error: res.status === 404 ? "http_404" : `http_${res.status}`, status: res.status };
    const jobs = (((res.json as { jobs?: Array<{ id?: string; title?: string | null }> })?.jobs || []) as Array<{ id?: string; title?: string | null }>)
      .filter((job) => Boolean(job.id))
      .map((job) => ({ id: String(job.id), title: job.title || null, payload: job, needsDetail: false }));
    return { host, jobs };
  }
  if (board.ats === "lever") {
    const hosts = board.region === "eu" ? ["api.eu.lever.co", "api.lever.co"] : ["api.lever.co", "api.eu.lever.co"];
    let last: { host: string; jobs: Listed[]; error?: string; status?: number | "timeout" } = { host: hosts[0], jobs: [], error: "http_404", status: 404 };
    for (const host of hosts) {
      const res = await getJson(`https://${host}/v0/postings/${encodeURIComponent(slug)}?mode=json`, 20_000, { gapMs });
      if (res.ok) {
        const rows = (Array.isArray(res.json) ? res.json : []) as Array<{ id?: string; text?: string | null }>;
        return {
          host,
          jobs: rows.filter((job) => Boolean(job.id)).map((job) => ({ id: String(job.id), title: job.text || null, payload: job, needsDetail: false })),
        };
      }
      last = { host, jobs: [], error: res.status === 404 ? "http_404" : `http_${res.status}`, status: res.status };
      if (res.status !== 404) return last;
    }
    return last;
  }
  if (board.ats === "workable") {
    const host = "apply.workable.com";
    const res = await getJson(`https://${host}/api/v1/widget/accounts/${encodeURIComponent(slug)}?details=true`, 20_000, { gapMs, workable: true });
    if (!res.ok) return { host, jobs: [], error: res.status === 404 ? "http_404" : `http_${res.status}`, status: res.status, retryAfter: res.retryAfter };
    const jobs = (((res.json as { jobs?: Array<{ shortcode?: string; title?: string | null }> })?.jobs || []) as Array<{ shortcode?: string; title?: string | null }>)
      .filter((job) => Boolean(job.shortcode))
      .map((job) => ({ id: String(job.shortcode), title: job.title || null, payload: job, needsDetail: false }));
    return { host, jobs, retryAfter: res.retryAfter };
  }
  const host = "api.smartrecruiters.com";
  const jobs: Listed[] = [];
  let offset = 0;
  while (offset < 10_000) {
    const res = await getJson(`https://${host}/v1/companies/${encodeURIComponent(slug)}/postings?limit=100&offset=${offset}`, 20_000, { gapMs });
    if (!res.ok) return { host, jobs: [], error: res.status === 404 ? "http_404" : `http_${res.status}`, status: res.status };
    const json = res.json as { totalFound?: number; content?: Array<{ id?: string; name?: string | null }> };
    const page = json.content || [];
    for (const job of page) {
      const id = String(job.id || "").trim();
      if (!id) continue;
      jobs.push({ id, title: (job.name || "").trim() || null, payload: job, needsDetail: true });
    }
    offset += page.length;
    const total = Number(json.totalFound);
    if (page.length === 0 || page.length < 100 || (Number.isFinite(total) && offset >= total)) break;
  }
  return { host, jobs };
}

async function loadDetail(board: HistoricalBoard, job: Listed) {
  if (board.ats === "smartrecruiters") {
    const res = await getJson(
      `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(board.slug)}/postings/${encodeURIComponent(job.id)}`,
      15_000,
      { gapMs: OTHER.gap_ms },
    );
    if (!res.ok) throw new Error(`detail_${res.status}`);
    return res.json;
  }
  return job.payload;
}

async function mapPool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
}

async function loadDiscoveryBoards(): Promise<{ rows: DiscoveryBoardRow[]; error: string | null }> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { rows: [], error: "missing_supabase" };
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const rows: DiscoveryBoardRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from("sourcing_discovery_boards")
      .select("provider,identifier,company_name,found_url,api_url")
      .order("provider", { ascending: true })
      .order("identifier", { ascending: true })
      .range(from, from + 999);
    if (error) return { rows, error: error.message };
    rows.push(...((data || []) as DiscoveryBoardRow[]));
    if (!data || data.length < 1000) break;
  }
  return { rows, error: null };
}

function readJsonFile<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

async function loadPublished(): Promise<{ apply: Set<string>; jobs: CandidateForDedupe[] }> {
  const apply = new Set<string>();
  const jobs: CandidateForDedupe[] = [];
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { apply, jobs };
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb.from("jobs").select("id,title,apply_url,company_id").eq("status", "published");
  if (error) throw new Error(error.message);
  for (const row of data || []) {
    const applyUrl = String(row.apply_url || "").trim();
    if (applyUrl) apply.add(applyUrl.toLowerCase().replace(/\/+$/, ""));
    jobs.push({
      id: String(row.id),
      title: (row.title as string | null) || null,
      company_name: null,
      apply_url: applyUrl || null,
      job_url: applyUrl || null,
    });
  }
  return { apply, jobs };
}

function writeJson(name: string, value: unknown) {
  writeFileSync(join(OUT, name), JSON.stringify(value, null, 2));
}

function readCursorCandidates(): unknown[] {
  const rows: unknown[] = [];
  for (const path of [PREV_CURSOR, PREV_CURSOR_FALLBACK]) {
    if (!existsSync(path)) continue;
    try {
      rows.push(JSON.parse(readFileSync(path, "utf8")));
    } catch {
      rows.push("{corrupt");
    }
  }
  return rows;
}

function seedLastSuccessAt(
  boards: Array<{ ats?: string; slug?: string; region?: string; error?: string | null }>,
  finishedAt: string | null,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!finishedAt) return out;
  for (const row of boards) {
    if (row.error) continue;
    const key = boardKey({ ats: row.ats, slug: row.slug, region: row.region });
    if (key) out[key] = finishedAt;
  }
  return out;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  if (!historicalMonitoringEnabled()) {
    writeJson("summary.json", { skipped: true, reason: "HISTORICAL_ATS_MONITORING is off" });
    writeFileSync(join(OUT, "report.md"), "# Historical ATS Monitoring\n\nScanner off. HISTORICAL_ATS_MONITORING is not enabled.\n");
    if (existsSync(PREV)) copyFileSync(PREV, join(OUT, "snapshots.json"));
    if (existsSync(PREV_ERRORS)) copyFileSync(PREV_ERRORS, join(OUT, "errors.json"));
    if (existsSync(PREV_DERIVERGE)) copyFileSync(PREV_DERIVERGE, join(OUT, "deriverge-snapshot.json"));
    if (existsSync(PREV_ADDITIONS)) copyFileSync(PREV_ADDITIONS, join(OUT, "registry-additions.json"));
    if (existsSync(PREV_PRIORITY)) copyFileSync(PREV_PRIORITY, join(OUT, "priority-queue.json"));
    if (existsSync(PREV_UNREAD)) copyFileSync(PREV_UNREAD, join(OUT, "unread-boards.json"));
    if (existsSync(PREV_CURSOR)) copyFileSync(PREV_CURSOR, join(OUT, "scan-cursor.json"));
    if (existsSync(PREV_WORKABLE_RATE)) copyFileSync(PREV_WORKABLE_RATE, join(OUT, "workable-rate-state.json"));
    const restoredQueue = restorePreviousScanQueue({
      previousQueue: readJsonFile(PREV_QUEUE, []),
      previousHandoffQueue: readJsonFile(PREV_HANDOFF_QUEUE, []),
      previousPublishCandidates: readJsonFile(PREV_PUBLISH_CANDIDATES, []),
    });
    writeJson("candidate-queue.json", restoredQueue);
    console.log("scanner off");
    return;
  }

  const baseRegistry = JSON.parse(readFileSync(join(DATA, "registry.json"), "utf8")) as HistoricalBoard[];
  const previousAdditions = readJsonFile<RegistryAddition[]>(PREV_ADDITIONS, []);
  let registry = mergeRegistry(baseRegistry, previousAdditions);
  const liveDeriverge = await loadLiveDeriverge();
  const committedDeriverge = JSON.parse(readFileSync(join(DATA, "deriverge-boards.json"), "utf8")) as DerivergeBoard[];
  const previousDeriverge = readJsonFile<DerivergeBoard[]>(PREV_DERIVERGE, []);
  const derivergeByKey = new Map<string, DerivergeBoard>();
  for (const board of [...committedDeriverge, ...previousDeriverge, ...liveDeriverge.boards]) {
    const key = boardKey(board);
    if (key) derivergeByKey.set(key, board);
  }
  const derivergeBoards = [...derivergeByKey.values()];
  const discovery = await loadDiscoveryBoards();
  const incoming = [
    ...derivergeBoards.map((board) => ({ ...board, source: "deriverge" as const })),
    ...boardsFromDiscoveryRows(discovery.rows).map((board) => ({ ...board, source: "tavily" as const })),
  ];
  const grown = growRegistry({ registry, incoming });
  const additions = [...previousAdditions, ...grown.added];
  registry = grown.registry;
  const priorityQueue = enqueuePriority({
    previous: readJsonFile<PriorityBoard[]>(PREV_PRIORITY, []),
    added: grown.added,
    registry,
  });

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const inProgressRows = readJsonFile<Array<{ workflowName?: string; name?: string; path?: string; status?: string }>>(IN_PROGRESS, []);
  const blockedBy = blockingWorkflowRunning(inProgressRows);
  if (blockedBy) {
    writeJson("summary.json", { skipped: true, reason: "waiting_for_historical_handoff_or_activation", blocked_by: blockedBy });
    writeFileSync(join(OUT, "report.md"), `# Historical ATS Monitoring\n\nScan waited. ${blockedBy} is still running.\n`);
    if (existsSync(PREV)) copyFileSync(PREV, join(OUT, "snapshots.json"));
    if (existsSync(PREV_CURSOR)) copyFileSync(PREV_CURSOR, join(OUT, "scan-cursor.json"));
    if (existsSync(PREV_UNREAD)) copyFileSync(PREV_UNREAD, join(OUT, "unread-boards.json"));
    if (existsSync(PREV_WORKABLE_RATE)) copyFileSync(PREV_WORKABLE_RATE, join(OUT, "workable-rate-state.json"));
    console.log("scan waiting for handoff or activation");
    return;
  }

  const restoredCursor = restoreScanCursor(readCursorCandidates());
  const previousSummary = readJsonFile<Record<string, unknown>>(PREV_SUMMARY, {});
  const previousBoards = readJsonFile<Array<{ ats?: string; slug?: string; region?: string; error?: string | null }>>(PREV_BOARDS, []);
  let cursorRestoredFromFailure = false;
  let cursor: ScanCursor;
  if (restoredCursor.cursor) {
    cursor = restoredCursor.cursor;
    cursorRestoredFromFailure = existsSync(PREV_PARTIAL);
  } else if (typeof previousSummary.day_index === "number") {
    cursor = migrateCursorFromDayIndex({
      dayIndex: previousSummary.day_index,
      registry,
      lastSuccessAt: seedLastSuccessAt(
        previousBoards,
        typeof previousSummary.finished_at === "string" ? previousSummary.finished_at : null,
      ),
      now: nowIso,
    });
  } else {
    cursor = startCycle({ registry, cycleId: 1, now: nowIso });
  }

  const currentRunId = process.env.GITHUB_RUN_ID || null;
  const activeRuns = readJsonFile<Array<{ databaseId?: number | string; id?: number | string }>>(ACTIVE_RUNS, []);
  const ownerStillRunning = Boolean(
    cursor.run_id &&
      activeRuns.some((row) => String(row.databaseId || row.id || "") === cursor.run_id),
  );
  if (leaseIsHeld({ cursor, nowMs, currentRunId, ownerStillRunning })) {
    writeJson("summary.json", { skipped: true, reason: "scan_lease_held", lease_run_id: cursor.run_id, lease_until: cursor.lease_until });
    writeFileSync(join(OUT, "report.md"), "# Historical ATS Monitoring\n\nScan skipped. Another monitoring lease is still held.\n");
    if (existsSync(PREV)) copyFileSync(PREV, join(OUT, "snapshots.json"));
    writeJson("scan-cursor.json", cursor);
    console.log("scan lease held");
    return;
  }

  cursor = acquireLease(cursor, currentRunId, nowIso);
  if (process.env.HISTORICAL_ATS_DAY) {
    const override = Number(process.env.HISTORICAL_ATS_DAY);
    if (Number.isInteger(override)) cursor = { ...cursor, group_index: ((override % 7) + 7) % 7 };
  }
  writeJson("scan-cursor.json", cursor);

  const dayIndex = cursor.migrated_from_day_index ?? bratislavaDayIndex();
  const limit = Number(process.env.HISTORICAL_ATS_LIMIT || 0);
  const groupSelection = remainingGroupBoards({ cursor, registry, nowMs });
  const slice = [...groupSelection.boards, ...groupSelection.retry];
  const previousErrors: Array<{ ats: string; slug: string; region: string; error?: string | null }> = existsSync(PREV_ERRORS)
    ? (JSON.parse(readFileSync(PREV_ERRORS, "utf8")) as Array<{ ats: string; slug: string; region: string; error?: string | null }>)
    : [];
  const retryKeys = new Set(
    previousErrors.filter((row) => temporaryBoardError(row.error) && row.ats !== "workable").map((row) => boardKey(row)),
  );
  const sliceKeys = new Set(slice.map((board) => boardKey(board)));
  for (const key of cursor.retry_keys) retryKeys.add(key);
  const retryBoards = registry.filter((board) => retryKeys.has(boardKey(board)) && !sliceKeys.has(boardKey(board)));
  const cycleDone = new Set(cursor.cycle_done_keys);
  const cooled = new Set(
    registry.filter((board) => {
      const key = boardKey(board);
      const stamp = cursor.last_success_at[key];
      if (!stamp) return false;
      const at = Date.parse(stamp);
      return Number.isFinite(at) && nowMs - at < BOARD_RESCAN_COOLDOWN_MS;
    }).map((board) => boardKey(board)),
  );
  let boards = boardsForScan({ registry, slice, priority: priorityQueue, retries: retryBoards }).filter((board) => {
    const key = boardKey(board);
    if (cycleDone.has(key)) return false;
    if (cooled.has(key) && !retryBoards.some((retry) => boardKey(retry) === key)) return false;
    return true;
  });
  const previousUnread = mergeUnreadBacklog(
    readJsonFile<UnreadWorkableBoard[]>(PREV_UNREAD, []),
    unreadFromPreviousErrors(previousErrors, new Date().toISOString()),
  );
  const workableSelection = selectWorkableScanBoards({
    unread: previousUnread,
    today: boards.filter((board) => board.ats === "workable"),
    registry,
    rescanLimit: WORKABLE.rescan_limit,
  });
  boards = [...boards.filter((board) => board.ats !== "workable"), ...workableSelection.boards];
  if (limit > 0) boards = boards.slice(0, limit);

  const published = await loadPublished();
  const prevSuccess: Snapshot[] = existsSync(PREV) ? (JSON.parse(readFileSync(PREV, "utf8")) as Snapshot[]) : [];
  const partial: Snapshot[] = existsSync(PREV_PARTIAL) ? (JSON.parse(readFileSync(PREV_PARTIAL, "utf8")) as Snapshot[]) : [];
  const prev: Snapshot[] = partial.length > 0 ? mergeSnapshots(prevSuccess, partial, cursor.cycle_done_keys.map((key) => {
    const [ats, slug, region] = key.split("|");
    return { ats, slug, region };
  })) : prevSuccess;
  const prevByKey = new Map(prev.map((row) => [row.key, row]));
  let workableRate: WorkableRateState = parseWorkableRateState(readJsonFile(PREV_WORKABLE_RATE, null)) || emptyWorkableRateState();
  let cursorChain = Promise.resolve();
  const persistCursor = () => writeJson("scan-cursor.json", cursor);
  const withCursor = (fn: () => void) => {
    const run = cursorChain.then(() => {
      fn();
      persistCursor();
    });
    cursorChain = run.catch(() => undefined);
    return run;
  };

  const snapshots: Snapshot[] = [];
  const changes: Array<Record<string, unknown>> = [];
  const publishCandidates: Array<Record<string, unknown>> = [];
  const held: Array<Record<string, unknown>> = [];
  const currencyReview: Array<Record<string, unknown>> = [];
  const errors: Array<Record<string, unknown>> = [];
  const boardsForActivation: Array<Record<string, unknown>> = [];
  const boardRows: Array<Record<string, unknown>> = [];

  const otherBoards = boards.filter((board) => board.ats !== "workable");
  const workableBoards = boards.filter((board) => board.ats === "workable");
  const listedWorkable = new Map<string, Awaited<ReturnType<typeof listBoard>>>();

  async function scanBoard(board: HistoricalBoard, listedArg?: Awaited<ReturnType<typeof listBoard>>) {
    const listed = listedArg || (await listBoard(board));
    const row = {
      ats: board.ats,
      slug: board.slug,
      region: board.region,
      company: board.company || board.slug,
      open_jobs: listed.jobs.length,
      error: listed.error || null,
      status: listed.status || (listed.error ? null : 200),
    };
    boardRows.push(row);
    const key = boardKey(board);
    if (listed.error) {
      errors.push(row);
      await withCursor(() => {
        if (listed.error === "http_404") cursor = markBoardDone(cursor, key, new Date().toISOString(), false);
        else if (board.ats === "workable" && (listed.error === "http_429" || listed.error === "workable_cooldown")) {
          cursor = markBoardDeferred(cursor, key, new Date().toISOString());
        } else cursor = markBoardRetry(cursor, key, new Date().toISOString());
      });
      return;
    }
    const liveKeys = new Set<string>();
    const niche = listed.jobs.filter((job) => titleNeedsBoardDetail(job.title));
    let boardHasCandidate = false;
    for (const job of niche) {
      try {
        const payload = job.needsDetail ? await loadDetail(board, job) : job.payload;
        const result = evaluateHistoricalCandidate({
          board,
          host: listed.host,
          jobId: job.id,
          payload,
          publishedApply: published.apply,
          publishedJobs: published.jobs,
        });
        const key = identityKey(result.identity);
        liveKeys.add(key);
        const snap: Snapshot = {
          key,
          ats: result.identity.ats,
          slug: result.identity.slug,
          region: result.identity.region,
          job_id: result.identity.jobId,
          ...result.snapshot,
        };
        snapshots.push(snap);
        const previous = prevByKey.get(key);
        if (!previous) {
          changes.push({ kind: "new", ...snap });
        } else if (previous.pay !== snap.pay || previous.location !== snap.location || previous.content_hash !== snap.content_hash) {
          changes.push({ kind: "changed", before: previous, after: snap });
        }
        const rec = {
          ats: result.identity.ats,
          slug: result.identity.slug,
          region: result.identity.region,
          job_id: result.identity.jobId,
          identity: key,
          title: result.candidate.title,
          company: result.candidate.company_name,
          salary_min: result.candidate.salary_amount_min,
          salary_max: result.candidate.salary_amount_max,
          salary_currency: result.candidate.salary_currency,
          location: result.candidate.location_text,
          remote: result.candidate.remote_policy,
          apply_url: result.candidate.apply_url,
          score: result.scoring.total,
          decision: result.decision.decision,
          duplicate: result.dedupe.confidence,
          blockers: result.blockers,
          read_at: new Date().toISOString(),
        };
        if (result.blockers.includes("currency_separate_review")) {
          currencyReview.push(rec);
          continue;
        }
        if (result.blockers.length > 0) {
          held.push(rec);
          continue;
        }
        const probe = result.candidate.apply_url ? await probeApplyUrl(result.candidate.apply_url) : { ok: false, dead: true, reason: "missing" };
        requestCount += 1;
        if (!probe.ok || probe.dead) {
          held.push({ ...rec, blockers: [...result.blockers, `apply_${probe.reason}`] });
          continue;
        }
        publishCandidates.push({ ...rec, apply_live: probe.reason });
        boardHasCandidate = true;
      } catch (error) {
        errors.push({
          ats: board.ats,
          slug: board.slug,
          region: board.region,
          job_id: job.id,
          error: error instanceof Error ? error.message : "detail_error",
        });
      }
    }
    for (const previous of prev) {
      if (previous.ats === board.ats && previous.slug === board.slug && previous.region === board.region && !liveKeys.has(previous.key)) {
        changes.push({ kind: "removed", ...previous });
      }
    }
    if (boardHasCandidate) {
      boardsForActivation.push({
        ats: board.ats,
        slug: board.slug,
        region: board.region,
        company: board.company || board.slug,
        candidate_count: publishCandidates.filter((item) => item.ats === board.ats && item.slug === board.slug && item.region === board.region).length,
      });
    }
    await withCursor(() => {
      cursor = markBoardDone(cursor, key, new Date().toISOString(), true);
      writeJson("slice-snapshots.json", snapshots);
      writeJson("snapshots.json", mergeSnapshots(prev, snapshots, boardRows.filter((item) => !item.error).map((item) => ({
        ats: String(item.ats),
        slug: String(item.slug),
        region: String(item.region),
      }))));
    });
  }

  await mapPool(otherBoards, OTHER.concurrency, (board) => scanBoard(board));
  const cooldownWait = workableCooldownWaitMs(workableRate, Date.now());
  const gapWait = workableGapWaitMs(workableRate, Date.now(), WORKABLE.gap_ms);
  const persistedWait = Math.max(cooldownWait, gapWait);
  let skipWorkableForCooldown = false;
  if (persistedWait > 0) {
    if (persistedWait <= WORKABLE.max_wait_ms) await sleep(persistedWait);
    else skipWorkableForCooldown = true;
  }
  const workableRun = skipWorkableForCooldown
    ? {
        read: [] as typeof workableBoards,
        failed: [] as Array<(typeof workableBoards)[number] & { error: string; status: number | "timeout" | null }>,
        deferred: workableBoards.map((board) => ({
          ats: "workable",
          slug: board.slug,
          region: board.region,
          company: (board.company || board.slug).trim() || board.slug,
          reason: "workable_cooldown" as const,
          unread_since: workableRate.cooldown_until || new Date().toISOString(),
          last_deferred_at: new Date().toISOString(),
        })),
        retryAfterValues: workableRate.retry_after ? [workableRate.retry_after] : [],
        http429: 0,
        stopped: true,
        stopReason: "retry_after_exceeds_max" as const,
      }
    : await runWorkableQueue({
    boards: workableBoards,
    previousUnread,
    config: WORKABLE,
    sleep,
    fetchBoard: async (board) => {
      let listed = await listBoard(board);
      if (!listed.error || listed.status === 404 || listed.status === 429) {
        listedWorkable.set(boardKey(board), listed);
        return { ok: !listed.error, status: listed.status ?? (listed.error ? 0 : 200), retryAfter: listed.retryAfter ?? null, error: listed.error };
      }
      for (let attempt = 0; attempt < WORKABLE.max_retries; attempt += 1) {
        const planned = plannedWorkableWaitMs({ retryAfter: listed.retryAfter ?? null, attempt, backoffMs: WORKABLE.backoff_ms });
        await sleep(planned.waitMs);
        listed = await listBoard(board);
        if (!listed.error || listed.status === 404 || listed.status === 429) break;
      }
      listedWorkable.set(boardKey(board), listed);
      return { ok: !listed.error, status: listed.status ?? (listed.error ? 0 : 200), retryAfter: listed.retryAfter ?? null, error: listed.error };
    },
  });
  for (const board of workableRun.read) {
    await scanBoard(board, listedWorkable.get(boardKey(board)));
  }
  for (const board of workableRun.failed) {
    await scanBoard(board, listedWorkable.get(boardKey(board)) || { host: "apply.workable.com", jobs: [], error: board.error, status: board.status ?? undefined });
  }
  for (const board of workableRun.deferred) {
    await scanBoard(board, { host: "apply.workable.com", jobs: [], error: board.reason, status: board.reason === "http_429" ? 429 : undefined });
  }
  const unreadBoards = mergeUnreadBacklog(workableSelection.deferredUnread, workableRun.deferred);
  const workableRequested = workableRun.read.length + workableRun.failed.length + workableRun.http429 > 0;
  if (workableRun.stopped) {
    const retryAfter = [...workableRun.retryAfterValues].reverse().find((value) => value) || null;
    workableRate = nextWorkableRateState({
      previous: workableRate,
      now: new Date().toISOString(),
      requested: workableRequested,
      cooldownUntil: cooldownUntilFromStop({
        nowMs: Date.now(),
        retryAfterHeader: retryAfter,
        fallbackMs: WORKABLE.max_wait_ms,
      }),
      stopReason: workableRun.stopReason,
      retryAfter,
    });
  } else {
    workableRate = nextWorkableRateState({
      previous: workableRate,
      now: new Date().toISOString(),
      requested: workableRequested,
      cooldownUntil: skipWorkableForCooldown ? workableRate.cooldown_until : null,
      stopReason: skipWorkableForCooldown ? workableRate.stop_reason : null,
      retryAfter: skipWorkableForCooldown ? workableRate.retry_after : null,
    });
  }
  writeJson("workable-rate-state.json", workableRate);
  writeJson("unread-boards.json", unreadBoards);

  let deriverge: Record<string, unknown> | null = null;
  const registryKeys = new Set(registry.map((board) => boardKey(board)));
  if (shouldRefreshDeriverge(new Date(), process.env.HISTORICAL_ATS_DERIVERGE === "1")) {
    deriverge = {
      ...refreshDeriverge({ current: derivergeBoards, previous: previousDeriverge, registryKeys }),
      live_fetch_errors: liveDeriverge.errors,
      added_to_registry: grown.added.filter((board) => board.source === "deriverge").map((board) => boardKey(board)),
    };
    writeJson("deriverge-refresh.json", deriverge);
  }
  writeJson("deriverge-snapshot.json", derivergeBoards);

  const scannedPriority = boardRows.map((row) => ({
    ats: String(row.ats),
    slug: String(row.slug),
    region: String(row.region),
    error: (row.error as string | null) || null,
  }));
  const nextPriority = remainingPriority(priorityQueue, scannedPriority);

  const failedKeys = new Set(boardRows.filter((row) => row.error).map((row) => boardKey({ ats: String(row.ats), slug: String(row.slug), region: String(row.region) })));
  const scannedOk = boards.filter((board) => !failedKeys.has(boardKey(board)));
  const durableSnapshots = mergeSnapshots(prev, snapshots, scannedOk);
  const previousQueue = restorePreviousScanQueue({
    previousQueue: readJsonFile(PREV_QUEUE, []),
    previousHandoffQueue: readJsonFile(PREV_HANDOFF_QUEUE, []),
    previousPublishCandidates: readJsonFile(PREV_PUBLISH_CANDIDATES, []),
  });
  const scanFinishedAt = new Date().toISOString();
  const candidateQueue: CandidateQueueRow[] = enqueueScanCandidates({
    previous: previousQueue,
    incoming: publishCandidates as Array<Record<string, unknown>>,
    scanRunId: process.env.GITHUB_RUN_ID || null,
    scanFinishedAt,
    now: scanFinishedAt,
  });
  const previousWaiting = new Set(
    previousQueue.filter((row) => row.state === "waiting" || row.state === "waiting_recheck").map((row) => row.identity),
  );
  const newCandidateIds = new Set(
    publishCandidates.map((row) => String(row.identity || "")).filter(Boolean),
  );
  const newCandidatesWaiting = candidateQueue.filter(
    (row) =>
      (row.state === "waiting" || row.state === "waiting_recheck") &&
      newCandidateIds.has(row.identity) &&
      !previousWaiting.has(row.identity),
  );

  const scannedCycleId = cursor.cycle_id;
  const scannedGroupIndex = cursor.group_index;
  const groupProcessed = groupIsProcessed(cursor, registry, Date.now());
  if (groupProcessed) {
    cursor = completeCurrentGroup(cursor, scanFinishedAt);
    cursor = advanceAfterGroup({ cursor, registry, now: scanFinishedAt });
  } else {
    cursor = { ...cursor, group_status: "in_progress" };
  }
  const completedGroups = groupProcessed
    ? (scannedGroupIndex === 6 && cursor.cycle_id !== scannedCycleId
        ? [true, true, true, true, true, true, true]
        : cursor.groups_complete)
    : cursor.groups_complete;
  cursor = releaseLease(cursor, scanFinishedAt);
  writeJson("scan-cursor.json", cursor);

  const summary = {
    started_at: new Date(started).toISOString(),
    finished_at: scanFinishedAt,
    runtime_ms: Date.now() - started,
    day_index: dayIndex,
    cycle_id: scannedCycleId,
    group_index: scannedGroupIndex,
    group_status: groupProcessed ? "complete" : "in_progress",
    next_cycle_id: cursor.cycle_id,
    next_group_index: cursor.group_index,
    groups_complete: completedGroups,
    group_done: cursor.cycle_done_keys.length,
    group_deferred: cursor.deferred_keys.length,
    deferred_boards: unreadBoards.length,
    cursor_restored_from_failure: cursorRestoredFromFailure,
    cursor_corrupt_ignored: restoredCursor.corrupt,
    cursor_missing: restoredCursor.missing && typeof previousSummary.day_index !== "number",
    cooldown_waiting: remainingGroupBoards({ cursor, registry, nowMs: Date.now() }).cooldown.length,
    registry_base: baseRegistry.length,
    registry_additions: additions.length,
    registry_boards: registry.length,
    boards_added: grown.added.length,
    priority_queued: priorityQueue.length,
    priority_remaining: nextPriority.length,
    discovery_rows: discovery.rows.length,
    discovery_error: discovery.error,
    deriverge_live_boards: liveDeriverge.boards.length,
    deriverge_live_errors: liveDeriverge.errors,
    boards_in_slice: slice.length,
    retry_boards: retryBoards.length,
    boards_scanned: boards.length,
    boards_read: boardRows.filter((row) => !row.error).length,
    errors: errors.length,
    requests: requestCount,
    status_counts: statusCounts,
    workable_read: workableRun.read.length,
    workable_http_429: workableRun.http429,
    workable_deferred: unreadBoards.length,
    workable_retry_after: workableRun.retryAfterValues,
    workable_backlog: unreadBoards.length,
    workable_oldest_unread_age_ms: oldestUnreadAgeMs(unreadBoards),
    workable_stop_reason: workableRun.stopReason,
    workable_rescan_limit: WORKABLE.rescan_limit,
    workable_max_wait_ms: WORKABLE.max_wait_ms,
    snapshots: snapshots.length,
    durable_snapshots: durableSnapshots.length,
    new_offers: changes.filter((row) => row.kind === "new").length,
    changed_offers: changes.filter((row) => row.kind === "changed").length,
    removed_offers: changes.filter((row) => row.kind === "removed").length,
    publish_candidates: publishCandidates.length,
    held: held.length,
    currency_review: currencyReview.length,
    boards_for_activation: boardsForActivation.length,
    queue_total: candidateQueue.length,
    queue_waiting: candidateQueue.filter((row) => row.state === "waiting").length,
    queue_waiting_recheck: candidateQueue.filter((row) => row.state === "waiting_recheck").length,
    new_candidates_waiting_for_handoff: newCandidatesWaiting.length,
    queue_published: candidateQueue.filter((row) => row.state === "published").length,
    queue_rejected: candidateQueue.filter((row) => row.state === "rejected").length,
    queue_duplicate: candidateQueue.filter((row) => row.state === "duplicate").length,
    workable_queue: {
      concurrency: WORKABLE.concurrency,
      gap_ms: WORKABLE.gap_ms,
      max_retries: WORKABLE.max_retries,
      backoff_ms: WORKABLE.backoff_ms,
      max_wait_ms: WORKABLE.max_wait_ms,
      rescan_limit: WORKABLE.rescan_limit,
      jitter_ratio: WORKABLE.jitter_ratio,
    },
    publish: false,
    production_write: false,
    production_activation: false,
    deriverge,
  };

  writeJson("summary.json", summary);
  writeJson("snapshots.json", durableSnapshots);
  writeJson("slice-snapshots.json", snapshots);
  writeJson("changes.json", changes);
  writeJson("publish-candidates.json", publishCandidates);
  writeJson("candidate-queue.json", candidateQueue);
  writeJson("held.json", held);
  writeJson("currency-review.json", currencyReview);
  writeJson("boards-for-activation.json", boardsForActivation);
  writeJson("errors.json", errors);
  writeJson("unread-boards.json", unreadBoards);
  writeJson("boards.json", boardRows);
  writeJson("registry.json", registry);
  writeJson("registry-additions.json", additions);
  writeJson("priority-queue.json", nextPriority);
  writeJson("registry-growth.json", {
    added: grown.added,
    discovery_error: discovery.error,
    deriverge_live_errors: liveDeriverge.errors,
    production_activation: false,
    publish: false,
  });

  const report = [
    "# Historical ATS Monitoring",
    "",
    "Read-only scanner. No publish. No production write. No AI. No Tavily.",
    "",
    `- Cycle: ${scannedCycleId}`,
    `- Group: ${scannedGroupIndex} (${groupProcessed ? "complete" : "in_progress"})`,
    `- Next group: cycle ${cursor.cycle_id} / group ${cursor.group_index}`,
    `- Groups complete: ${completedGroups.filter(Boolean).length} / 7`,
    `- Deferred Workable boards: ${unreadBoards.length}`,
    `- Day slice: ${dayIndex}`,
    `- Registry boards: ${registry.length}`,
    `- Boards added this run: ${grown.added.length}`,
    `- Priority queue remaining: ${nextPriority.length}`,
    `- Boards in slice: ${boards.length}`,
    `- Boards read: ${summary.boards_read}`,
    `- Workable boards read: ${summary.workable_read}`,
    `- Workable HTTP 429: ${summary.workable_http_429}`,
    `- Workable deferred boards: ${summary.workable_deferred}`,
    `- Workable Retry-After values: ${summary.workable_retry_after.length ? summary.workable_retry_after.map((value) => value || "missing").join(", ") : "none"}`,
    `- Workable backlog: ${summary.workable_backlog}`,
    `- Oldest unread Workable board age ms: ${summary.workable_oldest_unread_age_ms ?? "none"}`,
    `- Errors: ${errors.length}`,
    `- Requests: ${requestCount}`,
    `- Runtime ms: ${summary.runtime_ms}`,
    `- New / changed / removed: ${summary.new_offers} / ${summary.changed_offers} / ${summary.removed_offers}`,
    `- Publish candidates: ${publishCandidates.length}`,
    `- Durable queue waiting: ${candidateQueue.filter((row) => row.state === "waiting" || row.state === "waiting_recheck").length}`,
    `- New candidates waiting for handoff: ${newCandidatesWaiting.length}`,
    `- Held: ${held.length}`,
    `- Currency review: ${currencyReview.length}`,
    "",
    "## New boards added to the monitoring registry",
    "",
    "Added for monitoring only. Production activation stays off.",
    "",
    ...grown.added.map((row) => `- ${row.company || row.slug} | ${row.ats}/${row.slug}/${row.region} | ${row.source}`),
    "",
    "## New offers suitable for publishing",
    "",
    ...publishCandidates.map((row) => `- ${row.company} | ${row.title} | ${row.ats}/${row.slug}/${row.region}/${row.job_id} | ${row.salary_currency} | ${row.apply_url}`),
    "",
    "## Boards suitable for lasting activation",
    "",
    "Lasting activation needs a separate approval. Publishing a candidate does not enable the board.",
    "",
    ...boardsForActivation.map((row) => `- ${row.company} | ${row.ats}/${row.slug}/${row.region} | candidates ${row.candidate_count}`),
    "",
    "## Changed and removed offers",
    "",
    "Report-only. Existing close/sync is unchanged.",
    "",
    ...changes.filter((row) => row.kind !== "new").map((row) => `- ${row.kind} | ${row.ats}/${row.slug}/${row.region}/${row.job_id || ""}`),
    "",
  ].join("\n");
  writeFileSync(join(OUT, "report.md"), report);
  console.log(JSON.stringify(summary));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "historical scan failed");
  process.exit(1);
});
