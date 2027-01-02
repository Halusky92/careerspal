import type { SupabaseClient } from "@supabase/supabase-js";

import { fetchGreenhouseJobDetail, fetchGreenhouseJobsList, inferGreenhouseBoardTokenFromUrl, sha256Json } from "../connectors/greenhouse";
import { failureHttpSummary, shouldResumeAfterError } from "../connectors/atsHttp";
import { countPublishOutcomes, forEachBatch, shouldReopenUnpublishedCandidate, sliceExpired } from "./slice";
import { buildRefreshCursor, continuePendingIds, parseRefreshCursor, type RefreshCursor } from "./refreshCursor";
import { normalizeGreenhouseRawPayload } from "../normalization/greenhouse";
import { normalizeAshbyRawPayload } from "../normalization/ashby";
import { normalizeLeverRawPayload } from "../normalization/lever";
import { normalizeSmartRecruitersRawPayload } from "../normalization/smartrecruiters";
import { normalizeWorkableRawPayload } from "../normalization/workable";
import { scoreCandidate } from "../evaluation/scoring";
import { dedupeAgainst, type CandidateForDedupe } from "../evaluation/dedupe";
import { prepareDecision } from "../evaluation/decision";
import { getSourcingAutoPublishMinScore, getSourcingAutoPublishSupportedSourceTypes, PUBLIC_ATS_SOURCE_TYPES } from "../config";
import { stripHtmlToText } from "../normalization/text";
import { formatSourcedDescription } from "../normalization/description";
import { detectEmploymentType } from "../normalization/employmentType";
import { employmentTypeFromProvenance, employmentTypesConflict } from "../normalization/atsEmployment";
import { detectNotionSignal } from "../signals/notion";
import { createCompanySlug } from "../../jobs";
import { enrichCompanyFromWebsite } from "../../companyEnrichment";
import { isAtsHostname, isNotCompanyWebsiteHost, isWeakCompanyLogo, publicLogoUrlForWebsite, soleCompanyWebsiteFromText } from "../../companyLogoUrl";
import { fetchPublicBoardLogo } from "../boardLogo";
import { fetchAshbyBoardBrand, type AshbyBoardBrand } from "../ashbyBrand";
import { inferAshbyBoardTokenFromUrl } from "../connectors/ashby";
import { isOnNicheJob, titleNeedsBoardDetail } from "../../nicheScope";
import { contentNicheBlocker } from "./contentNiche";
import { probeApplyUrl } from "../../jobs/applyLinkHealth";
import { confirmListingGone } from "../confirmGone";
import { salaryTextForSourced } from "../../formatSalary";
import { sourcingMayOverwrite } from "../../jobDuplicate";
import { listingContentChanged } from "../sourceHash";
import { buildSourcedJobContentPatch } from "./syncPublishedJobs";
import { mentionedPostingTools } from "../../postingTools";
import { isBoilerplateDescription, isForeignCompanyBlurb } from "../../companyBoard";
import { inferWorkMode } from "../../workMode";
import { perkSalaryRejectReason } from "../normalization/salary";
import { discoveryMarketBlockers, payBelowBoard, payIsZero } from "./discoveryPublishGate";
import { isRawAtsSlug } from "../discovery/boardName";
import { resolveCategoryHub } from "../../categories";
import { upsertRawJobsByHash } from "./rawIngest";
import { idsToFetch, loadKnownExternalIds, loadPublishedExternalIds, rawRowNeedsNormalize } from "./newJobIds";
import { currentQualificationRulesId } from "../qualificationRules";
import {
  recordVerifiedLastSeen,
  stampQualificationRulesId,
  verifiedSighting,
} from "./hashSkip";
import { sourcedOriginFromSourceType } from "../origin";

type AdminSb = SupabaseClient<any, "public", any>;

type SourceRow = {
  id: string;
  base_url: string;
  normalized_url: string;
  ats_identifier: string | null;
};

function resumeLater(message: string, madeProgress: boolean) {
  return shouldResumeAfterError(message, madeProgress);
}

async function loadResumeCursor(sb: AdminSb, sourceId: string, currentRunId: string | null): Promise<RefreshCursor | null> {
  const { data } = await sb
    .from("sourcing_source_runs")
    .select("id,status,http_summary,finished_at")
    .eq("source_id", sourceId)
    .order("started_at", { ascending: false })
    .limit(5);
  const rows =
    (data as Array<{ id?: string; status?: string; http_summary?: unknown; finished_at?: string | null }> | null) || [];
  const previous = rows.find((row) => row.id !== currentRunId && Boolean(row.finished_at));
  if (!previous || previous.status !== "partial") return null;
  return parseRefreshCursor(previous.http_summary);
}

