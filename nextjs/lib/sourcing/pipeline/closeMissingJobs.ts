import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isPaidEmployerJob,
  omitMissingJobColumns,
  sourcedPublishBlockers,
  applyUrlWouldDuplicate,
  perkSalaryRejectFromBlockers,
  type CandidateRow,
} from "./syncPublishedJobs";
import { discoveryMarketBlockers } from "./discoveryPublishGate";
import { assessBoardFetchHealth, boardHealthReason, planBoardClosures, type BoardListing } from "../boardHealth";
import { isSourcedJobOrigin } from "../origin";
import { applyUrlLooksSourcedAts, probeApplyUrl } from "../../jobs/applyLinkHealth";
import { confirmListingGone, type GoneCheck } from "../confirmGone";
import { applyUrlMatchesBoard, parseApplyAtsIdentity } from "../atsIdentity";
import { fetchAshbyJobBoard, inferAshbyBoardTokenFromUrl } from "../connectors/ashby";
import { fetchGreenhouseJobsList, inferGreenhouseBoardTokenFromUrl } from "../connectors/greenhouse";
import { fetchLeverPostings, inferLeverBoardTokenFromUrl } from "../connectors/lever";
import { inferSmartRecruitersBoardTokenFromUrl, listSmartRecruitersBoard } from "../connectors/smartrecruiters";
import { fetchWorkableJobList, inferWorkableBoardTokenFromUrl } from "../connectors/workable";
import { jobRemovalUrl, notifyIndexNow } from "../../indexNow";
import { EVENING_AUDIT_KEEP, EVENING_AUDIT_UNPUBLISH } from "./listingHolds";

/** Statuses a nightly ATS refresh may publish again. pending_review and rejected stay put. */
export const SOURCED_REOPEN_STATUSES = ["closed", "archived", "paused"] as const;

type AdminSb = SupabaseClient<any, "public", any>;

/** Status closes the card. unpublished_at is optional and missing on production PostgREST. */
async function writeSourcedJobStatus(
  sb: AdminSb,
  jobId: string,
  patch: Record<string, unknown>,
  onlyStatus: string | readonly string[],
) {
  let payload = { ...patch };
  const statuses = typeof onlyStatus === "string" ? [onlyStatus] : [...onlyStatus];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    let query = sb.from("jobs").update(payload).eq("id", jobId);
    query = statuses.length === 1 ? query.eq("status", statuses[0]) : query.in("status", statuses);
    const result = await query;
    if (!result.error) return;
    const message = result.error.message || "";
    if (payload.status === "closed" && /check constraint|status/i.test(message)) {
      payload = { ...payload, status: "paused" };
      continue;
    }
    const next = omitMissingJobColumns(payload, message);
    if (!next) throw new Error(message || "job_patch_failed");
    payload = next;
  }
  throw new Error("job_patch_failed");
}

type BoardJobRow = {
  id: string;
  status: string | null;
  origin?: string | null;
  apply_url?: string | null;
  plan_price?: number | null;
  stripe_payment_status?: string | null;
};

/** Missing jobs.origin is not an employer listing. Only a real employer signal is. */
export function boardCloseProtectsEmployer(
  job: {
    origin?: string | null;
    apply_url?: string | null;
    plan_price?: number | null;
    stripe_payment_status?: string | null;
  },
  publishStatus?: string | null,
  paymentKnown = true,
) {
  if (!paymentKnown) return true;
  if (publishStatus && publishStatus !== "auto_published" && publishStatus !== "skipped_duplicate") return true;
  if (isPaidEmployerJob(job)) return true;
  if (job.plan_price === 0 || job.stripe_payment_status === "founding") return true;
  if (job.origin && !isSourcedJobOrigin(job.origin)) return true;
  if (isSourcedJobOrigin(job.origin)) return false;
  if ((publishStatus === "auto_published" || publishStatus === "skipped_duplicate") && applyUrlLooksSourcedAts(job.apply_url)) {
    return false;
  }
  if (!publishStatus && applyUrlLooksSourcedAts(job.apply_url)) return false;
  return true;
}

