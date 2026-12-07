import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAshbyJobBoard, inferAshbyBoardTokenFromUrl } from "../connectors/ashby";
import { fetchLeverPostings, inferLeverBoardTokenFromUrl } from "../connectors/lever";
import { fetchSmartRecruitersPostings, inferSmartRecruitersBoardTokenFromUrl, listSmartRecruitersPostingIds } from "../connectors/smartrecruiters";
import { fetchWorkableBoard, inferWorkableBoardTokenFromUrl } from "../connectors/workable";
import { sha256Json } from "../connectors/greenhouse";
import { idsToFetch, loadKnownExternalIds } from "./newJobIds";
import { upsertRawJobsByHash } from "./rawIngest";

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

function keepFresh(jobs: ListedJob[], known: Set<string>, listedIds = jobs.map((job) => job.externalId)) {
  const fresh = new Set(idsToFetch(listedIds, known));
  return { listedIds, jobs: jobs.filter((job) => fresh.has(job.externalId)), detailFailures: 0 };
}

export async function ingestAshbyRawJobs(sb: AdminSb, args: { sourceId?: string | null }) {
  return ingestBoardList(sb, {
    sourceType: "ashby",
    sourceId: args.sourceId,
    resolveToken: (s) => (s.ats_identifier || "").trim() || inferAshbyBoardTokenFromUrl(s.normalized_url) || null,
    fetchBoard: async (token, known) => {
      const jobs = await fetchAshbyJobBoard(token);
      return keepFresh(
        jobs.map((job) => ({
          externalId: String(job.id),
          title: job.title || null,
          jobUrl: job.jobUrl || job.applyUrl || null,
          payload: job,
        })),
        known,
      );
    },
  });
}

export async function ingestSmartRecruitersRawJobs(sb: AdminSb, args: { sourceId?: string | null }) {
  return ingestBoardList(sb, {
    sourceType: "smartrecruiters",
    sourceId: args.sourceId,
    resolveToken: (s) => (s.ats_identifier || "").trim() || inferSmartRecruitersBoardTokenFromUrl(s.normalized_url) || null,
    fetchBoard: async (token, known) => {
      const listedIds = await listSmartRecruitersPostingIds(token);
      const fresh = idsToFetch(listedIds, known);
      let detailFailures = 0;
      const jobs: ListedJob[] = [];
      if (fresh.length > 0) {
        try {
          const postings = await fetchSmartRecruitersPostings(token, fresh);
          for (const job of postings) {
            const id = String(job.id || "").trim();
            if (!id) continue;
            jobs.push({
              externalId: id,
              title: job.name || null,
              jobUrl: job.postingUrl || job.applyUrl || null,
              payload: job,
            });
          }
        } catch {
          detailFailures = fresh.length;
        }
      }
      return { listedIds, jobs, detailFailures };
    },
  });
}

export async function ingestLeverRawJobs(sb: AdminSb, args: { sourceId?: string | null }) {
  return ingestBoardList(sb, {
    sourceType: "lever",
    sourceId: args.sourceId,
    resolveToken: (s) => (s.ats_identifier || "").trim() || inferLeverBoardTokenFromUrl(s.normalized_url) || null,
    fetchBoard: async (token, known) => {
      const jobs = await fetchLeverPostings(token);
      return keepFresh(
        jobs.map((job) => ({
          externalId: String(job.id),
          title: job.text || null,
          jobUrl: job.hostedUrl || job.applyUrl || null,
          payload: job,
        })),
        known,
      );
    },
  });
}

export async function ingestWorkableRawJobs(sb: AdminSb, args: { sourceId?: string | null }) {
  return ingestBoardList(sb, {
    sourceType: "workable",
    sourceId: args.sourceId,
    resolveToken: (s) => (s.ats_identifier || "").trim() || inferWorkableBoardTokenFromUrl(s.normalized_url) || null,
    fetchBoard: async (token, known) => {
      const jobs = await fetchWorkableBoard(token);
      return keepFresh(
        jobs.map((job) => ({
          externalId: String(job.shortcode || ""),
          title: job.title || null,
          jobUrl: job.url || job.application_url || null,
          payload: job,
        })),
        known,
      );
    },
  });
}

async function ingestBoardList(
  sb: AdminSb,
  args: {
    sourceType: "ashby" | "lever" | "smartrecruiters" | "workable";
    sourceId?: string | null;
    resolveToken: (source: SourceRow) => string | null;
    fetchBoard: (
      token: string,
      known: Set<string>,
    ) => Promise<{ listedIds: string[]; jobs: ListedJob[]; detailFailures: number }>;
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
        status: "failed",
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

    try {
      const known = await loadKnownExternalIds(sb, s.id);
      const board = await args.fetchBoard(token, known);
      const rows = board.jobs.map((job) => ({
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

      const hashWrite =
        rows.length > 0
          ? await upsertRawJobsByHash(sb, rows)
          : { inserted: 0, updated: 0, unchanged: 0 };
      const insertedCount = hashWrite.inserted + hashWrite.updated;
      const skippedCount = hashWrite.unchanged;
      const status = "success";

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
            error_summary: board.detailFailures > 0 ? `Detail fetch failures: ${board.detailFailures}` : null,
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
        externalIds: board.listedIds,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : `${args.sourceType} run failed`;
      if (/\(404\)/.test(msg) || /Missing .* board token/.test(msg)) {
        await disableBrokenSource(sb, s.id);
      }
      if (runId) {
        await sb
          .from("sourcing_source_runs")
          .update({ status: "failed", finished_at: new Date().toISOString(), error_summary: msg })
          .eq("id", runId);
      }
      results.push({ sourceId: s.id, runId, status: "failed", error: msg, fetchedCount: 0, externalIds: [] });
    }
  }

  return { ran: results.length, results };
}