export async function ingestGreenhouseRawJobs(
  sb: AdminSb,
  args: { sourceId?: string | null; deadline?: number | null; refreshExternalIds?: readonly string[] },
) {
  const sourceId = (args.sourceId || "").trim() || null;

  let query = sb
    .from("sourcing_sources")
    .select("id,base_url,normalized_url,ats_identifier")
    .eq("source_type", "greenhouse")
    .eq("validation_state", "allowed")
    .eq("enabled", true);

  if (sourceId) query = query.eq("id", sourceId);

  const { data: sources, error: srcErr } = await query.order("created_at", { ascending: false });
  if (srcErr) throw new Error("Unable to load sources.");

  const results: any[] = [];
  for (const s of (sources as SourceRow[] | null) || []) {
    const startedAt = new Date().toISOString();
    const { data: runRow } = await sb
      .from("sourcing_source_runs")
      .insert({
        source_id: s.id,
        status: "partial",
        started_at: startedAt,
        fetched_count: 0,
        new_raw_count: 0,
        new_candidates_count: 0,
        inserted_count: 0,
        skipped_count: 0,
      })
      .select("id")
      .single();

    const runId = (runRow?.id as string | undefined) || null;

    const boardToken =
      (s.ats_identifier || "").trim().toLowerCase() || inferGreenhouseBoardTokenFromUrl(s.normalized_url) || null;

    if (!boardToken) {
      if (runId) {
        await sb
          .from("sourcing_source_runs")
          .update({
            status: "failed",
            finished_at: new Date().toISOString(),
            error_summary: "Missing Greenhouse board token (ats_identifier).",
          })
          .eq("id", runId);
      }
      results.push({ sourceId: s.id, runId, status: "failed", error: "Missing board token.", fetchedCount: 0, externalIds: [] });
      continue;
    }

    let listedCount = 0;
    let insertedCount = 0;
    let skippedCount = 0;
    let processedIds: string[] = [];
    let pendingIds: string[] = [];
    try {
      const list = await fetchGreenhouseJobsList(boardToken);
      listedCount = list.length;
      const known = await loadKnownExternalIds(sb, s.id);
      const published = await loadPublishedExternalIds(sb, s.id);
      const resumeCursor = await loadResumeCursor(sb, s.id, runId);
      const forced = new Set((args.refreshExternalIds || []).map((id) => id.trim()).filter(Boolean));
      // Greenhouse list updated_at is not a content hash, and the list has no description or pay.
      // Published Greenhouse roles always fetch detail. Hash skip still avoids reparse after that fetch.
      const refresh = new Set([...forced, ...published]);
      const freshIds = idsToFetch(list.map((job) => String(job.id)), known, refresh);
      pendingIds = resumeCursor?.ingestDone ? [] : continuePendingIds(freshIds, resumeCursor);
      const pendingSet = new Set(pendingIds);
      const fresh = list.filter((job) => pendingSet.has(String(job.id)) && titleNeedsBoardDetail(job.title));
      const fetchedAt = new Date().toISOString();
      let detailFailures = 0;
      let insertAttempted = 0;
      processedIds = [...(resumeCursor?.processedIds || [])];
      const batch = await forEachBatch(fresh, 4, args.deadline, async (jobs) => {
        const detailed = await Promise.all(
          jobs.map(async (job) => {
            try {
              const detail = await fetchGreenhouseJobDetail(boardToken, job.id);
              return { job, detail, ok: true as const };
            } catch {
              return { job, detail: null, ok: false as const };
            }
          }),
        );
        detailFailures += detailed.filter((item) => !item.ok).length;
        const rows = detailed
          .filter((item) => item.ok)
          .map((item) => ({
            source_id: s.id,
            source_run_id: runId,
            source_type: "greenhouse",
            source_url: s.normalized_url,
            external_job_id: String(item.job.id),
            job_url: (item.job.absolute_url || null) as string | null,
            title: (item.job.title || null) as string | null,
            raw_payload: item.detail,
            payload_hash: sha256Json(item.detail),
            fetched_at: fetchedAt,
          }));
        insertAttempted += rows.length;
        for (const item of detailed) {
          if (item.ok) processedIds.push(String(item.job.id));
        }
        if (rows.length === 0) return;
        const hashWrite = await upsertRawJobsByHash(sb, rows);
        insertedCount += hashWrite.inserted + hashWrite.updated;
        skippedCount += hashWrite.unchanged;
      });
      const fetchedCount = list.length;
      const remainingIds = fresh.map((job) => String(job.id)).filter((id) => !processedIds.includes(id));
      const cursor = buildRefreshCursor({
        listedCount: fetchedCount,
        processedIds,
        pendingIds: remainingIds,
        normalizeOffset: resumeCursor?.normalizeOffset || 0,
        ingestDone: !batch.stopped && remainingIds.length === 0,
      });
      const status = batch.stopped || remainingIds.length > 0 ? "partial" : "success";
      const finishedAt = new Date().toISOString();

      if (runId) {
        await sb
          .from("sourcing_source_runs")
          .update({
            status,
            finished_at: finishedAt,
            fetched_count: fetchedCount,
            new_raw_count: insertedCount,
            inserted_count: insertedCount,
            skipped_count: skippedCount,
            error_summary: status === "partial"
              ? "Stopped before the time limit. The next slice resumes this board."
              : detailFailures > 0
                ? `Detail fetch failures: ${detailFailures}`
                : null,
            http_summary: {
              boardToken,
              fetchedCount,
              insertAttempted,
              insertedCount,
              skippedCount,
              detailFailures,
              cursor,
            },
          })
          .eq("id", runId);
      }

      results.push({
        sourceId: s.id,
        runId,
        status,
        fetchedCount,
        insertedCount,
        skippedCount,
        detailFailures,
        incomplete: batch.stopped || remainingIds.length > 0,
        skippedUnchanged: 0,
        externalIds: list.map((job) => String(job.id)),
      });
    } catch (e) {
      const finishedAt = new Date().toISOString();
      const msg = e instanceof Error ? e.message : "Greenhouse run failed";
      const madeProgress = listedCount > 0 || insertedCount > 0 || skippedCount > 0;
      const retry = resumeLater(msg, madeProgress);
      if (!retry && (/\(404\)/.test(msg) || msg.includes("Missing board token"))) {
        await sb.from("sourcing_sources").update({ enabled: false }).eq("id", s.id);
      }
      if (runId) {
        await sb
          .from("sourcing_source_runs")
          .update({
            status: retry ? "partial" : "failed",
            finished_at: finishedAt,
            fetched_count: listedCount,
            inserted_count: insertedCount,
            skipped_count: skippedCount,
            error_summary: retry ? "Stopped before the time limit. The next slice resumes this board." : msg,
            http_summary: retry
              ? {
                  fetchedCount: listedCount,
                  insertedCount,
                  skippedCount,
                  cursor: buildRefreshCursor({
                    listedCount: listedCount,
                    processedIds,
                    pendingIds: pendingIds.filter((id) => !processedIds.includes(id)),
                    ingestDone: false,
                  }),
                }
              : failureHttpSummary(e),
          })
          .eq("id", runId);
      }
      results.push({
        sourceId: s.id,
        runId,
        status: retry ? "partial" : "failed",
        error: msg,
        fetchedCount: listedCount,
        externalIds: [],
        incomplete: retry,
      });
    }
  }

  return { ran: results.length, results };
}

type RawRow = {
  id: string;
  source_id: string;
  source_run_id: string | null;
  source_type: string;
  source_url: string;
  external_job_id: string;
  job_url: string | null;
  title: string | null;
  raw_payload: unknown;
  payload_hash: string | null;
};

