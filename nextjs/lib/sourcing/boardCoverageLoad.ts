import type { SupabaseClient } from "@supabase/supabase-js";
import { isSourcedListing } from "../jobs/applyLinkHealth";
import { PUBLIC_ATS_SOURCE_TYPES } from "./config";
import { SOURCING_SEED_BOARDS } from "./seedBoards";
import { seedBoardNeedsWrite, sourceRunConfirmsDeadAts, type StoredSeedSource } from "./pipeline/seedSlice";
import {
  BOARD_COVERAGE_ACTION,
  summarizeBoardCoverage,
  type BoardCoverageSnapshot,
  type CoverageJob,
  type CoverageRun,
  type CoverageSource,
  type CoverageTrigger,
} from "./boardCoverage";

const PAGE = 1000;

type SourceRow = {
  id: string;
  display_name: string | null;
  source_type: string | null;
  validation_state: string | null;
  enabled: boolean | null;
  ats_identifier: string | null;
  normalized_url: string | null;
  company_id: string | null;
};

type RunRow = {
  source_id: string;
  started_at: string;
  status: string | null;
  error_summary?: string | null;
};

type JobRow = {
  id: string;
  origin: string | null;
  apply_url: string | null;
  plan_price: number | null;
  stripe_payment_status: string | null;
  last_seen_at: string | null;
};

async function loadPages<T>(load: (from: number, to: number) => Promise<T[]>) {
  const rows: T[] = [];
  for (let from = 0; from < 50_000; from += PAGE) {
    const page = await load(from, from + PAGE - 1);
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows;
}

function runsCoverWindow(runs: CoverageRun[], cutoffMs: number) {
  if (runs.length === 0) return true;
  const oldestLoaded = Date.parse(runs[runs.length - 1]?.startedAt || "");
  return Number.isFinite(oldestLoaded) && oldestLoaded < cutoffMs;
}

function toStoredSeed(row: SourceRow, confirmedDead = false): StoredSeedSource {
  return {
    atsIdentifier: row.ats_identifier,
    normalizedUrl: row.normalized_url,
    enabled: row.enabled === true,
    validationState: String(row.validation_state || ""),
    sourceType: String(row.source_type || ""),
    companyId: row.company_id,
    confirmedDead,
  };
}

export async function loadBoardCoverageInputs(sb: SupabaseClient) {
  const sourceRows = await loadPages<SourceRow>(async (from, to) => {
    const { data, error } = await sb
      .from("sourcing_sources")
      .select("id,display_name,source_type,validation_state,enabled,ats_identifier,normalized_url,company_id")
      .order("id", { ascending: true })
      .range(from, to);
    if (error) throw new Error("Unable to load sources for coverage.");
    return (data as SourceRow[] | null) || [];
  });

  const enabledAllowed = sourceRows.filter(
    (row) =>
      row.enabled === true &&
      row.validation_state === "allowed" &&
      (PUBLIC_ATS_SOURCE_TYPES as readonly string[]).includes(String(row.source_type || "")),
  );
  const sources: CoverageSource[] = enabledAllowed.map((row) => ({
    id: row.id,
    name: (row.display_name || "").trim() || row.id,
  }));
  const enabledIds = new Set(sources.map((source) => source.id));

  const runs: CoverageRun[] = [];
  const seenLatest = new Set<string>();
  for (let from = 0; from < 50_000; from += PAGE) {
    const { data, error } = await sb
      .from("sourcing_source_runs")
      .select("source_id,started_at,status")
      .order("started_at", { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) throw new Error("Unable to load source runs for coverage.");
    const page = (data as RunRow[] | null) || [];
    for (const row of page) {
      if (!enabledIds.has(row.source_id)) continue;
      runs.push({ sourceId: row.source_id, startedAt: row.started_at, status: row.status });
      seenLatest.add(row.source_id);
    }
    if (page.length < PAGE) break;
    if (seenLatest.size === enabledIds.size && runsCoverWindow(runs, Date.now() - 2 * 24 * 60 * 60 * 1000)) break;
  }

  const jobRows = await loadPages<JobRow>(async (from, to) => {
    const { data, error } = await sb
      .from("jobs")
      .select("id,origin,apply_url,plan_price,stripe_payment_status,last_seen_at")
      .eq("status", "published")
      .order("id", { ascending: true })
      .range(from, to);
    if (error) throw new Error("Unable to load published jobs for coverage.");
    return (data as JobRow[] | null) || [];
  });
  const jobs: CoverageJob[] = jobRows
    .filter((row) =>
      isSourcedListing({
        id: row.id,
        origin: row.origin,
        apply_url: row.apply_url,
        plan_price: row.plan_price,
        stripe_payment_status: row.stripe_payment_status,
      }),
    )
    .map((row) => ({ lastSeenAt: row.last_seen_at }));

  const disabledSeedIds = sourceRows.filter((row) => row.enabled !== true).map((row) => row.id);
  const deadIds = new Set<string>();
  if (disabledSeedIds.length > 0) {
    const latestDead = new Map<string, RunRow>();
    for (let index = 0; index < disabledSeedIds.length; index += PAGE) {
      const chunk = disabledSeedIds.slice(index, index + PAGE);
      const { data, error } = await sb
        .from("sourcing_source_runs")
        .select("source_id,started_at,status,error_summary")
        .in("source_id", chunk)
        .order("started_at", { ascending: false });
      if (error) throw new Error("Unable to load disabled source runs for coverage.");
      for (const row of (data as RunRow[] | null) || []) {
        if (!latestDead.has(row.source_id)) latestDead.set(row.source_id, row);
      }
    }
    for (const [sourceId, run] of latestDead) {
      if (sourceRunConfirmsDeadAts(run.status, run.error_summary)) deadIds.add(sourceId);
    }
  }
  const stored = sourceRows.map((row) => toStoredSeed(row, deadIds.has(row.id)));
  const seedRemaining = SOURCING_SEED_BOARDS.filter((board) => seedBoardNeedsWrite(board, stored)).length;

  const { data: pipelineRows, error: pipelineError } = await sb
    .from("audit_logs")
    .select("metadata,created_at")
    .eq("action", "sourcing_greenhouse_pipeline_run")
    .order("created_at", { ascending: false })
    .limit(1);
  if (pipelineError) throw new Error("Unable to load the last pipeline seed state.");
  const metadata = ((pipelineRows || [])[0] as { metadata?: { seed_error?: unknown } } | undefined)?.metadata;
  const seedError = typeof metadata?.seed_error === "string" && metadata.seed_error.trim() ? metadata.seed_error : null;

  return { sources, runs, jobs, seedRemaining, seedError };
}

export async function recordBoardCoverage(
  sb: SupabaseClient,
  args: { trigger: CoverageTrigger; now?: Date },
): Promise<BoardCoverageSnapshot> {
  const now = args.now || new Date();
  const inputs = await loadBoardCoverageInputs(sb);
  const snapshot = summarizeBoardCoverage({
    now,
    trigger: args.trigger,
    sources: inputs.sources,
    runs: inputs.runs,
    jobs: inputs.jobs,
    seedRemaining: inputs.seedRemaining,
    seedError: inputs.seedError,
  });
  const { error } = await sb.from("audit_logs").insert({
    actor_id: null,
    action: BOARD_COVERAGE_ACTION,
    metadata: snapshot,
  });
  if (error) throw new Error("Unable to record board coverage.");
  return snapshot;
}
