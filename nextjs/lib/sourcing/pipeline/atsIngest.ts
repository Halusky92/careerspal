import type { SupabaseClient } from "@supabase/supabase-js";
import { failureHttpSummary, shouldResumeAfterError } from "../connectors/atsHttp";
import { fetchAshbyJobBoard, inferAshbyBoardTokenFromUrl } from "../connectors/ashby";
import { fetchLeverPostings, inferLeverBoardTokenFromUrl } from "../connectors/lever";
import {
  fetchSmartRecruitersPosting,
  inferSmartRecruitersBoardTokenFromUrl,
  listSmartRecruitersBoard,
} from "../connectors/smartrecruiters";
import { fetchWorkableJobDetail, fetchWorkableJobList, inferWorkableBoardTokenFromUrl, mergeWorkableDetail } from "../connectors/workable";
import { sha256Json } from "../connectors/greenhouse";
import { titleNeedsBoardDetail } from "../../nicheScope";
import { idsToFetch, loadKnownExternalIds, loadPublishedExternalIds } from "./newJobIds";
import { canSkipPublishedDetailFetch, loadPublishedSkipIndex, type PublishedSkipRow } from "./hashSkip";
import { upsertRawJobsByHash } from "./rawIngest";
import { forEachBatch } from "./slice";
import { buildRefreshCursor, continuePendingIds, parseRefreshCursor, type RefreshCursor } from "./refreshCursor";

type AdminSb = SupabaseClient<any, "public", any>;

type SourceRow = {
  id: string;
  base_url: string;
  normalized_url: string;
  ats_identifier: string | null;
  display_name?: string | null;
};

async function disableBrokenSource(sb: AdminSb, sourceId: string) {
  await sb.from("sourcing_sources").update({ enabled: false }).eq("id", sourceId);
}

type ListedJob = { externalId: string; title: string | null; jobUrl: string | null; payload: unknown };

function keepFresh(
  jobs: ListedJob[],
  known: Set<string>,
  listedIds = jobs.map((job) => job.externalId),
  refresh: ReadonlySet<string> = new Set(),
) {
  const fresh = new Set(idsToFetch(listedIds, known, refresh));
  return { listedIds, jobs: jobs.filter((job) => fresh.has(job.externalId) && titleNeedsBoardDetail(job.title)) };
}

type FetchContext = {
  deadline?: number | null;
  cursor?: RefreshCursor | null;
  skipIndex: Map<string, PublishedSkipRow>;
  onJobs: (jobs: ListedJob[]) => Promise<void>;
};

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

function publishedRefreshIds(
  published: Set<string>,
  skipIndex: Map<string, PublishedSkipRow>,
  listed: Array<{ externalId: string; payload?: unknown }>,
  hashListedPayload: boolean,
) {
  const refresh = new Set<string>();
  for (const id of published) {
    const skip = skipIndex.get(id);
    const listedJob = listed.find((job) => job.externalId === id);
    if (
      skip &&
      listedJob &&
      canSkipPublishedDetailFetch({
        published: true,
        hasCandidate: true,
        storedRulesId: skip.storedRulesId,
        returnedAfterAbsence: skip.missingBoardStreak > 0,
        storedHash: skip.rawHash,
        candidateHash: skip.candidateHash,
        listHash: hashListedPayload ? sha256Json(listedJob.payload) : null,
      })
    ) {
      continue;
    }
    refresh.add(id);
  }
  return refresh;
}

function resumeLater(message: string, madeProgress: boolean) {
  return shouldResumeAfterError(message, madeProgress);
}

export async function ingestAshbyRawJobs(
  sb: AdminSb,
  args: { sourceId?: string | null; deadline?: number | null; refreshExternalIds?: readonly string[] },
) {
  const refresh = new Set((args.refreshExternalIds || []).map((id) => id.trim()).filter(Boolean));
  return ingestBoardList(sb, {
    sourceType: "ashby",
    sourceId: args.sourceId,
    deadline: args.deadline,
    resolveToken: (s) => (s.ats_identifier || "").trim() || inferAshbyBoardTokenFromUrl(s.normalized_url) || null,
    fetchBoard: async (token, known, ctx, published) => {
      const jobs = await fetchAshbyJobBoard(token);
      const listed = jobs.map((job) => ({
        externalId: String(job.id),
        title: job.title || null,
        jobUrl: job.jobUrl || job.applyUrl || null,
        payload: job,
      }));
      const refreshIds = new Set([...refresh, ...publishedRefreshIds(published, ctx.skipIndex, listed, true)]);
      const fresh = keepFresh(
        listed,
        known,
        jobs.map((job) => String(job.id)),
        refreshIds,
      );
      if (fresh.jobs.length > 0) await ctx.onJobs(fresh.jobs);
      return { listedIds: fresh.listedIds, detailFailures: 0, incomplete: false };
    },
  });
}