async function loadJobsForBoardClose(sb: AdminSb, jobIds: string[]) {
  const jobs: BoardJobRow[] = [];
  let paymentKnown = true;
  for (let i = 0; i < jobIds.length; i += 200) {
    const slice = jobIds.slice(i, i + 200);
    const first = await sb.from("jobs").select("id,status,origin,apply_url,plan_price,stripe_payment_status").in("id", slice);
    let data = ((first.data as BoardJobRow[] | null) || []) as BoardJobRow[];
    let error = first.error as { message?: string } | null;
    if (error && /origin/i.test(error.message || "")) {
      const second = await sb.from("jobs").select("id,status,apply_url,plan_price,stripe_payment_status").in("id", slice);
      data = ((second.data as BoardJobRow[] | null) || []) as BoardJobRow[];
      error = second.error;
    }
    if (error && /plan_price|stripe_payment_status/i.test(error.message || "")) {
      paymentKnown = false;
      const third = await sb.from("jobs").select("id,status").in("id", slice);
      data = ((third.data as BoardJobRow[] | null) || []) as BoardJobRow[];
      error = third.error;
    }
    if (error) throw new Error(error.message || "jobs_load_failed");
    jobs.push(...data);
  }
  return { jobs, paymentKnown };
}

export type IngestCloseSignal = {
  sourceId: string;
  runId?: string | null;
  status?: string | null;
  fetchedCount?: number;
  detailFailures?: number;
  error?: string | null;
  externalIds?: string[];
  timedOut?: boolean;
  incomplete?: boolean;
  boardGone?: boolean;
  confirmGone?: (args: {
    applyUrl?: string | null;
    storedAtsId?: string | null;
    sourceType?: string | null;
    boardToken?: string | null;
    liveIds?: ReadonlySet<string>;
  }) => Promise<GoneCheck>;
};

async function previousSuccessFetchedCount(sb: AdminSb, sourceId: string, excludeRunId?: string | null) {
  let q = sb
    .from("sourcing_source_runs")
    .select("id,fetched_count,status")
    .eq("source_id", sourceId)
    .eq("status", "success")
    .order("finished_at", { ascending: false })
    .limit(5);
  const { data } = await q;
  const rows = (data as Array<{ id: string; fetched_count: number | null }> | null) || [];
  const hit = rows.find((row) => row.id !== excludeRunId);
  return typeof hit?.fetched_count === "number" ? hit.fetched_count : null;
}

