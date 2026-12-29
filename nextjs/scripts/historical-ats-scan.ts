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
import { refreshDeriverge, shouldRefreshDeriverge } from "../lib/historicalAts/deriverge";
import { boardKey, identityKey } from "../lib/historicalAts/identity";
import { bratislavaDayIndex, sliceForDay } from "../lib/historicalAts/slice";
import { mergeSnapshots, temporaryBoardError } from "../lib/historicalAts/snapshots";
import { historicalMonitoringEnabled } from "../lib/historicalAts/switches";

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

const WORKABLE = {
  concurrency: 1,
  gap_ms: 1200,
  max_retries: 3,
  backoff_ms: [2000, 4000, 8000],
};
const OTHER = { concurrency: 4, gap_ms: 120 };

const started = Date.now();
let requestCount = 0;
const statusCounts: Record<string, number> = {};
const hostNext = new Map<string, number>();

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

function retryAfterMs(header: string | null) {
  if (!header) return null;
  const text = header.trim();
  if (/^\d+$/.test(text)) return Number(text) * 1000;
  const when = Date.parse(text);
  if (Number.isFinite(when)) return Math.max(0, when - Date.now());
  return null;
}

async function getJson(
  url: string,
  timeoutMs: number,
  opts: { gapMs: number; workable?: boolean },
): Promise<{ ok: boolean; status: number | "timeout"; json: unknown; retryAfter: string | null }> {
  const host = new URL(url).host;
  const attempts = opts.workable ? WORKABLE.max_retries + 1 : 2;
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
      if (opts.workable && res.status === 429) {
        const wait = retryAfterMs(retryAfter);
        await sleep(wait == null ? WORKABLE.backoff_ms[attempt] : wait);
      } else if (opts.workable) {
        await sleep(WORKABLE.backoff_ms[attempt]);
      } else {
        await sleep(800);
      }
    } catch (error) {
      const timeout = error instanceof Error && /abort|timeout/i.test(error.message);
      statusCounts[timeout ? "timeout" : "fetch_error"] = (statusCounts[timeout ? "timeout" : "fetch_error"] || 0) + 1;
      last = { ok: false, status: timeout ? "timeout" : 0, json: null, retryAfter: null };
      if (attempt >= attempts - 1) return last;
      await sleep(opts.workable ? WORKABLE.backoff_ms[attempt] : 400);
    }
  }
  return last;
}

