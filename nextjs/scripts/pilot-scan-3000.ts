/**
 * Read-only 3,000-board ATS pilot. Does not write a database, publish, or call AI/Tavily.
 * Uses existing scoring, discoveryPublishGate, niche filters, and publish exclusions.
 */
import { createHash } from "crypto";
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

import { isOnNicheJob, titleNeedsBoardDetail } from "../lib/nicheScope";
import { isExcludedPublishTitle } from "../lib/publishExclusions";
import { probeApplyUrl } from "../lib/jobs/applyLinkHealth";
import type { AshbyJob } from "../lib/sourcing/connectors/ashby";
import type { LeverJob } from "../lib/sourcing/connectors/lever";
import type { WorkableJob } from "../lib/sourcing/connectors/workable";
import { prepareDecision } from "../lib/sourcing/evaluation/decision";
import { scoreCandidate } from "../lib/sourcing/evaluation/scoring";
import { normalizeAshbyRawPayload } from "../lib/sourcing/normalization/ashby";
import { normalizeGreenhouseRawPayload } from "../lib/sourcing/normalization/greenhouse";
import { normalizeLeverRawPayload } from "../lib/sourcing/normalization/lever";
import { normalizeSmartRecruitersRawPayload } from "../lib/sourcing/normalization/smartrecruiters";
import { normalizeWorkableRawPayload } from "../lib/sourcing/normalization/workable";
import { contentNicheBlocker } from "../lib/sourcing/pipeline/contentNiche";
import { discoveryMarketBlockers, payBelowBoard, payIsZero } from "../lib/sourcing/pipeline/discoveryPublishGate";
import { listingContentChanged, sourceContentHash } from "../lib/sourcing/sourceHash";

type Group = "historical" | "deriverge_growth";

type Board = {
  provider: string;
  slug: string;
  region: string;
  company?: string | null;
  country?: string | null;
  group: Group;
  status_bucket?: string | null;
  sample_reason?: string | null;
};

type Published = {
  title?: string | null;
  apply_url?: string | null;
  company_name?: string | null;
};

type PriorRelevant = {
  provider: string;
  slug: string;
  region: string;
  company?: string | null;
  id: string;
  title: string;
  location?: string | null;
  remote?: string | null;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string | null;
  apply_url?: string | null;
};

type FieldSnap = {
  provider: string;
  slug: string;
  region: string;
  group: Group | "prior_500";
  id: string;
  title: string | null;
  pay: string;
  location: string;
  content: string;
  pay_hash: string;
  location_hash: string;
  content_hash: string;
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "data/pilot-scan-3000");
const OUT = process.env.PILOT_OUT || join(ROOT, "pilot-out-3000");

const LIMITS = {
  wall_clock_ms: 3.5 * 60 * 60 * 1000,
  max_requests: 100_000,
  list_timeout_ms: 20_000,
  detail_timeout_ms: 15_000,
  concurrency: 4,
  host_gap_ms: 120,
  max_niche_per_board: 80,
  change_recheck: 80,
};

const started = Date.now();
let requestCount = 0;
const requestByHost: Record<string, number> = {};
const statusCounts: Record<string, number> = {};
const hostNext = new Map<string, number>();