export async function closeJobsMissingFromBoard(sb: AdminSb, ingest: IngestCloseSignal) {
  const liveIds = (ingest.externalIds || []).map((id) => String(id));
  const previous = await previousSuccessFetchedCount(sb, ingest.sourceId, ingest.runId);
  const fetchedCount = Number(ingest.fetchedCount);
  const health = assessBoardFetchHealth({
    status: ingest.status,
    fetchedCount: Number.isFinite(fetchedCount) ? fetchedCount : liveIds.length,
    previousSuccessFetchedCount: previous,
    error: ingest.error,
    timedOut: ingest.timedOut,
    incomplete: ingest.incomplete,
    liveIdCount: Array.isArray(ingest.externalIds) ? liveIds.length : 0,
    detailFailures: ingest.detailFailures,
  });
  const empty = {
    breaker: boardHealthReason(health),
    closed: 0,
    reopened: 0,
    held: 0,
    missed: 0,
    seen: 0,
    skipped: 0,
    reopenedExternalIds: [] as string[],
  };
  if (!health.ok) return empty;

  const { data: candidates, error } = await sb
    .from("sourcing_sourced_job_candidates")
    .select(
      "id,external_job_id,published_job_id,missing_board_streak,missing_board_streak_at,publish_notes,publish_status,source_type,payload_hash,apply_url,title,location_text,remote_policy,posted_at,description_clean,description_raw,salary_text_raw,salary_amount_min,salary_amount_max,salary_currency,salary_period,salary_present,sourcing_candidate_scores(score_total),sourcing_candidate_decisions(decision,blocking_reason_codes)",
    )
    .eq("source_id", ingest.sourceId)
    .not("published_job_id", "is", null);
  if (error) {
    if (/missing_board_streak/i.test(error.message || "")) {
      return { ...empty, breaker: empty.breaker || "schema_unavailable" };
    }
    throw new Error("Unable to load published candidates for close-from-board.");
  }
  const rows = (candidates as Array<{
    id: string;
    external_job_id: string;
    published_job_id: string | null;
    missing_board_streak?: number | null;
    missing_board_streak_at?: string | null;
    publish_notes?: string | null;
    publish_status?: string | null;
  } & Partial<CandidateRow>> | null) || [];
  if (rows.length === 0) return empty;

  const jobIds = rows.map((row) => row.published_job_id).filter(Boolean) as string[];
  const { jobs, paymentKnown } = await loadJobsForBoardClose(sb, jobIds);
  const jobMap = new Map(jobs.map((job) => [job.id, job]));

  const listings: BoardListing[] = [];
  for (const row of rows) {
    if (!row.published_job_id) continue;
    const job = jobMap.get(row.published_job_id);
    if (!job) continue;
    listings.push({
      candidateId: row.id,
      jobId: job.id,
      externalJobId: String(row.external_job_id),
      streak: Number(row.missing_board_streak) || 0,
      jobStatus: job.status,
      closedByBoard: /closed_from_board/i.test(row.publish_notes || ""),
      paidEmployer: boardCloseProtectsEmployer(job, row.publish_status, paymentKnown),
      lastMissAt: row.missing_board_streak_at || null,
    });
  }

  const plan = planBoardClosures({ health, liveExternalIds: liveIds, listings });
  if (plan.breaker) return { ...empty, breaker: plan.breaker };
  const skipped = listings.filter((listing) => listing.paidEmployer).length;

  const now = new Date().toISOString();
  const removedUrls: string[] = [];
  const titleByJobId = new Map(rows.map((row) => [row.published_job_id, row.title || ""]));
  let closed = 0;
  let reopened = 0;
  let held = 0;
  let missed = 0;
  let seen = 0;
  const reopenedExternalIds: string[] = [];
  const rowByCandidate = new Map(rows.map((row) => [row.id, row]));

  for (const action of plan.actions) {
    if (action.type === "wait") continue;
    if (action.type === "stamp") {
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({ missing_board_streak_at: now })
        .eq("id", action.candidateId);
      missed += 1;
      continue;
    }
    if (action.type === "close") {
      const candidate = rowByCandidate.get(action.candidateId);
      const job = jobMap.get(action.jobId);
      const confirm = ingest.confirmGone || confirmListingGone;
      const check = await confirm({
        applyUrl: candidate?.apply_url || job?.apply_url,
        storedAtsId: candidate?.external_job_id,
        sourceType: candidate?.source_type,
        liveIds: new Set(liveIds),
      });
      if (!check.close) {
        missed += 1;
        continue;
      }
      await writeSourcedJobStatus(sb, action.jobId, { status: "closed", unpublished_at: now }, "published");
      removedUrls.push(jobRemovalUrl({ id: action.jobId, title: titleByJobId.get(action.jobId) }));
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({
          missing_board_streak: action.nextStreak,
          missing_board_streak_at: now,
          publish_status: "skipped_not_eligible",
          publish_notes: "closed_from_board: missing from consecutive healthy ATS fetches.",
        })
        .eq("id", action.candidateId);
      closed += 1;
      continue;
    }
    if (action.type === "reopen") {
      const candidate = rowByCandidate.get(action.candidateId);
      const autoClosed = /closed_from_board/i.test(candidate?.publish_notes || "");
      if (!autoClosed) continue;
      if (candidate?.external_job_id) reopenedExternalIds.push(String(candidate.external_job_id));
      const blockers = candidate ? await reopenBlockers(sb, candidate, action.jobId) : ["candidate_missing"];
      if (blockers.length > 0) {
        const perkReason = perkSalaryRejectFromBlockers(blockers);
        await writeSourcedJobStatus(
          sb,
          action.jobId,
          { status: perkReason ? "rejected" : "pending_review", unpublished_at: now, last_seen_at: now },
          SOURCED_REOPEN_STATUSES,
        );
        await sb
          .from("sourcing_sourced_job_candidates")
          .update({
            missing_board_streak: 0,
            missing_board_streak_at: null,
            publish_status: "skipped_not_eligible",
            publish_notes: perkReason
              ? `rejected_on_reopen: ${perkReason}; ${blockers.join(",")}. timestamp unchanged.`
              : `held_on_reopen: ${blockers.join(",")}. timestamp unchanged.`,
            last_seen_at: now,
          })
          .eq("id", action.candidateId);
        held += 1;
        continue;
      }
      await writeSourcedJobStatus(
        sb,
        action.jobId,
        { status: "published", unpublished_at: null, last_seen_at: now },
        SOURCED_REOPEN_STATUSES,
      );
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({
          missing_board_streak: 0,
          missing_board_streak_at: null,
          publish_status: "auto_published",
          publish_notes: "Reopened after the role returned on a healthy ATS fetch. timestamp unchanged.",
          last_seen_at: now,
        })
        .eq("id", action.candidateId);
      reopened += 1;
      continue;
    }
    if (action.type === "miss") {
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({ missing_board_streak: action.nextStreak, missing_board_streak_at: now })
        .eq("id", action.candidateId);
      missed += 1;
      continue;
    }
    await sb
      .from("sourcing_sourced_job_candidates")
      .update({ missing_board_streak: 0, missing_board_streak_at: null, last_seen_at: now })
      .eq("id", action.candidateId);
    seen += 1;
  }

  if (removedUrls.length > 0) await notifyIndexNow(removedUrls);
  return { breaker: null, closed, reopened, held, missed, seen, skipped, reopenedExternalIds };
}