async function listBoard(board: HistoricalBoard): Promise<{ host: string; jobs: Listed[]; error?: string; status?: number | "timeout" }> {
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
    if (!res.ok) return { host, jobs: [], error: res.status === 404 ? "http_404" : `http_${res.status}`, status: res.status };
    const jobs = (((res.json as { jobs?: Array<{ shortcode?: string; title?: string | null }> })?.jobs || []) as Array<{ shortcode?: string; title?: string | null }>)
      .filter((job) => Boolean(job.shortcode))
      .map((job) => ({ id: String(job.shortcode), title: job.title || null, payload: job, needsDetail: false }));
    return { host, jobs };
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

async function main() {
  mkdirSync(OUT, { recursive: true });
  if (!historicalMonitoringEnabled()) {
    writeJson("summary.json", { skipped: true, reason: "HISTORICAL_ATS_MONITORING is off" });
    writeFileSync(join(OUT, "report.md"), "# Historical ATS Monitoring\n\nScanner off. HISTORICAL_ATS_MONITORING is not enabled.\n");
    if (existsSync(PREV)) copyFileSync(PREV, join(OUT, "snapshots.json"));
    if (existsSync(PREV_ERRORS)) copyFileSync(PREV_ERRORS, join(OUT, "errors.json"));
    if (existsSync(PREV_DERIVERGE)) copyFileSync(PREV_DERIVERGE, join(OUT, "deriverge-snapshot.json"));
    console.log("scanner off");
    return;
  }

  const registry = JSON.parse(readFileSync(join(DATA, "registry.json"), "utf8")) as HistoricalBoard[];
  const dayIndex = process.env.HISTORICAL_ATS_DAY ? Number(process.env.HISTORICAL_ATS_DAY) : bratislavaDayIndex();
  const limit = Number(process.env.HISTORICAL_ATS_LIMIT || 0);
  let boards = sliceForDay(registry, dayIndex);
  const previousErrors: Array<{ ats: string; slug: string; region: string; error?: string | null }> = existsSync(PREV_ERRORS)
    ? (JSON.parse(readFileSync(PREV_ERRORS, "utf8")) as Array<{ ats: string; slug: string; region: string; error?: string | null }>)
    : [];
  const retryKeys = new Set(previousErrors.filter((row) => temporaryBoardError(row.error)).map((row) => boardKey(row)));
  const sliceKeys = new Set(boards.map((board) => boardKey(board)));
  const retryBoards = registry.filter((board) => retryKeys.has(boardKey(board)) && !sliceKeys.has(boardKey(board)));
  boards = [...boards, ...retryBoards];
  if (limit > 0) boards = boards.slice(0, limit);

  const published = await loadPublished();
  const prev: Snapshot[] = existsSync(PREV) ? (JSON.parse(readFileSync(PREV, "utf8")) as Snapshot[]) : [];
  const prevByKey = new Map(prev.map((row) => [row.key, row]));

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

  async function scanBoard(board: HistoricalBoard) {
    const listed = await listBoard(board);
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
    if (listed.error) {
      errors.push(row);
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
  }

  await mapPool(otherBoards, OTHER.concurrency, scanBoard);
  await mapPool(workableBoards, WORKABLE.concurrency, scanBoard);

  let deriverge: Record<string, unknown> | null = null;
  if (shouldRefreshDeriverge(new Date(), process.env.HISTORICAL_ATS_DERIVERGE === "1")) {
    const derivergeBoards = JSON.parse(readFileSync(join(DATA, "deriverge-boards.json"), "utf8")) as Array<{
      ats: string;
      slug: string;
      region: string;
      company?: string | null;
      open_jobs?: number;
    }>;
    const previousDeriverge = existsSync(PREV_DERIVERGE)
      ? (JSON.parse(readFileSync(PREV_DERIVERGE, "utf8")) as typeof derivergeBoards)
      : [];
    const registryKeys = new Set(registry.map((board) => boardKey(board)));
    deriverge = refreshDeriverge({ current: derivergeBoards, previous: previousDeriverge, registryKeys });
    writeJson("deriverge-refresh.json", deriverge);
    writeJson("deriverge-snapshot.json", derivergeBoards);
  } else if (existsSync(PREV_DERIVERGE)) {
    writeJson("deriverge-snapshot.json", JSON.parse(readFileSync(PREV_DERIVERGE, "utf8")));
  } else {
    writeJson("deriverge-snapshot.json", JSON.parse(readFileSync(join(DATA, "deriverge-boards.json"), "utf8")));
  }

  const failedKeys = new Set(boardRows.filter((row) => row.error).map((row) => boardKey({ ats: String(row.ats), slug: String(row.slug), region: String(row.region) })));
  const scannedOk = boards.filter((board) => !failedKeys.has(boardKey(board)));
  const durableSnapshots = mergeSnapshots(prev, snapshots, scannedOk);

  const summary = {
    started_at: new Date(started).toISOString(),
    finished_at: new Date().toISOString(),
    runtime_ms: Date.now() - started,
    day_index: dayIndex,
    boards_in_slice: sliceForDay(registry, dayIndex).length,
    retry_boards: retryBoards.length,
    boards_scanned: boards.length,
    boards_read: boardRows.filter((row) => !row.error).length,
    errors: errors.length,
    requests: requestCount,
    status_counts: statusCounts,
    snapshots: snapshots.length,
    durable_snapshots: durableSnapshots.length,
    new_offers: changes.filter((row) => row.kind === "new").length,
    changed_offers: changes.filter((row) => row.kind === "changed").length,
    removed_offers: changes.filter((row) => row.kind === "removed").length,
    publish_candidates: publishCandidates.length,
    held: held.length,
    currency_review: currencyReview.length,
    boards_for_activation: boardsForActivation.length,
    workable_queue: WORKABLE,
    publish: false,
    production_write: false,
    deriverge,
  };

  writeJson("summary.json", summary);
  writeJson("snapshots.json", durableSnapshots);
  writeJson("slice-snapshots.json", snapshots);
  writeJson("changes.json", changes);
  writeJson("publish-candidates.json", publishCandidates);
  writeJson("held.json", held);
  writeJson("currency-review.json", currencyReview);
  writeJson("boards-for-activation.json", boardsForActivation);
  writeJson("errors.json", errors);
  writeJson("boards.json", boardRows);

  const report = [
    "# Historical ATS Monitoring",
    "",
    "Read-only scanner. No publish. No production write. No AI. No Tavily.",
    "",
    `- Day slice: ${dayIndex}`,
    `- Boards in slice: ${boards.length}`,
    `- Boards read: ${summary.boards_read}`,
    `- Errors: ${errors.length}`,
    `- Requests: ${requestCount}`,
    `- Runtime ms: ${summary.runtime_ms}`,
    `- New / changed / removed: ${summary.new_offers} / ${summary.changed_offers} / ${summary.removed_offers}`,
    `- Publish candidates: ${publishCandidates.length}`,
    `- Held: ${held.length}`,
    `- Currency review: ${currencyReview.length}`,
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