function sha(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function normUrl(value?: string | null) {
  return (value || "")
    .trim()
    .toLowerCase()
    .replace(/https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function remainingMs() {
  return LIMITS.wall_clock_ms - (Date.now() - started);
}

function budgetOk() {
  return remainingMs() > 5_000 && requestCount < LIMITS.max_requests;
}

async function pace(host: string) {
  const now = Date.now();
  const next = hostNext.get(host) || 0;
  const wait = Math.max(0, next - now);
  hostNext.set(host, Math.max(now, next) + LIMITS.host_gap_ms);
  if (wait) await sleep(wait);
}

async function getJson(url: string, timeoutMs: number, retry = true): Promise<{ ok: boolean; status: number | "timeout"; json: unknown }> {
  const host = new URL(url).host;
  await pace(host);
  requestCount += 1;
  requestByHost[host] = (requestByHost[host] || 0) + 1;
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json", "User-Agent": "CareersPalSourcing/1.0" },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    statusCounts[String(res.status)] = (statusCounts[String(res.status)] || 0) + 1;
    if ((res.status === 429 || res.status >= 500) && retry) {
      await sleep(800);
      return getJson(url, timeoutMs, false);
    }
    if (!res.ok) return { ok: false, status: res.status, json: null };
    return { ok: true, status: res.status, json: await res.json() };
  } catch (error) {
    const timeout = error instanceof Error && /abort|timeout/i.test(error.message);
    statusCounts[timeout ? "timeout" : "fetch_error"] = (statusCounts[timeout ? "timeout" : "fetch_error"] || 0) + 1;
    if (retry) {
      await sleep(400);
      return getJson(url, timeoutMs, false);
    }
    return { ok: false, status: timeout ? "timeout" : 0, json: null };
  }
}

type Listed = {
  id: string;
  title: string | null;
  payload: unknown;
  needsDetail: boolean;
};

async function listBoard(board: Board): Promise<{ host: string; jobs: Listed[]; error?: string; status?: number | "timeout" }> {
  const slug = board.slug;
  if (board.provider === "greenhouse") {
    const host = "boards-api.greenhouse.io";
    const url = `https://${host}/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`;
    const res = await getJson(url, LIMITS.list_timeout_ms);
    if (!res.ok) return { host, jobs: [], error: res.status === 404 ? "http_404" : `http_${res.status}`, status: res.status };
    const jobs = (((res.json as { jobs?: Array<{ id?: number; title?: string | null }> })?.jobs || []) as Array<{
      id?: number;
      title?: string | null;
    }>)
      .filter((job) => typeof job.id === "number")
      .map((job) => ({ id: String(job.id), title: job.title || null, payload: job, needsDetail: false }));
    return { host, jobs };
  }
  if (board.provider === "ashby") {
    const host = "api.ashbyhq.com";
    const url = `https://${host}/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`;
    const res = await getJson(url, LIMITS.list_timeout_ms);
    if (!res.ok) return { host, jobs: [], error: res.status === 404 ? "http_404" : `http_${res.status}`, status: res.status };
    const jobs = (((res.json as { jobs?: AshbyJob[] })?.jobs || []) as AshbyJob[])
      .filter((job) => Boolean(job.id))
      .map((job) => ({ id: String(job.id), title: job.title || null, payload: job, needsDetail: false }));
    return { host, jobs };
  }
  if (board.provider === "lever") {
    const hosts = board.region === "eu" ? ["api.eu.lever.co", "api.lever.co"] : ["api.lever.co", "api.eu.lever.co"];
    let last: { host: string; jobs: Listed[]; error?: string; status?: number | "timeout" } = {
      host: hosts[0],
      jobs: [],
      error: "http_404",
      status: 404,
    };
    for (const host of hosts) {
      const url = `https://${host}/v0/postings/${encodeURIComponent(slug)}?mode=json`;
      const res = await getJson(url, LIMITS.list_timeout_ms);
      if (res.ok) {
        const rows = (Array.isArray(res.json) ? res.json : []) as LeverJob[];
        return {
          host,
          jobs: rows
            .filter((job) => Boolean(job.id))
            .map((job) => ({ id: String(job.id), title: job.text || null, payload: job, needsDetail: false })),
        };
      }
      last = { host, jobs: [], error: res.status === 404 ? "http_404" : `http_${res.status}`, status: res.status };
      if (res.status !== 404) return last;
    }
    return last;
  }
  if (board.provider === "workable") {
    const host = "apply.workable.com";
    const url = `https://${host}/api/v1/widget/accounts/${encodeURIComponent(slug)}?details=true`;
    const res = await getJson(url, LIMITS.list_timeout_ms);
    if (!res.ok) return { host, jobs: [], error: res.status === 404 ? "http_404" : `http_${res.status}`, status: res.status };
    const jobs = (((res.json as { jobs?: WorkableJob[] })?.jobs || []) as WorkableJob[])
      .filter((job) => Boolean(job.shortcode))
      .map((job) => ({ id: String(job.shortcode), title: job.title || null, payload: job, needsDetail: false }));
    return { host, jobs };
  }
  if (board.provider === "smartrecruiters") {
    const host = "api.smartrecruiters.com";
    const jobs: Listed[] = [];
    const seen = new Set<string>();
    let offset = 0;
    while (offset < 10_000) {
      const url = `https://${host}/v1/companies/${encodeURIComponent(slug)}/postings?limit=100&offset=${offset}`;
      const res = await getJson(url, LIMITS.list_timeout_ms);
      if (!res.ok) return { host, jobs: [], error: res.status === 404 ? "http_404" : `http_${res.status}`, status: res.status };
      const json = res.json as { totalFound?: number; content?: Array<{ id?: string; name?: string | null }> };
      const page = json.content || [];
      for (const job of page) {
        const id = String(job.id || "").trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        jobs.push({ id, title: (job.name || "").trim() || null, payload: job, needsDetail: true });
      }
      offset += page.length;
      const total = Number(json.totalFound);
      if (page.length === 0 || page.length < 100 || (Number.isFinite(total) && offset >= total)) break;
    }
    return { host, jobs };
  }
  return { host: "unknown", jobs: [], error: "unsupported_provider" };
}

async function loadDetail(board: Board, job: Listed): Promise<unknown> {
  if (board.provider === "smartrecruiters") {
    const url = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(board.slug)}/postings/${encodeURIComponent(job.id)}`;
    const res = await getJson(url, LIMITS.detail_timeout_ms);
    if (!res.ok) throw new Error(`detail_${res.status}`);
    return res.json;
  }
  if (board.provider === "greenhouse" && job.needsDetail) {
    const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.slug)}/jobs/${encodeURIComponent(job.id)}`;
    const res = await getJson(url, LIMITS.detail_timeout_ms);
    if (!res.ok) throw new Error(`detail_${res.status}`);
    return res.json;
  }
  return job.payload;
}

function sourceUrl(board: Board, host: string) {
  if (board.provider === "greenhouse") return `https://boards-api.greenhouse.io/v1/boards/${board.slug}`;
  if (board.provider === "ashby") return `https://api.ashbyhq.com/posting-api/job-board/${board.slug}`;
  if (board.provider === "lever") return `https://${host}/v0/postings/${board.slug}`;
  if (board.provider === "workable") return `https://apply.workable.com/${board.slug}/`;
  return `https://api.smartrecruiters.com/v1/companies/${board.slug}`;
}

function normalize(board: Board, host: string, id: string, payload: unknown) {
  const args = {
    sourceUrl: sourceUrl(board, host),
    externalJobId: id,
    companyName: board.company || board.slug,
    rawPayload: payload,
  };
  if (board.provider === "greenhouse") return normalizeGreenhouseRawPayload(args);
  if (board.provider === "ashby") return normalizeAshbyRawPayload(args);
  if (board.provider === "lever") return normalizeLeverRawPayload(args);
  if (board.provider === "workable") return normalizeWorkableRawPayload(args);
  return normalizeSmartRecruitersRawPayload(args);
}

function payText(c: {
  salary_amount_min?: number | null;
  salary_amount_max?: number | null;
  salary_currency?: string | null;
  salary_period?: string | null;
  salary_text_raw?: string | null;
}) {
  return [c.salary_amount_min, c.salary_amount_max, c.salary_currency, c.salary_period, c.salary_text_raw]
    .map((v) => (v == null ? "" : String(v)))
    .join("|");
}

function fieldSnap(board: Board, group: FieldSnap["group"], id: string, c: ReturnType<typeof normalize>): FieldSnap {
  const pay = payText(c);
  const location = `${c.location_text || ""}|${c.remote_policy || ""}`;
  const content = sourceContentHash({
    title: c.title,
    location: c.location_text,
    remotePolicy: c.remote_policy,
    salary: pay,
    description: c.description_clean,
  });
  return {
    provider: board.provider,
    slug: board.slug,
    region: board.region,
    group,
    id,
    title: c.title,
    pay,
    location,
    content,
    pay_hash: sha(pay),
    location_hash: sha(location),
    content_hash: content,
  };
}

function evaluate(board: Board, host: string, id: string, payload: unknown, publishedApply: Set<string>, publishedTitleCo: Set<string>) {
  const candidate = normalize(board, host, id, payload);
  const scoring = scoreCandidate({
    title: candidate.title,
    company_name: candidate.company_name,
    apply_url: candidate.apply_url,
    job_url: candidate.job_url,
    location_text: candidate.location_text,
    remote_policy: candidate.remote_policy,
    description_clean: candidate.description_clean,
    team_text:
      candidate.provenance && typeof candidate.provenance === "object"
        ? String((candidate.provenance as { team_text?: string | null }).team_text || "") || null
        : null,
    salary_present: Boolean(candidate.salary_present),
    source_type: candidate.source_type,
    source_validation_state: "allowed",
    source_enabled: true,
  });
  const decision = prepareDecision({
    score_total: scoring.total,
    reasons: scoring.reasons,
    salary_present: Boolean(candidate.salary_present),
    duplicate_confidence: "none",
  });
  const blockers: string[] = [];
  if (decision.decision !== "auto_publish_candidate") blockers.push(`decision=${decision.decision}`);
  if (scoring.total < 85) blockers.push(`score_below_min(${scoring.total}<85)`);
  if (candidate.salary_present !== true) blockers.push("salary_missing");
  if (candidate.salary_amount_min == null && candidate.salary_amount_max == null) blockers.push("salary_range_missing");
  if (!String(candidate.salary_currency || "").trim()) blockers.push("salary_currency_unconfirmed");
  if (payBelowBoard(candidate)) blockers.push("salary_below_board");
  if (payIsZero(candidate)) blockers.push("salary_zero");
  if (!Boolean(candidate.apply_url && candidate.apply_url.trim() && candidate.apply_url.trim() !== "#")) blockers.push("apply_missing");
  if (((candidate.description_clean || "").trim().length) < 280) blockers.push("description_thin");
  if (!isOnNicheJob({ title: candidate.title, category: null, description: candidate.description_clean })) blockers.push("off_niche_title");
  const content = contentNicheBlocker(candidate.title, candidate.description_clean);
  if (content) blockers.push(content);
  blockers.push(...discoveryMarketBlockers(candidate));
  if (isExcludedPublishTitle(candidate.title)) blockers.push("excluded_publish_title");
  const applyKey = normUrl(candidate.apply_url);
  const titleCo = `${(candidate.company_name || "").toLowerCase()}::${(candidate.title || "").toLowerCase()}`;
  const already = (applyKey && publishedApply.has(applyKey)) || publishedTitleCo.has(titleCo);
  return { candidate, scoring, decision, blockers, already, snap: fieldSnap(board, board.group, id, candidate) };
}

async function mapPool<T>(items: T[], limit: number, fn: (item: T, index: number) => Promise<void>) {
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      await fn(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const sample = JSON.parse(readFileSync(join(DATA, "sample.json"), "utf8")) as Board[];
  const published = JSON.parse(readFileSync(join(DATA, "published.json"), "utf8")) as Published[];
  const prior = JSON.parse(readFileSync(join(DATA, "prior-relevant.json"), "utf8")) as PriorRelevant[];
  const publishedApply = new Set(published.map((job) => normUrl(job.apply_url)).filter(Boolean));
  const publishedTitleCo = new Set(
    published.map((job) => `${(job.company_name || "").toLowerCase()}::${(job.title || "").toLowerCase()}`).filter((k) => k !== "::"),
  );

  const boardRows: Array<Record<string, unknown>> = [];
  const errors: Array<Record<string, unknown>> = [];
  const relevant: Array<Record<string, unknown>> = [];
  const nicheRows: Array<Record<string, unknown>> = [];
  const snaps: FieldSnap[] = [];
  const snapshots: Array<Record<string, unknown>> = [];
  let stoppedEarly = false;

  const smoke = process.env.PILOT_SMOKE === "1";
  const boards = smoke ? sample.slice(0, 8) : sample;

  await mapPool(boards, LIMITS.concurrency, async (board, index) => {
    if (!budgetOk()) {
      stoppedEarly = true;
      return;
    }
    const listed = await listBoard(board);
    const row: Record<string, unknown> = {
      provider: board.provider,
      slug: board.slug,
      region: board.region,
      group: board.group,
      company: board.company || board.slug,
      host: listed.host,
      open_jobs: listed.jobs.length,
      niche_titles: 0,
      evaluated: 0,
      error: listed.error || null,
      status: listed.status || (listed.error ? null : 200),
    };
    if (listed.error) {
      errors.push({ ...row, error: listed.error });
      boardRows.push(row);
      snapshots.push({
        provider: board.provider,
        slug: board.slug,
        region: board.region,
        group: board.group,
        host: listed.host,
        open_jobs: 0,
        job_ids: [],
        result: listed.error,
      });
      return;
    }
    const niche = listed.jobs.filter((job) => titleNeedsBoardDetail(job.title)).slice(0, LIMITS.max_niche_per_board);
    row.niche_titles = listed.jobs.filter((job) => titleNeedsBoardDetail(job.title)).length;
    const jobIds = listed.jobs.map((job) => job.id);
    const listHash = sha(listed.jobs.map((job) => `${job.id}|${job.title || ""}`).join("\n"));
    for (const job of niche) {
      if (!budgetOk()) {
        stoppedEarly = true;
        break;
      }
      try {
        const payload = job.needsDetail ? await loadDetail(board, job) : job.payload;
        const result = evaluate(board, listed.host, job.id, payload, publishedApply, publishedTitleCo);
        row.evaluated = Number(row.evaluated) + 1;
        snaps.push(result.snap);
        const nicheRec = {
          provider: board.provider,
          slug: board.slug,
          region: board.region,
          group: board.group,
          company: result.candidate.company_name,
          id: job.id,
          title: result.candidate.title,
          location: result.candidate.location_text,
          remote: result.candidate.remote_policy,
          salary_min: result.candidate.salary_amount_min,
          salary_max: result.candidate.salary_amount_max,
          salary_currency: result.candidate.salary_currency,
          apply_url: result.candidate.apply_url,
          score: result.scoring.total,
          decision: result.decision.decision,
          blockers: result.blockers,
          already_published: result.already,
        };
        nicheRows.push(nicheRec);
        if (result.blockers.length === 0) {
          const probe = result.candidate.apply_url ? await probeApplyUrl(result.candidate.apply_url) : { ok: false, dead: true, reason: "missing" };
          requestCount += 1;
          statusCounts["apply_probe"] = (statusCounts["apply_probe"] || 0) + 1;
          const rec = { ...nicheRec, apply_live: probe.reason, qualifying: probe.ok && !probe.dead, duplicate: result.already };
          if (rec.qualifying) relevant.push(rec);
        }
      } catch (error) {
        errors.push({
          provider: board.provider,
          slug: board.slug,
          region: board.region,
          group: board.group,
          id: job.id,
          error: error instanceof Error ? error.message : "detail_error",
        });
      }
    }
    boardRows.push(row);
    snapshots.push({
      provider: board.provider,
      slug: board.slug,
      region: board.region,
      group: board.group,
      host: listed.host,
      open_jobs: listed.jobs.length,
      job_ids: jobIds,
      list_hash: listHash,
      niche_ids: niche.map((job) => job.id),
      result: listed.jobs.length ? "ok" : "empty",
    });
    if ((index + 1) % 100 === 0) {
      console.log(`progress ${index + 1}/${boards.length} requests=${requestCount} errors=${errors.length} relevant=${relevant.length}`);
    }
  });

  // Same-ID change detection: re-read a sample of snaps plus the prior 500 relevant jobs.
  const recheckPool = snaps.filter((snap) => snap.group !== "prior_500");
  const recheck = recheckPool.slice(0, smoke ? 3 : LIMITS.change_recheck);
  const liveChanges: Array<Record<string, unknown>> = [];
  let rechecked = 0;
  let unchanged = 0;
  for (const snap of recheck) {
    if (!budgetOk()) break;
    const board: Board = {
      provider: snap.provider,
      slug: snap.slug,
      region: snap.region,
      group: snap.group === "prior_500" ? "historical" : snap.group,
    };
    try {
      const listed = await listBoard(board);
      const job = listed.jobs.find((item) => item.id === snap.id);
      if (!job) {
        liveChanges.push({ ...snap, missing_on_recheck: true });
        continue;
      }
      const payload = job.needsDetail ? await loadDetail(board, job) : job.payload;
      const candidate = normalize(board, listed.host, job.id, payload);
      const next = fieldSnap(board, snap.group, job.id, candidate);
      rechecked += 1;
      const pay_changed = next.pay_hash !== snap.pay_hash;
      const location_changed = next.location_hash !== snap.location_hash;
      const content_changed = listingContentChanged(snap.content_hash, next.content_hash);
      if (pay_changed || location_changed || content_changed) {
        liveChanges.push({
          provider: snap.provider,
          slug: snap.slug,
          id: snap.id,
          title: snap.title,
          pay_changed,
          location_changed,
          content_changed,
          before: { pay: snap.pay, location: snap.location },
          after: { pay: next.pay, location: next.location },
        });
      } else {
        unchanged += 1;
      }
    } catch (error) {
      liveChanges.push({ provider: snap.provider, slug: snap.slug, id: snap.id, error: error instanceof Error ? error.message : "recheck_error" });
    }
  }

  const priorChecks: Array<Record<string, unknown>> = [];
  for (const job of prior) {
    const board: Board = { provider: job.provider, slug: job.slug, region: job.region, group: "historical", company: job.company };
    try {
      const listed = await listBoard(board);
      const live = listed.jobs.find((item) => item.id === job.id);
      if (!live) {
        priorChecks.push({ ...job, still_listed: false });
        continue;
      }
      const payload =
        board.provider === "greenhouse" || board.provider === "smartrecruiters"
          ? await loadDetail(board, { ...live, needsDetail: true })
          : live.payload;
      const candidate = normalize(board, listed.host, live.id, payload);
      const pay_changed =
        (candidate.salary_amount_min ?? null) !== (job.salary_min ?? null) ||
        (candidate.salary_amount_max ?? null) !== (job.salary_max ?? null) ||
        String(candidate.salary_currency || "") !== String(job.salary_currency || "");
      const location_changed =
        String(candidate.location_text || "") !== String(job.location || "") ||
        String(candidate.remote_policy || "") !== String(job.remote || "");
      const title_changed = String(candidate.title || "") !== String(job.title || "");
      priorChecks.push({
        provider: job.provider,
        slug: job.slug,
        id: job.id,
        still_listed: true,
        pay_changed,
        location_changed,
        title_changed,
        live: {
          title: candidate.title,
          location: candidate.location_text,
          remote: candidate.remote_policy,
          salary_min: candidate.salary_amount_min,
          salary_max: candidate.salary_amount_max,
          salary_currency: candidate.salary_currency,
        },
      });
    } catch (error) {
      priorChecks.push({ provider: job.provider, slug: job.slug, id: job.id, error: error instanceof Error ? error.message : "prior_error" });
    }
  }

  const detectorSelfCheck = (() => {
    const base = snaps[0];
    if (!base) return { ran: false };
    const mutatedPay = sha(`${base.pay}|MUTATED`);
    const mutatedLoc = sha(`${base.location}|MUTATED`);
    const mutatedContent = sha(`${base.content}|MUTATED`);
    return {
      ran: true,
      pay_detected: mutatedPay !== base.pay_hash,
      location_detected: mutatedLoc !== base.location_hash,
      content_detected: listingContentChanged(base.content_hash, mutatedContent),
      same_id_unchanged:
        sha(base.pay) === base.pay_hash && sha(base.location) === base.location_hash && !listingContentChanged(base.content_hash, base.content_hash),
    };
  })();

  function groupSummary(group: Group) {
    const rows = boardRows.filter((row) => row.group === group);
    const groupErrors = errors.filter((row) => row.group === group && !row.id);
    const groupRelevant = relevant.filter((row) => row.group === group);
    const groupNiche = nicheRows.filter((row) => row.group === group);
    return {
      boards: rows.length,
      read: rows.filter((row) => !row.error).length,
      empty: rows.filter((row) => !row.error && Number(row.open_jobs) === 0).length,
      errors: groupErrors.length,
      open_offers: rows.reduce((sum, row) => sum + Number(row.open_jobs || 0), 0),
      niche_evaluated: groupNiche.length,
      relevant_gate: groupRelevant.length,
      relevant_new: groupRelevant.filter((row) => !row.duplicate).length,
      duplicates: groupRelevant.filter((row) => row.duplicate).length,
    };
  }

  const finished = Date.now();
  const summary = {
    started_at_utc: new Date(started).toISOString(),
    finished_at_utc: new Date(finished).toISOString(),
    runtime_ms: finished - started,
    boards_sampled: boards.length,
    boards_checked: boardRows.length,
    groups: {
      historical: groupSummary("historical"),
      deriverge_growth: groupSummary("deriverge_growth"),
    },
    relevant_new: relevant.filter((row) => !row.duplicate).length,
    duplicates: relevant.filter((row) => row.duplicate).length,
    api_requests: requestCount,
    request_by_host: requestByHost,
    status_counts: statusCounts,
    errors: errors.length,
    board_errors: errors.filter((row) => !row.id).length,
    stopped_early: stoppedEarly,
    remaining_ms: remainingMs(),
    limits: LIMITS,
    change_detection: {
      rechecked,
      unchanged,
      live_changes: liveChanges.filter((row) => row.pay_changed || row.location_changed || row.content_changed).length,
      missing_on_recheck: liveChanges.filter((row) => row.missing_on_recheck).length,
      detector_self_check: detectorSelfCheck,
      prior_500_relevant: priorChecks,
    },
    smoke,
  };

  writeFileSync(join(OUT, "summary.json"), JSON.stringify(summary, null, 2));
  writeFileSync(join(OUT, "boards.json"), JSON.stringify(boardRows, null, 2));
  writeFileSync(join(OUT, "errors.json"), JSON.stringify(errors, null, 2));
  writeFileSync(join(OUT, "relevant.json"), JSON.stringify(relevant, null, 2));
  writeFileSync(join(OUT, "niche.json"), JSON.stringify(nicheRows, null, 2));
  writeFileSync(join(OUT, "snapshots.json"), JSON.stringify(snapshots));
  writeFileSync(join(OUT, "change-detection.json"), JSON.stringify({ liveChanges, priorChecks, detectorSelfCheck, rechecked, unchanged }, null, 2));
  console.log(JSON.stringify({ runtime_ms: summary.runtime_ms, requests: requestCount, errors: errors.length, relevant_new: summary.relevant_new, groups: summary.groups, change: summary.change_detection }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "pilot failed");
  process.exit(1);
});