export function smartRecruitersPostingIdFromUrl(url: string): string | null {
  const match = (url || "").match(/smartrecruiters\.com\/[^/?#]+\/(\d{6,})/i);
  return match?.[1] || null;
}

/** A SmartRecruiters id that left the live list is gone when it is inactive or now applies through a live replacement id. */
export function smartRecruitersMissingPostingIsGone(args: {
  externalId: string;
  liveIds: ReadonlySet<string>;
  posting: { active?: boolean | null; applyUrl?: string | null } | null;
}): boolean {
  if (!args.posting) return true;
  if (args.posting.active === false) return true;
  const applyId = smartRecruitersPostingIdFromUrl(args.posting.applyUrl || "");
  return Boolean(applyId && applyId !== args.externalId && args.liveIds.has(applyId));
}

function boardTokenFromSource(source: {
  source_type?: string | null;
  ats_identifier?: string | null;
  normalized_url?: string | null;
} | null) {
  const sourceType = String(source?.source_type || "").toLowerCase();
  const sourceUrl = String(source?.normalized_url || "");
  const storedToken = String(source?.ats_identifier || "").trim();
  return (
    storedToken ||
    (sourceType === "smartrecruiters" ? inferSmartRecruitersBoardTokenFromUrl(sourceUrl) : "") ||
    (sourceType === "greenhouse" ? inferGreenhouseBoardTokenFromUrl(sourceUrl) : "") ||
    (sourceType === "lever" ? inferLeverBoardTokenFromUrl(sourceUrl) : "") ||
    (sourceType === "ashby" ? inferAshbyBoardTokenFromUrl(sourceUrl) : "") ||
    (sourceType === "workable" ? inferWorkableBoardTokenFromUrl(sourceUrl) : "") ||
    ""
  );
}

async function closePublishedIfConfirmed(
  sb: AdminSb,
  args: {
    job: BoardJobRow & { title?: string | null };
    candidateId?: string | null;
    applyUrl?: string | null;
    storedAtsId?: string | null;
    sourceType?: string | null;
    boardToken?: string | null;
    liveIds?: ReadonlySet<string>;
    confirmGone?: IngestCloseSignal["confirmGone"];
    note: string;
  },
) {
  const confirm = args.confirmGone || confirmListingGone;
  const check = await confirm({
    applyUrl: args.applyUrl || args.job.apply_url,
    storedAtsId: args.storedAtsId,
    sourceType: args.sourceType,
    boardToken: args.boardToken,
    liveIds: args.liveIds,
  });
  if (!check.close) return false;
  const now = new Date().toISOString();
  await writeSourcedJobStatus(sb, args.job.id, { status: "closed", unpublished_at: now }, "published");
  if (args.candidateId) {
    await sb
      .from("sourcing_sourced_job_candidates")
      .update({
        publish_status: "skipped_not_eligible",
        publish_notes: args.note,
      })
      .eq("id", args.candidateId);
  } else {
    await sb
      .from("sourcing_sourced_job_candidates")
      .update({
        publish_status: "skipped_not_eligible",
        publish_notes: args.note,
      })
      .eq("published_job_id", args.job.id);
  }
  await notifyIndexNow([jobRemovalUrl({ id: args.job.id, title: args.job.title })]);
  return true;
}

/** A published role whose original page is gone is closed on the next healthy ingest. */
export async function closeConfirmedGoneJobs(sb: AdminSb, ingest: IngestCloseSignal) {
  const empty = { closed: 0 };
  if ((ingest.status || "") !== "success" || ingest.incomplete) return empty;
  const liveIds = new Set((ingest.externalIds || []).map((id) => String(id)));
  if (liveIds.size === 0 && !ingest.boardGone) return empty;

  const { data: source } = await sb
    .from("sourcing_sources")
    .select("id,source_type,ats_identifier,normalized_url")
    .eq("id", ingest.sourceId)
    .maybeSingle();
  const sourceRow = source as {
    source_type?: string | null;
    ats_identifier?: string | null;
    normalized_url?: string | null;
  } | null;
  const sourceType = String(sourceRow?.source_type || "").toLowerCase();
  const boardToken = boardTokenFromSource(sourceRow);

  const { data: candidates, error } = await sb
    .from("sourcing_sourced_job_candidates")
    .select("id,external_job_id,published_job_id,apply_url,title,publish_status")
    .eq("source_id", ingest.sourceId)
    .not("published_job_id", "is", null);
  if (error) throw new Error("Unable to load published candidates for confirmed-gone close.");
  const rows = (candidates as Array<{
    id: string;
    external_job_id: string;
    published_job_id: string | null;
    apply_url: string | null;
    title: string | null;
    publish_status?: string | null;
  }> | null) || [];

  let closed = 0;
  for (const row of rows) {
    if (!row.published_job_id) continue;
    if (liveIds.has(String(row.external_job_id))) continue;
    const { data: job } = await sb
      .from("jobs")
      .select("id,status,origin,apply_url,plan_price,stripe_payment_status,title")
      .eq("id", row.published_job_id)
      .maybeSingle();
    const jobRow = job as (BoardJobRow & { title?: string | null }) | null;
    if (!jobRow?.id || jobRow.status !== "published") continue;
    if (boardCloseProtectsEmployer(jobRow, row.publish_status)) continue;
    const didClose = await closePublishedIfConfirmed(sb, {
      job: jobRow,
      candidateId: row.id,
      applyUrl: row.apply_url || jobRow.apply_url,
      storedAtsId: row.external_job_id,
      sourceType: sourceType,
      boardToken,
      liveIds: ingest.boardGone ? undefined : liveIds,
      confirmGone: ingest.confirmGone,
      note: "closed_from_board: ATS id, stored apply URL, and original posting confirmed gone.",
    });
    if (didClose) closed += 1;
  }
  return { closed };
}

async function loadPublishedJobIdsWithCandidates(sb: AdminSb) {
  const ids = new Set<string>();
  for (let from = 0; from < 8000; from += 1000) {
    const { data, error } = await sb
      .from("sourcing_sourced_job_candidates")
      .select("published_job_id")
      .not("published_job_id", "is", null)
      .range(from, from + 999);
    if (error) throw new Error(error.message || "candidate_job_ids_failed");
    const rows = (data as Array<{ published_job_id: string | null }> | null) || [];
    for (const row of rows) {
      if (row.published_job_id) ids.add(row.published_job_id);
    }
    if (rows.length < 1000) break;
  }
  return ids;
}

/** Published sourced cards with no candidate link still close when the stored original is confirmed gone. */
export async function closeUnlinkedConfirmedGoneJobs(
  sb: AdminSb,
  ingests: IngestCloseSignal[],
) {
  const empty = { closed: 0 };
  const healthy = ingests.filter((ingest) => (ingest.status || "") === "success" && !ingest.incomplete);
  if (healthy.length === 0) return empty;

  const { data: sources, error: sourceError } = await sb
    .from("sourcing_sources")
    .select("id,source_type,ats_identifier,normalized_url,company_id");
  if (sourceError) throw new Error(sourceError.message || "sources_load_failed");
  const sourceRows = (sources as Array<{
    id: string;
    source_type: string | null;
    ats_identifier: string | null;
    normalized_url: string | null;
    company_id?: string | null;
  }> | null) || [];
  const sourceById = new Map(sourceRows.map((row) => [row.id, row]));
  const ingestBySource = new Map(healthy.map((ingest) => [ingest.sourceId, ingest]));

  const linked = await loadPublishedJobIdsWithCandidates(sb);
  const jobs: Array<BoardJobRow & { title?: string | null; company_id?: string | null }> = [];
  for (let from = 0; from < 8000; from += 1000) {
    const { data, error } = await sb
      .from("jobs")
      .select("id,status,origin,apply_url,plan_price,stripe_payment_status,title,company_id")
      .eq("status", "published")
      .range(from, from + 999);
    if (error) throw new Error(error.message || "unlinked_jobs_load_failed");
    const rows = (data as Array<BoardJobRow & { title?: string | null; company_id?: string | null }> | null) || [];
    jobs.push(...rows);
    if (rows.length < 1000) break;
  }

  let closed = 0;
  for (const job of jobs) {
    if (linked.has(job.id) || job.status !== "published") continue;
    if (boardCloseProtectsEmployer(job, null)) continue;
    const identity = parseApplyAtsIdentity(job.apply_url, { provider: job.origin });
    if (!identity) continue;
    const source = sourceRows.find((row) => {
      const token = boardTokenFromSource(row);
      if (identity.token && applyUrlMatchesBoard(identity, String(row.source_type || ""), token)) return true;
      if (!identity.token && job.company_id && row.company_id === job.company_id) {
        return String(row.source_type || "").toLowerCase() === identity.provider || String(row.source_type || "").toLowerCase() === "sourced";
      }
      return false;
    });
    if (!source) continue;
    const ingest = ingestBySource.get(source.id);
    if (!ingest && sourceById.get(source.id)) {
      // Disabled or not ingested this run: handled by closeDisabledSourcePublishedJobs.
      continue;
    }
    if (!ingest) continue;
    const liveIds = new Set((ingest.externalIds || []).map((id) => String(id)));
    if (liveIds.size === 0) continue;
    const didClose = await closePublishedIfConfirmed(sb, {
      job,
      applyUrl: job.apply_url,
      storedAtsId: identity.jobId,
      sourceType: source.source_type,
      boardToken: boardTokenFromSource(source),
      liveIds,
      confirmGone: ingest.confirmGone,
      note: "closed_from_board: unlinked listing ATS id, stored apply URL, and original posting confirmed gone.",
    });
    if (didClose) closed += 1;
  }
  return { closed };
}

async function fetchBoardLiveIds(sourceType: string, token: string): Promise<string[]> {
  if (sourceType === "ashby") return (await fetchAshbyJobBoard(token)).map((job) => String(job.id || "")).filter(Boolean);
  if (sourceType === "lever") return (await fetchLeverPostings(token)).map((job) => String(job.id || "")).filter(Boolean);
  if (sourceType === "smartrecruiters") return (await listSmartRecruitersBoard(token)).map((job) => job.id);
  if (sourceType === "workable") return (await fetchWorkableJobList(token)).map((job) => String(job.shortcode || "")).filter(Boolean);
  return (await fetchGreenhouseJobsList(token)).map((job) => String(job.id));
}

function boardFetchGone(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  return /\((404|410)\)/.test(message);
}

function boardFetchTemporary(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  return /\b(429|500|502|503|504|timeout|aborted|etimedout|econnreset|fetch failed|rate limit)\b/i.test(message) || !boardFetchGone(error);
}

export type DisabledCloseSource = {
  id: string;
  source_type: string | null;
  ats_identifier: string | null;
  normalized_url: string | null;
  enabled?: boolean | null;
};

export type CloseDisabledOptions = {
  skipSourceIds?: readonly string[];
  deadline?: number | null;
  fetchLiveIds?: (sourceType: string, token: string) => Promise<string[]>;
  onSourceDone?: (sourceId: string, closed: number) => Promise<void> | void;
};

export type CloseDisabledResult = {
  closed: number;
  processedSourceIds: string[];
  remainingSourceIds: string[];
  deferredSourceIds: string[];
  stopped: boolean;
};

/** Disabled sources are skipped by ingest. Still confirm published leftovers on the existing pipeline. */
export async function closeDisabledSourcePublishedJobs(sb: AdminSb, args?: CloseDisabledOptions): Promise<CloseDisabledResult> {
  const { data: sources, error } = await sb
    .from("sourcing_sources")
    .select("id,source_type,ats_identifier,normalized_url,enabled")
    .eq("enabled", false);
  if (error) throw new Error(error.message || "disabled_sources_load_failed");
  const rows = (sources as DisabledCloseSource[] | null) || [];
  const skip = new Set((args?.skipSourceIds || []).map((id) => String(id)));
  const fetchLiveIds = args?.fetchLiveIds || fetchBoardLiveIds;

  let closed = 0;
  const processedSourceIds: string[] = [];
  const remainingSourceIds: string[] = [];
  const deferredSourceIds: string[] = [];
  let stopped = false;

  for (const source of rows) {
    if (skip.has(source.id)) {
      processedSourceIds.push(source.id);
      continue;
    }
    if (typeof args?.deadline === "number" && Date.now() >= args.deadline) {
      stopped = true;
      remainingSourceIds.push(source.id);
      continue;
    }
    const { data: published } = await sb
      .from("sourcing_sourced_job_candidates")
      .select("id,published_job_id")
      .eq("source_id", source.id)
      .not("published_job_id", "is", null)
      .limit(1);
    if (!published || published.length === 0) {
      processedSourceIds.push(source.id);
      if (args?.onSourceDone) await args.onSourceDone(source.id, 0);
      continue;
    }
    const token = boardTokenFromSource(source);
    const sourceType = String(source.source_type || "").toLowerCase();
    if (!token) {
      processedSourceIds.push(source.id);
      if (args?.onSourceDone) await args.onSourceDone(source.id, 0);
      continue;
    }
    try {
      const liveIds = await fetchLiveIds(sourceType, token);
      if (liveIds.length === 0) {
        processedSourceIds.push(source.id);
        if (args?.onSourceDone) await args.onSourceDone(source.id, 0);
        continue;
      }
      const result = await closeConfirmedGoneJobs(sb, {
        sourceId: source.id,
        status: "success",
        fetchedCount: liveIds.length,
        externalIds: liveIds,
      });
      closed += result.closed;
      processedSourceIds.push(source.id);
      if (args?.onSourceDone) await args.onSourceDone(source.id, result.closed);
    } catch (fetchError) {
      if (boardFetchTemporary(fetchError) && !boardFetchGone(fetchError)) {
        deferredSourceIds.push(source.id);
        continue;
      }
      if (!boardFetchGone(fetchError)) {
        deferredSourceIds.push(source.id);
        continue;
      }
      const result = await closeConfirmedGoneJobs(sb, {
        sourceId: source.id,
        status: "success",
        fetchedCount: 0,
        externalIds: [],
        boardGone: true,
      });
      closed += result.closed;
      processedSourceIds.push(source.id);
      if (args?.onSourceDone) await args.onSourceDone(source.id, result.closed);
    }
  }
  if (stopped) {
    for (const source of rows) {
      if (!processedSourceIds.includes(source.id) && !remainingSourceIds.includes(source.id) && !deferredSourceIds.includes(source.id)) {
        remainingSourceIds.push(source.id);
      }
    }
  }
  return { closed, processedSourceIds, remainingSourceIds, deferredSourceIds, stopped };
}

/** Same status write as a freshness hold. A published sourced card becomes pending review and leaves the public URL. */
export async function unpublishSourcedListing(sb: AdminSb, jobId: string, note: string) {
  const { data: job } = await sb
    .from("jobs")
    .select("id,title,status,origin,apply_url,plan_price,stripe_payment_status")
    .eq("id", jobId)
    .maybeSingle();
  const jobRow = job as (BoardJobRow & { title?: string | null }) | null;
  if (!jobRow?.id || jobRow.status !== "published") return false;
  if (boardCloseProtectsEmployer(jobRow, "auto_published")) return false;
  const now = new Date().toISOString();
  await writeSourcedJobStatus(sb, jobRow.id, { status: "pending_review", unpublished_at: now }, "published");
  await sb
    .from("sourcing_sourced_job_candidates")
    .update({
      publish_status: "skipped_not_eligible",
      publish_notes: note,
    })
    .eq("published_job_id", jobRow.id);
  await notifyIndexNow([jobRemovalUrl({ id: jobRow.id, title: jobRow.title })]);
  return true;
}

/** The freshness sync can hide a keeper when the posting no longer meets the auto-publish score. Put it back. */
async function republishEveningAuditKeeper(sb: AdminSb, jobId: string) {
  const { data: job } = await sb
    .from("jobs")
    .select("id,status,origin,apply_url,plan_price,stripe_payment_status")
    .eq("id", jobId)
    .maybeSingle();
  const jobRow = job as BoardJobRow | null;
  if (!jobRow?.id || jobRow.status === "published") return false;
  if (jobRow.status !== "pending_review" && jobRow.status !== "closed" && jobRow.status !== "paused") return false;
  if (boardCloseProtectsEmployer(jobRow, "auto_published")) return false;
  await writeSourcedJobStatus(sb, jobRow.id, { status: "published" }, jobRow.status);
  await sb
    .from("sourcing_sourced_job_candidates")
    .update({
      publish_status: "auto_published",
      publish_notes: "Kept by the evening audit.",
    })
    .eq("published_job_id", jobRow.id);
  return true;
}

/** Hide the approved evening-audit cards. Tiberius and the named newer sources stay public. */
export async function applyEveningAuditHolds(sb: AdminSb) {
  let held = 0;
  for (const item of EVENING_AUDIT_UNPUBLISH) {
    if (await unpublishSourcedListing(sb, item.jobId, item.note)) held += 1;
  }
  let restored = 0;
  for (const jobId of EVENING_AUDIT_KEEP) {
    if (await republishEveningAuditKeeper(sb, jobId)) restored += 1;
  }
  return { held, restored };
}

async function reopenBlockers(sb: AdminSb, candidate: Partial<CandidateRow> & { id: string }, jobId: string) {
  const scoreTotal = Number(candidate.sourcing_candidate_scores?.score_total ?? 0);
  const decision = candidate.sourcing_candidate_decisions?.decision || null;
  const blockers = sourcedPublishBlockers(candidate as CandidateRow, scoreTotal, decision);
  for (const reason of discoveryMarketBlockers(candidate)) {
    if (!blockers.includes(reason)) blockers.push(reason);
  }
  const applyUrl = (candidate.apply_url || "").trim();
  const { data: job } = await sb.from("jobs").select("id,apply_url").eq("id", jobId).maybeSingle();
  const currentApply = ((job as { apply_url?: string | null } | null)?.apply_url || "").trim();
  if (applyUrl && applyUrl !== currentApply) {
    const { data: other } = await sb.from("jobs").select("id").eq("apply_url", applyUrl).neq("id", jobId).maybeSingle();
    if (applyUrlWouldDuplicate(applyUrl, currentApply, Boolean((other as { id?: string } | null)?.id))) {
      blockers.push("duplicate_apply_url");
    }
  }
  if (applyUrl && applyUrl !== "#") {
    const probe = await probeApplyUrl(applyUrl);
    if (probe.dead) blockers.push(`apply_dead:${probe.reason}`);
  }
  return blockers;
}