export async function ingestSmartRecruitersRawJobs(sb: AdminSb, args: { sourceId?: string | null; deadline?: number | null }) {
  return ingestBoardList(sb, {
    sourceType: "smartrecruiters",
    sourceId: args.sourceId,
    deadline: args.deadline,
    resolveToken: (s) => (s.ats_identifier || "").trim() || inferSmartRecruitersBoardTokenFromUrl(s.normalized_url) || null,
    fetchBoard: async (token, known, ctx, published) => {
      const listed = await listSmartRecruitersBoard(token);
      const listedIds = listed.map((job) => job.id);
      const freshIds = continuePendingIds(idsToFetch(listedIds, known, published), ctx.cursor || null);
      const freshSet = new Set(freshIds);
      const fresh = listed.filter((job) => freshSet.has(job.id) && titleNeedsBoardDetail(job.name));
      let detailFailures = 0;
      const processedIds = [...(ctx.cursor?.processedIds || [])];
      const batch = await forEachBatch(fresh, 4, ctx.deadline, async (jobs) => {
        const detailed = await Promise.all(
          jobs.map(async (job) => {
            try {
              const posting = await fetchSmartRecruitersPosting(token, job.id);
              return { job, posting, ok: true as const };
            } catch {
              return { job, posting: null, ok: false as const };
            }
          }),
        );
        detailFailures += detailed.filter((item) => !item.ok).length;
        const rows: ListedJob[] = [];
        for (const item of detailed) {
          if (!item.ok || !item.posting) continue;
          if (item.posting.active === false) continue;
          const id = String(item.posting.id || item.job.id).trim();
          if (!id) continue;
          rows.push({
            externalId: id,
            title: item.posting.name || item.job.name || null,
            jobUrl: item.posting.postingUrl || item.posting.applyUrl || null,
            payload: item.posting,
          });
        }
        if (rows.length > 0) await ctx.onJobs(rows);
        for (const item of detailed) {
          if (item.ok && item.posting) processedIds.push(String(item.posting.id || item.job.id));
        }
      });
      const pendingIds = fresh.map((job) => job.id).filter((id) => !processedIds.includes(id));
      return {
        listedIds,
        detailFailures,
        incomplete: batch.stopped || pendingIds.length > 0,
        cursor: buildRefreshCursor({
          listedCount: listedIds.length,
          processedIds,
          pendingIds,
          ingestDone: !batch.stopped && pendingIds.length === 0,
        }),
      };
    },
  });
}

export async function ingestLeverRawJobs(sb: AdminSb, args: { sourceId?: string | null; deadline?: number | null }) {
  return ingestBoardList(sb, {
    sourceType: "lever",
    sourceId: args.sourceId,
    deadline: args.deadline,
    resolveToken: (s) => (s.ats_identifier || "").trim() || inferLeverBoardTokenFromUrl(s.normalized_url) || null,
    fetchBoard: async (token, known, ctx, published) => {
      const jobs = await fetchLeverPostings(token);
      const listed = jobs.map((job) => ({
        externalId: String(job.id),
        title: job.text || null,
        jobUrl: job.hostedUrl || job.applyUrl || null,
        payload: job,
      }));
      const fresh = keepFresh(
        listed,
        known,
        jobs.map((job) => String(job.id)),
        publishedRefreshIds(published, ctx.skipIndex, listed, true),
      );
      if (fresh.jobs.length > 0) await ctx.onJobs(fresh.jobs);
      return { listedIds: fresh.listedIds, detailFailures: 0, incomplete: false };
    },
  });
}

export async function ingestWorkableRawJobs(sb: AdminSb, args: { sourceId?: string | null; deadline?: number | null }) {
  return ingestBoardList(sb, {
    sourceType: "workable",
    sourceId: args.sourceId,
    deadline: args.deadline,
    resolveToken: (s) => (s.ats_identifier || "").trim() || inferWorkableBoardTokenFromUrl(s.normalized_url) || null,
    fetchBoard: async (token, known, ctx, published) => {
      const listed = await fetchWorkableJobList(token);
      const listedIds = listed.map((job) => String(job.shortcode || "").trim()).filter(Boolean);
      const freshIds = continuePendingIds(idsToFetch(listedIds, known, published), ctx.cursor || null);
      const freshSet = new Set(freshIds);
      const fresh = listed.filter((job) => freshSet.has(String(job.shortcode || "").trim()) && titleNeedsBoardDetail(job.title));
      let detailFailures = 0;
      const processedIds = [...(ctx.cursor?.processedIds || [])];
      const batch = await forEachBatch(fresh, 4, ctx.deadline, async (jobs) => {
        const detailed = await Promise.all(
          jobs.map(async (job) => {
            const id = String(job.shortcode || "").trim();
            try {
              const detail = await fetchWorkableJobDetail(token, id);
              return { job, detail, ok: Boolean(detail) };
            } catch {
              return { job, detail: null, ok: false };
            }
          }),
        );
        detailFailures += detailed.filter((item) => !item.ok).length;
        const rows: ListedJob[] = [];
        for (const item of detailed) {
          if (!item.ok || !item.detail) continue;
          const merged = mergeWorkableDetail(item.job, item.detail);
          const id = String(merged.shortcode || "").trim();
          if (!id) continue;
          rows.push({
            externalId: id,
            title: merged.title || null,
            jobUrl: merged.url || merged.application_url || null,
            payload: merged,
          });
        }
        if (rows.length > 0) await ctx.onJobs(rows);
        for (const item of detailed) {
          const id = String(item.job.shortcode || "").trim();
          if (item.ok && id) processedIds.push(id);
        }
      });
      const pendingIds = fresh.map((job) => String(job.shortcode || "").trim()).filter((id) => id && !processedIds.includes(id));
      return {
        listedIds,
        detailFailures,
        incomplete: batch.stopped || pendingIds.length > 0,
        cursor: buildRefreshCursor({
          listedCount: listedIds.length,
          processedIds,
          pendingIds,
          ingestDone: !batch.stopped && pendingIds.length === 0,
        }),
      };
    },
  });
}