export async function normalizeGreenhouseRawJobsToCandidates(
  sb: AdminSb,
  args: {
    sourceId?: string | null;
    runId?: string | null;
    limit?: number;
    deadline?: number | null;
    scanLimit?: number;
    reparseExternalIds?: readonly string[];
    startOffset?: number;
    boardPartial?: boolean;
    returnedExternalIds?: readonly string[];
    verifiedExternalIds?: readonly string[];
    forceRequalify?: boolean;
  },
) {
  const sourceId = (args.sourceId || "").trim();
  const runId = (args.runId || "").trim();
  const limit = Math.min(500, Math.max(1, Number(args.limit) || 200));
  const scanLimit = Math.min(4000, Math.max(limit, Number(args.scanLimit) || limit));
  const pageSize = 200;

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let stopped = false;
  let writes = 0;
  let processed = 0;
  let exhausted = false;
  const errors: Array<{ rawId: string; error: string }> = [];
  let offset = Math.max(0, Number(args.startOffset) || 0);
  let pageProcessed = 0;
  const reparse = new Set((args.reparseExternalIds || []).map((id) => id.trim()).filter(Boolean));
  const returned = new Set((args.returnedExternalIds || []).map((id) => id.trim()).filter(Boolean));
  const verified = new Set((args.verifiedExternalIds || []).map((id) => id.trim()).filter(Boolean));
  const seenCandidateIds: string[] = [];
  const seenJobIds: string[] = [];

  while (processed < scanLimit && !stopped && !exhausted) {
    let q = sb
      .from("sourcing_sourced_jobs_raw")
      .select("id,source_id,source_run_id,source_type,source_url,external_job_id,job_url,title,raw_payload,payload_hash")
      .in("source_type", [...PUBLIC_ATS_SOURCE_TYPES])
      .order("fetched_at", { ascending: false })
      .order("external_job_id", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (sourceId) q = q.eq("source_id", sourceId);
    if (runId) q = q.eq("source_run_id", runId);
    if (reparse.size > 0) q = q.in("external_job_id", [...reparse]);

    const { data, error } = await q;
    if (error) throw new Error("Unable to load raw jobs.");

    const rawRows = (data as RawRow[] | null) || [];
    if (rawRows.length === 0) {
      exhausted = true;
      break;
    }
    const rawIds = rawRows.map((row) => row.id).filter(Boolean);
    const existingByRaw = new Map<
      string,
      {
        id: string;
        payload_hash: string | null;
        published_job_id: string | null;
        qualification_rules_id?: string | null;
        missing_board_streak?: number | null;
      }
    >();
    if (rawIds.length > 0) {
      let existingQuery = await sb
        .from("sourcing_sourced_job_candidates")
        .select("id,raw_job_id,payload_hash,published_job_id,qualification_rules_id,missing_board_streak")
        .in("raw_job_id", rawIds);
      if (existingQuery.error && /qualification_rules_id/i.test(existingQuery.error.message || "")) {
        existingQuery = (await sb
          .from("sourcing_sourced_job_candidates")
          .select("id,raw_job_id,payload_hash,published_job_id,missing_board_streak")
          .in("raw_job_id", rawIds)) as typeof existingQuery;
      }
      for (const existing of (existingQuery.data as Array<{
        id: string;
        raw_job_id: string;
        payload_hash: string | null;
        published_job_id: string | null;
        qualification_rules_id?: string | null;
        missing_board_streak?: number | null;
      }> | null) || []) {
        existingByRaw.set(existing.raw_job_id, existing);
      }
    }

    pageProcessed = 0;
    for (const row of rawRows) {
    if (sliceExpired(args.deadline) || writes >= limit || processed >= scanLimit) {
      stopped = true;
      break;
    }
    processed += 1;
    pageProcessed += 1;
    try {
      const existing = existingByRaw.get(row.id) || null;

      const externalId = String(row.external_job_id || "").trim();
      if (
        !rawRowNeedsNormalize({
          hasExisting: Boolean(existing?.id),
          previousHash: existing?.payload_hash || null,
          nextHash: row.payload_hash,
          published: Boolean(existing?.published_job_id),
          reparse: reparse.has(externalId),
          candidateHash: existing?.payload_hash || null,
          boardPartial: Boolean(args.boardPartial),
          returnedAfterAbsence: returned.has(externalId) || (Number(existing?.missing_board_streak) || 0) > 0,
          storedRulesId: existing?.qualification_rules_id || null,
          forceRequalify: Boolean(args.forceRequalify),
        })
      ) {
        skipped += 1;
        if (
          existing?.id &&
          existing.published_job_id &&
          verifiedSighting({
            boardSucceeded: !args.boardPartial && verified.size > 0,
            boardPartial: args.boardPartial,
            externalJobId: externalId,
            liveExternalIds: verified,
          })
        ) {
          seenCandidateIds.push(existing.id);
          seenJobIds.push(existing.published_job_id);
        }
        continue;
      }

      const normalized =
        row.source_type === "ashby"
          ? normalizeAshbyRawPayload({
              sourceUrl: row.source_url,
              externalJobId: row.external_job_id,
              companyName: null,
              rawPayload: row.raw_payload,
            })
          : row.source_type === "lever"
            ? normalizeLeverRawPayload({
                sourceUrl: row.source_url,
                externalJobId: row.external_job_id,
                companyName: null,
                rawPayload: row.raw_payload,
              })
            : row.source_type === "smartrecruiters"
              ? normalizeSmartRecruitersRawPayload({
                  sourceUrl: row.source_url,
                  externalJobId: row.external_job_id,
                  companyName: null,
                  rawPayload: row.raw_payload,
                })
              : row.source_type === "workable"
                ? normalizeWorkableRawPayload({
                    sourceUrl: row.source_url,
                    externalJobId: row.external_job_id,
                    companyName: null,
                    rawPayload: row.raw_payload,
                  })
                : normalizeGreenhouseRawPayload({
                  sourceUrl: row.source_url,
                  externalJobId: row.external_job_id,
                  companyName: null,
                  rawPayload: row.raw_payload,
                });

      if (
        !isOnNicheJob({
          title: normalized.title,
          category: null,
          description: normalized.description_clean,
        })
      ) {
        skipped += 1;
        if (existing?.id) {
          await sb
            .from("sourcing_sourced_job_candidates")
            .update({
              publish_status: "skipped_not_eligible",
              publish_notes:
                "Skipped at normalize: outside CareersPal niche (Ops / Systems / Automation / RevOps / Product Ops / Chief of Staff).",
            })
            .eq("id", existing.id);
        }
        continue;
      }

      const reopen = shouldReopenUnpublishedCandidate({
        publishedJobId: existing?.published_job_id || null,
        previousHash: existing?.payload_hash || null,
        nextHash: row.payload_hash,
      });
      const upsertRow: Record<string, unknown> = {
        raw_job_id: row.id,
        source_id: row.source_id,
        source_run_id: row.source_run_id,
        source_type: normalized.source_type,
        source_url: row.source_url,
        external_job_id: row.external_job_id,
        job_url: normalized.job_url,
        apply_url: normalized.apply_url,
        title: normalized.title,
        company_name: normalized.company_name,
        location_text: normalized.location_text,
        remote_policy: normalized.remote_policy,
        posted_at: normalized.posted_at,
        description_raw: normalized.description_raw,
        description_clean: normalized.description_clean,
        salary_text_raw: normalized.salary_text_raw,
        salary_amount_min: normalized.salary_amount_min,
        salary_amount_max: normalized.salary_amount_max,
        salary_currency: normalized.salary_currency,
        salary_period: normalized.salary_period,
        salary_present: normalized.salary_present,
        salary_confidence: normalized.salary_confidence,
        salary_detected_from: normalized.salary_detected_from,
        payload_hash: row.payload_hash,
        last_seen_at: new Date().toISOString(),
        provenance: normalized.provenance,
      };
      if (reopen) {
        upsertRow.publish_status = "not_published";
        upsertRow.publish_notes = "Reopened because the board listing changed.";
      }

      let upsertedRes = await sb
        .from("sourcing_sourced_job_candidates")
        .upsert(upsertRow, { onConflict: "raw_job_id" })
        .select("id")
        .single();
      if (upsertedRes.error && /last_seen_at/i.test(upsertedRes.error.message || "")) {
        const { last_seen_at: _last, ...rest } = upsertRow;
        upsertedRes = await sb
          .from("sourcing_sourced_job_candidates")
          .upsert(rest, { onConflict: "raw_job_id" })
          .select("id")
          .single();
      }
      const upserted = upsertedRes.data;
      const upErr = upsertedRes.error;

      if (upErr || !upserted) throw new Error("Upsert failed.");

      if (existing?.id) updated += 1;
      else inserted += 1;
      writes += 1;
    } catch (e) {
      errors.push({ rawId: row.id, error: e instanceof Error ? e.message : "Normalization failed" });
    }
    }
    if (stopped) {
      offset += pageProcessed;
      break;
    }
    offset += rawRows.length;
    if (rawRows.length < pageSize) exhausted = true;
    else if (offset >= scanLimit) stopped = true;
  }

  if (seenCandidateIds.length > 0) {
    await recordVerifiedLastSeen(sb, { candidateIds: seenCandidateIds, jobIds: seenJobIds });
  }

  if (runId) {
    await sb
      .from("sourcing_source_runs")
      .update({
        new_candidates_count: inserted + updated,
        error_summary: errors.length > 0 ? `Normalization errors: ${errors.length}` : null,
      })
      .eq("id", runId);
  }

  return {
    processed,
    inserted,
    updated,
    skipped,
    stopped,
    offset,
    remaining: stopped ? 1 : 0,
    errors: errors.slice(0, 20),
  };
}

type CandidateRow = {
  id: string;
  source_id: string;
  source_run_id: string | null;
  source_type: string;
  source_url: string;
  external_job_id: string;
  job_url: string | null;
  apply_url: string | null;
  title: string | null;
  company_name: string | null;
  location_text: string | null;
  remote_policy: string | null;
  description_clean: string | null;
  salary_present: boolean;
  provenance: any;
};

type SourceTrustRow = { id: string; validation_state: string; enabled: boolean; source_type: string };

export async function evaluateCandidates(
  sb: AdminSb,
  args: {
    sourceId?: string | null;
    runId?: string | null;
    limit?: number;
    publishStatuses?: string[] | null;
    externalJobIds?: readonly string[] | null;
  },
) {
  const sourceId = (args.sourceId || "").trim();
  const runId = (args.runId || "").trim();
  const limit = Math.min(500, Math.max(1, Number(args.limit) || 200));

  let q = sb
    .from("sourcing_sourced_job_candidates")
    .select(
      "id,source_id,source_run_id,source_type,source_url,external_job_id,job_url,apply_url,title,company_name,location_text,remote_policy,description_clean,salary_present,provenance,published_job_id",
    )
    .order("created_at", { ascending: false })
    .limit(limit);
  if (sourceId) q = q.eq("source_id", sourceId);
  if (runId) q = q.eq("source_run_id", runId);
  if (args.publishStatuses && args.publishStatuses.length > 0) q = q.in("publish_status", args.publishStatuses);
  const externalJobIds = (args.externalJobIds || []).map((id) => id.trim()).filter(Boolean).slice(0, 300);
  if (externalJobIds.length > 0) q = q.in("external_job_id", externalJobIds);

  const { data: candidates, error: candErr } = await q;
  if (candErr) throw new Error("Unable to load candidates.");

  const candidateRows = (candidates as Array<CandidateRow & { published_job_id?: string | null }> | null) || [];
  if (candidateRows.length === 0) return { processed: 0, evaluated: 0, errors: [] as any[], stamped: 0 };

  const sourceIds = Array.from(new Set(candidateRows.map((c) => c.source_id)));
  const { data: sources } = await sb
    .from("sourcing_sources")
    .select("id,validation_state,enabled,source_type")
    .in("id", sourceIds);

  const sourceMap = new Map<string, SourceTrustRow>();
  ((sources as SourceTrustRow[] | null) || []).forEach((s) => sourceMap.set(s.id, s));

  const batchForDedupe: CandidateForDedupe[] = candidateRows.map((c) => ({
    id: c.id,
    title: c.title,
    company_name: c.company_name,
    apply_url: c.apply_url,
    job_url: c.job_url,
  }));

  const applyUrls = Array.from(
    new Set(
      candidateRows
        .map((c) => (c.apply_url || c.job_url || "").trim())
        .filter(Boolean)
        .map((u) => u.toLowerCase()),
    ),
  ).slice(0, 500);

  const jobsByApplyUrl = new Map<string, string>();
  if (applyUrls.length > 0) {
    const { data: jobs } = await sb.from("jobs").select("id,apply_url").in("apply_url", applyUrls);
    ((jobs as any[] | null) || []).forEach((j) => {
      const key = ((j.apply_url || "") as string).trim().toLowerCase();
      if (key) jobsByApplyUrl.set(key, (j.id as string) || "");
    });
  }

  let evaluated = 0;
  const errors: Array<{ candidateId: string; error: string }> = [];
  const stampedIds: string[] = [];

  for (const c of candidateRows) {
    try {
      const src = sourceMap.get(c.source_id);
      const teamText =
        (c as any)?.provenance && typeof (c as any).provenance === "object"
          ? ((c as any).provenance.team_text || "")?.toString?.().trim?.() || null
          : null;
      const scoring = scoreCandidate({
        title: c.title,
        company_name: c.company_name,
        apply_url: c.apply_url,
        job_url: c.job_url,
        location_text: c.location_text,
        remote_policy: c.remote_policy,
        description_clean: c.description_clean,
        team_text: teamText,
        salary_present: Boolean(c.salary_present),
        source_type: c.source_type,
        source_validation_state: src?.validation_state || null,
        source_enabled: typeof src?.enabled === "boolean" ? src.enabled : null,
      });

      const dd = dedupeAgainst(
        { id: c.id, title: c.title, company_name: c.company_name, apply_url: c.apply_url, job_url: c.job_url },
        batchForDedupe,
        jobsByApplyUrl,
      );

      const decision = prepareDecision({
        score_total: scoring.total,
        reasons: scoring.reasons,
        salary_present: Boolean(c.salary_present),
        duplicate_confidence: dd.confidence,
      });

      await sb
        .from("sourcing_candidate_scores")
        .upsert(
          {
            candidate_id: c.id,
            model_version: "v1",
            score_total: scoring.total,
            score_breakdown: scoring.breakdown,
            reason_codes: scoring.reasons,
            computed_at: new Date().toISOString(),
          },
          { onConflict: "candidate_id" },
        );

      await sb
        .from("sourcing_candidate_dedupes")
        .upsert(
          {
            candidate_id: c.id,
            confidence: dd.confidence,
            duplicate_of_candidate_id: dd.duplicateOfCandidateId,
            duplicate_of_job_id: dd.duplicateOfJobId,
            signals: dd.signals,
            computed_at: new Date().toISOString(),
          },
          { onConflict: "candidate_id" },
        );

      await sb
        .from("sourcing_candidate_decisions")
        .upsert(
          {
            candidate_id: c.id,
            policy_version: "v1",
            decision: decision.decision,
            score_total: scoring.total,
            blocking_reason_codes: decision.blocking,
            warning_reason_codes: decision.warnings,
            info_reason_codes: decision.info,
            computed_at: new Date().toISOString(),
          },
          { onConflict: "candidate_id" },
        );

      evaluated += 1;
      if (c.published_job_id) stampedIds.push(c.id);
    } catch (e) {
      errors.push({ candidateId: c.id, error: e instanceof Error ? e.message : "Evaluation failed" });
    }
  }

  if (stampedIds.length > 0) await stampQualificationRulesId(sb, stampedIds);

  return { processed: candidateRows.length, evaluated, errors: errors.slice(0, 20), stamped: stampedIds.length };
}

/** Published roles whose stored rule id is empty or stale must be scored again before skip can resume. */
export async function evaluateUnverifiedPublishedCandidates(
  sb: AdminSb,
  args: { sourceId: string; limit?: number },
) {
  const sourceId = (args.sourceId || "").trim();
  const limit = Math.min(500, Math.max(1, Number(args.limit) || 80));
  if (!sourceId) return { processed: 0, evaluated: 0, errors: [] as Array<{ candidateId: string; error: string }>, stamped: 0 };

  let loaded = await sb
    .from("sourcing_sourced_job_candidates")
    .select("external_job_id,qualification_rules_id")
    .eq("source_id", sourceId)
    .not("published_job_id", "is", null)
    .limit(limit);
  if (loaded.error && /qualification_rules_id/i.test(loaded.error.message || "")) {
    return { processed: 0, evaluated: 0, errors: [], stamped: 0 };
  }
  if (loaded.error) throw new Error(loaded.error.message || "Unable to load published candidates for qualification.");

  const current = currentQualificationRulesId();
  const externalJobIds = ((loaded.data as Array<{ external_job_id?: string | null; qualification_rules_id?: string | null }> | null) || [])
    .filter((row) => (row.qualification_rules_id || "").trim() !== current)
    .map((row) => String(row.external_job_id || "").trim())
    .filter(Boolean);
  if (externalJobIds.length === 0) return { processed: 0, evaluated: 0, errors: [], stamped: 0 };
  return evaluateCandidates(sb, { sourceId, limit, externalJobIds });
}

type AutoPublishCandidateRow = {
  id: string;
  source_id: string;
  source_run_id: string | null;
  source_type: string;
  source_url: string;
  external_job_id: string;
  job_url: string | null;
  apply_url: string | null;
  title: string | null;
  company_name: string | null;
  location_text: string | null;
  remote_policy: string | null;
  posted_at: string | null;
  description_raw?: string | null;
  description_clean: string | null;
  salary_text_raw: string | null;
  salary_amount_min: number | null;
  salary_amount_max: number | null;
  salary_currency: string | null;
  salary_period: string | null;
  salary_present: boolean;
  salary_detected_from?: string | null;
  published_job_id: string | null;
  publish_status: string;
  publish_notes: string | null;
  provenance?: { employment_type?: string | null } | null;
};

type SourceRowForPublish = {
  id: string;
  company_id: string | null;
  enabled: boolean;
  validation_state: string;
  source_type: string;
  ats_identifier?: string | null;
  normalized_url?: string | null;
  base_url?: string | null;
  display_name: string | null;
  companies?: { id: string; name: string; website: string | null; logo_url: string | null; slug: string | null } | null;
};

export async function autoPublishEligibleCandidates(
  sb: AdminSb,
  args: {
    actorId: string | null;
    sourceId?: string | null;
    runId?: string | null;
    limit?: number;
    publishStatuses?: string[] | null;
    candidateIds?: string[] | null;
    externalJobIds?: readonly string[] | null;
    deadline?: number | null;
  },
) {
  const AUTO_PUBLISH_MIN_SCORE = getSourcingAutoPublishMinScore();
  const SUPPORTED_SOURCE_TYPES = getSourcingAutoPublishSupportedSourceTypes();

  const actorId = args.actorId;
  const sourceId = (args.sourceId || "").trim();
  const runId = (args.runId || "").trim();
  const candidateIds = (args.candidateIds || []).map((id) => id.trim()).filter(Boolean).slice(0, 300);
  const externalJobIds = (args.externalJobIds || []).map((id) => id.trim()).filter(Boolean).slice(0, 300);
  const limit = Math.min(300, Math.max(1, Number(args.limit) || candidateIds.length || 100));
  // A named refresh retries a row the last insert marked failed. The nightly pass does not.
  const publishStatuses =
    args.publishStatuses && args.publishStatuses.length > 0
      ? args.publishStatuses
      : externalJobIds.length > 0
        ? ["not_published", "skipped_not_eligible", "failed"]
        : ["not_published", "skipped_not_eligible"];

  let q = sb
    .from("sourcing_sourced_job_candidates")
    .select(
      "id,source_id,source_run_id,source_type,source_url,external_job_id,job_url,apply_url,title,company_name,location_text,remote_policy,posted_at,description_raw,description_clean,salary_text_raw,salary_amount_min,salary_amount_max,salary_currency,salary_period,salary_present,salary_detected_from,published_job_id,publish_status,publish_notes,provenance," +
        "sourcing_candidate_scores(score_total)," +
        // Disambiguate relationship: sourcing_candidate_dedupes has 2 FKs to candidates (candidate_id + duplicate_of_candidate_id)
        "sourcing_candidate_dedupes!sourcing_candidate_dedupes_candidate_id_fkey(confidence,duplicate_of_job_id)," +
        "sourcing_candidate_decisions(decision,blocking_reason_codes,warning_reason_codes)",
    )
    .is("published_job_id", null)
    // Skipped rows stay skipped until the board listing changes or salary enrichment reopens them.
    .in("publish_status", publishStatuses)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (sourceId) q = q.eq("source_id", sourceId);
  if (runId) q = q.eq("source_run_id", runId);
  if (candidateIds.length > 0) q = q.in("id", candidateIds);
  if (externalJobIds.length > 0) q = q.in("external_job_id", externalJobIds);

  const { data, error } = await q;
  if (error) throw new Error("Unable to load candidates.");

  const rows = (data as any[] | null) || [];
  if (rows.length === 0) {
    return { processed: 0, published: 0, skipped: 0, failed: 0, minScore: AUTO_PUBLISH_MIN_SCORE, skipReasons: {} };
  }

  const sourceIds = Array.from(new Set(rows.map((r) => r.source_id)));
  const { data: sources } = await sb
    .from("sourcing_sources")
    .select(
      "id,company_id,enabled,validation_state,source_type,display_name,ats_identifier,normalized_url,base_url,companies(id,name,website,logo_url,slug)",
    )
    .in("id", sourceIds);

  const sourceMap = new Map<string, SourceRowForPublish>();
  ((sources as any[] | null) || []).forEach((s) => sourceMap.set(s.id, s as SourceRowForPublish));

  let published = 0;
  let skipped = 0;
  let failed = 0;
  const results: any[] = [];

  const deriveCompanyName = (candidate: AutoPublishCandidateRow, src?: SourceRowForPublish) => {
    const identifier = (src?.ats_identifier || "").trim();
    const linked = (src?.companies?.name || "").trim();
    const candidates = [(candidate.company_name || "").trim(), (src?.display_name || "").trim(), linked];
    for (const name of candidates) {
      if (name && !isRawAtsSlug(name, identifier)) return name;
    }
    return "";
  };

  const isAtsHost = (hostname: string) => isAtsHostname(hostname);

  const deriveCompanyWebsite = (candidate: AutoPublishCandidateRow, src?: SourceRowForPublish) => {
    const tryUrl = (value?: string | null) => {
      const raw = (value || "").trim();
      if (!raw || raw === "#" || raw.startsWith("mailto:") || raw.startsWith("/")) return null;
      try {
        const u = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
        if (isAtsHost(u.hostname) || isNotCompanyWebsiteHost(u.hostname)) return null;
        return `${u.protocol}//${u.hostname}`;
      } catch {
        return null;
      }
    };
    const knownByToken: Record<string, string> = {
      checkr: "https://www.checkr.com",
      pendo: "https://www.pendo.io",
    };
    const token = (src?.ats_identifier || "").toString().trim().toLowerCase();
    return (
      tryUrl(src?.companies?.website || null) ||
      tryUrl(knownByToken[token] || null) ||
      tryUrl(src?.normalized_url || null) ||
      tryUrl(src?.base_url || null) ||
      null
    );
  };

  const deriveFaviconUrl = (website: string | null) => publicLogoUrlForWebsite(website);

  const greenhouseSites = new Map<string, string | null>();
  const ashbyBrands = new Map<string, AshbyBoardBrand | null>();
  const websiteFromGreenhouseBoard = async (token: string) => {
    const key = token.trim().toLowerCase();
    if (!key) return null;
    if (greenhouseSites.has(key)) return greenhouseSites.get(key) || null;
    try {
      const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(key)}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        greenhouseSites.set(key, null);
        return null;
      }
      const data = (await res.json()) as { content?: string | null };
      const site = soleCompanyWebsiteFromText(String(data?.content || ""), key);
      greenhouseSites.set(key, site);
      return site;
    } catch {
      greenhouseSites.set(key, null);
      return null;
    }
  };

  const brandFromAshbyBoard = async (token: string) => {
    const key = token.trim().toLowerCase();
    if (!key) return null;
    if (ashbyBrands.has(key)) return ashbyBrands.get(key) || null;
    try {
      const brand = await fetchAshbyBoardBrand(key);
      ashbyBrands.set(key, brand);
      return brand;
    } catch {
      ashbyBrands.set(key, null);
      return null;
    }
  };

  const inferCategory = (candidate: AutoPublishCandidateRow) => {
    const hub = resolveCategoryHub({ title: candidate.title, category: null });
    return hub?.dbCategories[0] || "Other";
  };

  const extractTools = (text: string) => mentionedPostingTools(text);

  for (const r of rows) {
    if (sliceExpired(args.deadline)) {
      results.push({ status: "stopped" });
      break;
    }
    const candidate = r as AutoPublishCandidateRow & {
      sourcing_candidate_scores?: { score_total?: number } | null;
      sourcing_candidate_dedupes?: { confidence?: string; duplicate_of_job_id?: string | null } | null;
      sourcing_candidate_decisions?: { decision?: string; blocking_reason_codes?: any[]; warning_reason_codes?: any[] } | null;
    };

    const src = sourceMap.get(candidate.source_id);
    const scoreTotal = Number(candidate.sourcing_candidate_scores?.score_total ?? 0);
    const decision = candidate.sourcing_candidate_decisions?.decision || null;
    const blocking = (candidate.sourcing_candidate_decisions?.blocking_reason_codes as string[] | undefined) || [];
    const dupConfidence = (candidate.sourcing_candidate_dedupes?.confidence || "none").toString();
    const derivedCompanyName = deriveCompanyName(candidate, src);
    let derivedCompanyWebsite = deriveCompanyWebsite(candidate, src);
    const derivedCompanySlug = derivedCompanyName ? createCompanySlug({ name: derivedCompanyName }) : null;
    let derivedLogoUrl = deriveFaviconUrl(derivedCompanyWebsite);

    const ineligibleReasons: string[] = [];
    if (decision !== "auto_publish_candidate") ineligibleReasons.push(`decision=${decision || "null"}`);
    if (!(scoreTotal >= AUTO_PUBLISH_MIN_SCORE)) ineligibleReasons.push(`score_below_min(${scoreTotal}<${AUTO_PUBLISH_MIN_SCORE})`);
    if (candidate.salary_present !== true) ineligibleReasons.push("salary_missing");
    if (candidate.salary_amount_min == null && candidate.salary_amount_max == null)
      ineligibleReasons.push("salary_range_missing");
    if (!String(candidate.salary_currency || "").trim()) ineligibleReasons.push("salary_currency_unconfirmed");
    if (payBelowBoard(candidate)) ineligibleReasons.push("salary_below_board");
    if (payIsZero(candidate)) ineligibleReasons.push("salary_zero");
    const perkReason = perkSalaryRejectReason({
      description: candidate.description_clean,
      salary_amount_min: candidate.salary_amount_min,
      salary_amount_max: candidate.salary_amount_max,
      salary_text_raw: candidate.salary_text_raw,
      salary_detected_from: candidate.salary_detected_from,
      salary_present: candidate.salary_present,
    });
    if (perkReason) ineligibleReasons.push(perkReason);
    if (/referral/i.test(`${src?.ats_identifier || ""} ${candidate.company_name || ""} ${derivedCompanyName || ""}`)) {
      ineligibleReasons.push("referral_board");
    }
    if (dupConfidence === "high") ineligibleReasons.push("duplicate_high");
    if (blocking.length > 0) ineligibleReasons.push(`blocking=${blocking.join(",")}`);
    if (!Boolean(candidate.apply_url && candidate.apply_url.trim() && candidate.apply_url.trim() !== "#"))
      ineligibleReasons.push("apply_missing");
    if (((candidate.description_clean || "").trim().length) < 280)
      ineligibleReasons.push("description_thin");
    if (src?.enabled !== true) ineligibleReasons.push("source_disabled");
    if (src?.validation_state !== "allowed") ineligibleReasons.push(`source_not_allowed(${src?.validation_state || "null"})`);
    if (!SUPPORTED_SOURCE_TYPES.has((candidate.source_type || "").toLowerCase()))
      ineligibleReasons.push(`candidate_source_unsupported(${(candidate.source_type || "").toLowerCase() || "null"})`);
    if (!SUPPORTED_SOURCE_TYPES.has((src?.source_type || "").toLowerCase()))
      ineligibleReasons.push(`source_type_unsupported(${(src?.source_type || "").toLowerCase() || "null"})`);
    // Also require some company context; otherwise we can't publish into public.jobs reliably.
    if (!src?.company_id) {
      if (!derivedCompanyName) ineligibleReasons.push("missing_company");
    }
    if (
      !isOnNicheJob({
        title: candidate.title,
        category: null,
        description: candidate.description_clean,
      })
    ) {
      ineligibleReasons.push("off_niche_title");
    }
    const content = contentNicheBlocker(candidate.title, candidate.description_clean);
    if (content) ineligibleReasons.push(content);
    ineligibleReasons.push(...discoveryMarketBlockers(candidate));
    const atsType = employmentTypeFromProvenance(candidate.provenance);
    const textType = detectEmploymentType({
      title: candidate.title,
      description: candidate.description_clean,
      locationText: candidate.location_text,
      remotePolicy: candidate.remote_policy,
    }).type;
    if (employmentTypesConflict(atsType, textType)) ineligibleReasons.push("employment_type_conflict");

    const eligible = ineligibleReasons.length === 0;

    if (eligible) {
      const claimNote = `claim:${candidate.id}:${Date.now()}`;
      let claim = sb
        .from("sourcing_sourced_job_candidates")
        .update({ publish_notes: claimNote })
        .eq("id", candidate.id)
        .eq("publish_status", candidate.publish_status || "not_published");
      claim = candidate.publish_notes ? claim.eq("publish_notes", candidate.publish_notes) : claim.is("publish_notes", null);
      const { data: claimed, error: claimError } = await claim.select("id");
      if (claimError || !claimed || claimed.length === 0) {
        results.push({ candidateId: candidate.id, status: "skipped_duplicate" });
        continue;
      }
    }

    if (!eligible) {
      skipped += 1;
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({
          publish_status: "skipped_not_eligible",
          publish_notes: `Not eligible for auto-publish. ${ineligibleReasons.join("; ")}`.trim(),
        })
        .eq("id", candidate.id);
      results.push({ candidateId: candidate.id, status: "skipped", reason: ineligibleReasons });
      continue;
    }

    const applyUrl = (candidate.apply_url || "").trim();
    const applyProbe = await probeApplyUrl(applyUrl);
    if (applyProbe.dead) {
      skipped += 1;
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({
          publish_status: "skipped_not_eligible",
          publish_notes: `Apply link is not live (${applyProbe.reason}).`,
        })
        .eq("id", candidate.id);
      results.push({ candidateId: candidate.id, status: "skipped", reason: `apply_dead:${applyProbe.reason}` });
      continue;
    }
    const gone = await confirmListingGone({
      applyUrl,
      storedAtsId: candidate.external_job_id,
      sourceType: candidate.source_type,
    });
    if (gone.close) {
      skipped += 1;
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({
          publish_status: "skipped_not_eligible",
          publish_notes: `Original posting is gone (${gone.reason}).`,
        })
        .eq("id", candidate.id);
      results.push({ candidateId: candidate.id, status: "skipped", reason: `apply_dead:${gone.reason}` });
      continue;
    }
    const sourcedPatch = buildSourcedJobContentPatch(candidate as never, {
      applyUrl,
      lastSeenAt: new Date().toISOString(),
    });
    const { data: existingJob } = await sb
      .from("jobs")
      .select("id,content_hash,origin,plan_price,stripe_payment_status,status")
      .eq("apply_url", applyUrl)
      .maybeSingle();
    if (existingJob?.id) {
      const sameListing = !listingContentChanged(existingJob.content_hash, sourcedPatch.content_hash);
      const canRevise =
        !sameListing &&
        existingJob.status === "published" &&
        sourcingMayOverwrite({
          origin: existingJob.origin,
          planPrice: existingJob.plan_price,
          stripePaymentStatus: existingJob.stripe_payment_status,
        });
      if (canRevise) {
        let revised = await sb.from("jobs").update(sourcedPatch).eq("id", existingJob.id).eq("status", "published");
        if (revised.error && /hours_per_week/i.test(revised.error.message || "")) {
          const { hours_per_week: _hours, ...withoutHours } = sourcedPatch;
          revised = await sb.from("jobs").update(withoutHours).eq("id", existingJob.id).eq("status", "published");
        }
        if (revised.error) throw new Error(revised.error.message);
        await sb
          .from("sourcing_sourced_job_candidates")
          .update({
            published_job_id: existingJob.id,
            published_at: new Date().toISOString(),
            publish_status: "auto_published",
            publish_notes: "Updated in place. The apply URL is unchanged and the source content changed.",
          })
          .eq("id", candidate.id);
        results.push({ candidateId: candidate.id, status: "updated", jobId: existingJob.id });
        continue;
      }
      skipped += 1;
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({
          published_job_id: existingJob.id,
          published_at: new Date().toISOString(),
          publish_status: "skipped_duplicate",
          publish_notes: sameListing
            ? "Existing job with the same apply URL and the same source content."
            : "Existing job with same apply_url.",
        })
        .eq("id", candidate.id);
      results.push({ candidateId: candidate.id, status: "skipped_duplicate", jobId: existingJob.id });
      continue;
    }

    let companyId: string | null = src?.company_id || null;
    if (!derivedCompanyWebsite) {
      derivedCompanyWebsite = soleCompanyWebsiteFromText(
        `${candidate.description_raw || ""}\n${candidate.description_clean || ""}`,
        deriveCompanyName(candidate, src),
      );
    }
    if (!derivedCompanyWebsite && (candidate.source_type || "").toLowerCase() === "greenhouse") {
      derivedCompanyWebsite = await websiteFromGreenhouseBoard(String(src?.ats_identifier || ""));
    }
    if ((candidate.source_type || "").toLowerCase() === "ashby") {
      const token = String(src?.ats_identifier || "").trim() || inferAshbyBoardTokenFromUrl(applyUrl) || "";
      const brand = await brandFromAshbyBoard(token);
      if (!derivedCompanyWebsite && brand?.website) derivedCompanyWebsite = brand.website;
      if (brand?.logoUrl) derivedLogoUrl = brand.logoUrl;
    }
    if (!derivedLogoUrl && derivedCompanyWebsite) derivedLogoUrl = deriveFaviconUrl(derivedCompanyWebsite);
    if (isWeakCompanyLogo(derivedLogoUrl) && (candidate.source_type || "").toLowerCase() !== "ashby") {
      try {
        const boardLogo = await fetchPublicBoardLogo(applyUrl);
        if (boardLogo) derivedLogoUrl = boardLogo;
      } catch {
        derivedLogoUrl = derivedLogoUrl;
      }
    }
    if (!companyId) {
      const companyName = derivedCompanyName;
      if (!companyName) {
        skipped += 1;
        await sb
          .from("sourcing_sourced_job_candidates")
          .update({ publish_status: "skipped_not_eligible", publish_notes: "Missing company context." })
          .eq("id", candidate.id);
        results.push({ candidateId: candidate.id, status: "skipped", reason: "missing_company" });
        continue;
      }

      // Create / patch company record (avoid overwriting non-null fields).
      const { data: existingCompany } = await sb
        .from("companies")
        .select("id,slug,website,logo_url")
        .eq("name", companyName)
        .maybeSingle();

      if (!existingCompany?.id) {
        // Idempotent create: upsert on unique company name (safe for races).
        const { data: createdCompany, error: cErr } = await sb
          .from("companies")
          .upsert(
            {
              name: companyName,
              slug: derivedCompanySlug,
              website: derivedCompanyWebsite,
              logo_url: derivedLogoUrl,
              created_by: actorId,
            },
            { onConflict: "name" },
          )
          .select("id")
          .single();

        if (cErr || !createdCompany?.id) {
          failed += 1;
          await sb
            .from("sourcing_sourced_job_candidates")
            .update({ publish_status: "failed", publish_notes: "Company insert failed." })
            .eq("id", candidate.id);
          results.push({ candidateId: candidate.id, status: "failed", error: "company_insert_failed" });
          continue;
        }
        companyId = createdCompany.id as string;
      } else {
        companyId = existingCompany.id as string;
        const patch: Record<string, unknown> = {};
        if (!existingCompany.slug && derivedCompanySlug) patch.slug = derivedCompanySlug;
        if (!existingCompany.website && derivedCompanyWebsite) patch.website = derivedCompanyWebsite;
        if (!existingCompany.logo_url && derivedLogoUrl) patch.logo_url = derivedLogoUrl;
        if (Object.keys(patch).length > 0) {
          await sb.from("companies").update(patch).eq("id", companyId);
        }
      }

      if (!companyId) {
        failed += 1;
        await sb
          .from("sourcing_sourced_job_candidates")
          .update({ publish_status: "failed", publish_notes: "Company upsert failed." })
          .eq("id", candidate.id);
        results.push({ candidateId: candidate.id, status: "failed", error: "company_upsert_failed" });
        continue;
      }
    }

    if (companyId && (derivedCompanyWebsite || derivedLogoUrl)) {
      try {
        const { data: after } = await sb.from("companies").select("id,description,logo_url,website").eq("id", companyId).single();
        const needsDesc = !((after as any)?.description || "").toString().trim();
        const needsLogo = !((after as any)?.logo_url || "").toString().trim();
        const needsWebsite = !((after as any)?.website || "").toString().trim();
        const patch: Record<string, unknown> = {};
        if (needsWebsite && derivedCompanyWebsite) patch.website = derivedCompanyWebsite;
        if (needsLogo && derivedLogoUrl) patch.logo_url = derivedLogoUrl;
        if ((needsDesc || needsLogo || needsWebsite) && derivedCompanyWebsite) {
          const enr = await enrichCompanyFromWebsite({ websiteUrl: derivedCompanyWebsite });
          if (needsWebsite && enr.website) patch.website = enr.website;
          if (needsDesc && enr.description) patch.description = enr.description;
          if (needsLogo && enr.logo_url) patch.logo_url = enr.logo_url;
        }
        if (needsLogo && !patch.logo_url && (patch.website || derivedCompanyWebsite)) {
          patch.logo_url = publicLogoUrlForWebsite(String(patch.website || derivedCompanyWebsite));
        }
        if (Object.keys(patch).length > 0) {
          await sb.from("companies").update(patch).eq("id", companyId);
        }
      } catch {
        // don't block publish
      }
    }

  // Salary sanity: block obviously wrong parsed salaries (e.g. "$1-$2") from being published.
  // (Salary parsing happens earlier; this is an extra last-line defense.)
  const period = (candidate.salary_period || "").toString().toLowerCase();
  const minAmt = typeof candidate.salary_amount_min === "number" ? candidate.salary_amount_min : null;
  const maxAmt = typeof candidate.salary_amount_max === "number" ? candidate.salary_amount_max : null;
  const floor =
    period === "hour" ? 10 : period === "day" ? 80 : period === "month" ? 1500 : period === "year" ? 20000 : null;
  const ceil =
    period === "hour" ? 500 : period === "day" ? 4000 : period === "month" ? 80000 : period === "year" ? 800000 : null;
  if (floor != null) {
    const loBad = minAmt != null && minAmt > 0 && minAmt < floor;
    const hiBad = maxAmt != null && maxAmt > 0 && maxAmt < floor;
    if (loBad || hiBad || (ceil != null && ((minAmt != null && minAmt > ceil) || (maxAmt != null && maxAmt > ceil)))) {
      skipped += 1;
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({
          publish_status: "skipped_not_eligible",
          publish_notes: `Skipped: implausible salary for period=${period} (min=${minAmt ?? "—"}, max=${maxAmt ?? "—"}).`,
        })
        .eq("id", candidate.id);
      results.push({ candidateId: candidate.id, status: "skipped", reason: "implausible_salary" });
      continue;
    }
  }
  const lastLinePerkReason = perkSalaryRejectReason({
    description: candidate.description_clean,
    salary_amount_min: minAmt,
    salary_amount_max: maxAmt,
    salary_text_raw: candidate.salary_text_raw,
    salary_detected_from: candidate.salary_detected_from,
    salary_present: candidate.salary_present,
  });
  if (lastLinePerkReason) {
    skipped += 1;
    await sb
      .from("sourcing_sourced_job_candidates")
      .update({
        publish_status: "skipped_not_eligible",
        publish_notes: `Rejected: ${lastLinePerkReason}. Perk amount is not base salary.`,
      })
      .eq("id", candidate.id);
    results.push({ candidateId: candidate.id, status: "skipped", reason: lastLinePerkReason });
    continue;
  }

    const now = Date.now();
    const timestamp = candidate.posted_at ? Date.parse(candidate.posted_at) : now;
    const salaryText = salaryTextForSourced({
      raw: candidate.salary_text_raw,
      currency: candidate.salary_currency,
      min: minAmt,
      max: maxAmt,
      period: candidate.salary_period,
    });

    const cleanedDescription = stripHtmlToText(
      ((candidate as any).description_raw || candidate.description_clean || "").toString(),
    ).trim();
    const formattedDescription = formatSourcedDescription(((candidate as any).description_raw || candidate.description_clean || "").toString());
    const category = inferCategory(candidate);
    if (
      !isOnNicheJob({
        title: candidate.title,
        category,
        description: formattedDescription || cleanedDescription,
      })
    ) {
      skipped += 1;
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({
          publish_status: "skipped_not_eligible",
          publish_notes: "Skipped: outside CareersPal niche (Ops / Systems / Automation / RevOps / Product Ops / Chief of Staff).",
        })
        .eq("id", candidate.id);
      results.push({ candidateId: candidate.id, status: "skipped", reason: "off_niche" });
      continue;
    }
    const toolHits = extractTools(cleanedDescription);
    const emp = detectEmploymentType({
      title: candidate.title,
      description: formattedDescription || cleanedDescription,
      locationText: candidate.location_text,
      remotePolicy: candidate.remote_policy,
      headerText: atsType,
    });
    const notion = detectNotionSignal({ title: candidate.title, description: formattedDescription || cleanedDescription, tools: toolHits });
    const keywords = notion.notion_heavy ? "notion-heavy" : null;

    // For parity with manual admin posts, copy safe company fields onto the job row as well.
    // (Company pages can still render even if company record is sparse.)
    let companyForJob: { website?: string | null; logo_url?: string | null; description?: string | null } | null = null;
    try {
      const { data } = await sb.from("companies").select("website,logo_url,description").eq("id", companyId).maybeSingle();
      companyForJob = (data as any) || null;
    } catch {
      companyForJob = null;
    }

    const jobInsert = {
      company_id: companyId,
      title: (candidate.title || "").trim() || "Untitled role",
      description: formattedDescription || cleanedDescription || "",
      location: candidate.location_text || null,
      remote_policy:
        inferWorkMode({
          title: candidate.title,
          remotePolicy: candidate.remote_policy,
          location: candidate.location_text,
          description: formattedDescription || cleanedDescription,
        }) || candidate.remote_policy || null,
      type: emp.type || null,
      salary: salaryText || null,
      salary_min: minAmt || null,
      salary_max: maxAmt || null,
      salary_currency: candidate.salary_currency || null,
      posted_at_text: candidate.posted_at ? new Date(candidate.posted_at).toISOString().slice(0, 10) : null,
      timestamp: Number.isFinite(timestamp) ? Math.floor(timestamp) : now,
      category,
      apply_url: applyUrl,
      company_description: (() => {
        const desc = (companyForJob?.description || "").toString().trim();
        if (!desc || isBoilerplateDescription(desc) || isForeignCompanyBlurb(desc, candidate.company_name)) return null;
        return desc;
      })(),
      company_website: (() => {
        const raw = ((companyForJob?.website || "").toString().trim() || derivedCompanyWebsite || src?.companies?.website || "").trim();
        if (!raw) return null;
        try {
          const host = new URL(raw.startsWith("http") ? raw : `https://${raw}`).hostname;
          if (isNotCompanyWebsiteHost(host)) return null;
        } catch {
          return null;
        }
        return raw;
      })(),
      logo_url: (companyForJob?.logo_url || "").toString().trim() || src?.companies?.logo_url || derivedLogoUrl || null,
      tags: toolHits.length > 0 ? toolHits : null,
      tools: toolHits.length > 0 ? toolHits : null,
      benefits: null,
      keywords,
      match_score: null,
      is_featured: false,
      status: "published",
      created_by: actorId,
      published_at: new Date().toISOString(),
      origin: sourcedOriginFromSourceType(candidate.source_type),
      content_hash: sourcedPatch.content_hash,
      ...(sourcedPatch.hours_per_week != null ? { hours_per_week: sourcedPatch.hours_per_week } : {}),
    };

    try {
      let created = await sb.from("jobs").insert(jobInsert).select("id").single();
      if (created.error && /hours_per_week|origin/i.test(created.error.message || "")) {
        const { hours_per_week: _hours, origin: _origin, ...withoutOptional } = jobInsert;
        const retryRow = /hours_per_week/i.test(created.error.message || "") ? { ...withoutOptional, origin: jobInsert.origin } : withoutOptional;
        const row = /origin/i.test(created.error.message || "") ? withoutOptional : retryRow;
        created = await sb.from("jobs").insert(row).select("id").single();
      }
      const newJob = created.data;
      const jErr = created.error;
      if (jErr || !newJob?.id) {
        const detail = (jErr?.message || "no id").replace(/\s+/g, " ").slice(0, 240);
        throw new Error(`job_insert_failed: ${detail}`);
      }
      await sb
        .from("jobs")
        .update({ origin: sourcedOriginFromSourceType(candidate.source_type) })
        .eq("id", newJob.id);

      await sb
        .from("sourcing_sourced_job_candidates")
        .update({
          published_job_id: newJob.id,
          published_at: new Date().toISOString(),
          publish_status: "auto_published",
          publish_notes: `Auto-published via policy v1. score=${scoreTotal}.`,
        })
        .eq("id", candidate.id);

      await sb.from("audit_logs").insert({
        actor_id: actorId,
        job_id: newJob.id,
        action: "sourcing_auto_publish",
        metadata: {
          candidate_id: candidate.id,
          source_id: candidate.source_id,
          source_type: candidate.source_type,
          score_total: scoreTotal,
          decision,
          dedupe_confidence: dupConfidence,
        },
      });

      published += 1;
      results.push({
        candidateId: candidate.id,
        status: "published",
        jobId: newJob.id,
        title: candidate.title,
        location: candidate.location_text,
        remotePolicy: jobInsert.remote_policy,
        type: jobInsert.type,
      });
    } catch (e) {
      failed += 1;
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({ publish_status: "failed", publish_notes: e instanceof Error ? e.message : "Publish failed." })
        .eq("id", candidate.id);
      results.push({
        candidateId: candidate.id,
        status: "failed",
        error: e instanceof Error ? e.message.slice(0, 240) : "Publish failed.",
      });
    }
  }

  return {
    processed: rows.length,
    published,
    skipped,
    failed,
    minScore: AUTO_PUBLISH_MIN_SCORE,
    supportedSources: Array.from(SUPPORTED_SOURCE_TYPES),
    skipReasons: countPublishOutcomes(results),
    results: results.slice(0, 50),
  };
}