async function ingestBoardList(
  sb: AdminSb,
  args: {
    sourceType: "ashby" | "lever" | "smartrecruiters" | "workable";
    sourceId?: string | null;
    deadline?: number | null;
    resolveToken: (source: SourceRow) => string | null;
    fetchBoard: (
      token: string,
      known: Set<string>,
      ctx: FetchContext,
      published: Set<string>,
    ) => Promise<{ listedIds: string[]; detailFailures: number; incomplete: boolean; cursor?: RefreshCursor }>;
  },
) {
  const sourceId = (args.sourceId || "").trim() || null;
  let query = sb
    .from("sourcing_sources")
    .select("id,base_url,normalized_url,ats_identifier,display_name")
    .eq("source_type", args.sourceType)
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
    const token = args.resolveToken(s);
    if (!token) {
      if (runId) {
        await sb
          .from("sourcing_source_runs")
          .update({ status: "failed", finished_at: new Date().toISOString(), error_summary: `Missing ${args.sourceType} board token.` })
          .eq("id", runId);
      }
      results.push({ sourceId: s.id, status: "failed", error: "Missing board token." });
      continue;
    }

    let insertedCount = 0;
    let skippedCount = 0;
    let listedCount = 0;
    try {
      const known = await loadKnownExternalIds(sb, s.id);
      const published = await loadPublishedExternalIds(sb, s.id);
      const skipIndex = await loadPublishedSkipIndex(sb, s.id);
      const resumeCursor = await loadResumeCursor(sb, s.id, runId);
      const board = await args.fetchBoard(token, known, {
        deadline: args.deadline,
        cursor: resumeCursor,
        skipIndex,
        onJobs: async (jobs) => {
          const rows = jobs.map((job) => ({
            source_id: s.id,
            source_run_id: runId,
            source_type: args.sourceType,
            source_url: s.normalized_url,
            external_job_id: job.externalId,
            job_url: job.jobUrl,
            title: job.title,
            raw_payload: job.payload,
            payload_hash: sha256Json(job.payload),
            fetched_at: new Date().toISOString(),
          }));
          if (rows.length === 0) return;
          const hashWrite = await upsertRawJobsByHash(sb, rows);
          insertedCount += hashWrite.inserted + hashWrite.updated;
          skippedCount += hashWrite.unchanged;
        },
      }, published);
      listedCount = board.listedIds.length;
      const status = board.incomplete ? "partial" : "success";

      if (runId) {
        await sb
          .from("sourcing_source_runs")
          .update({
            status,
            finished_at: new Date().toISOString(),
            fetched_count: board.listedIds.length,
            new_raw_count: insertedCount,
            inserted_count: insertedCount,
            skipped_count: skippedCount,
            error_summary: board.incomplete
              ? "Stopped before the time limit. The next slice resumes this board."
              : board.detailFailures > 0
                ? `Detail fetch failures: ${board.detailFailures}`
                : null,
            http_summary: {
              fetchedCount: board.listedIds.length,
              insertedCount,
              skippedCount,
              detailFailures: board.detailFailures,
              cursor:
                board.cursor ||
                buildRefreshCursor({
                  listedCount: board.listedIds.length,
                  processedIds: board.listedIds,
                  pendingIds: [],
                  ingestDone: !board.incomplete,
                }),
            },
          })
          .eq("id", runId);
      }
      results.push({
        sourceId: s.id,
        runId,
        status,
        fetchedCount: board.listedIds.length,
        insertedCount,
        skippedCount,
        detailFailures: board.detailFailures,
        incomplete: board.incomplete,
        externalIds: board.listedIds,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : `${args.sourceType} run failed`;
      const madeProgress = listedCount > 0 || insertedCount > 0 || skippedCount > 0;
      const retry = resumeLater(msg, madeProgress);
      if (!retry && (/\(404\)/.test(msg) || /Missing .* board token/.test(msg))) {
        await disableBrokenSource(sb, s.id);
      }
      if (runId) {
        await sb
          .from("sourcing_source_runs")
          .update({
            status: retry ? "partial" : "failed",
            finished_at: new Date().toISOString(),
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
                    listedCount,
                    processedIds: [],
                    pendingIds: [],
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
