export const COVERAGE_HOUR_MS = 60 * 60 * 1000;
export const COVERAGE_DAY_MS = 24 * COVERAGE_HOUR_MS;
export const BOARD_COVERAGE_ACTION = "sourcing_board_coverage";

export type CoverageTrigger = "slot" | "morning" | "manual";

export type CoverageSource = {
  id: string;
  name: string;
};

export type CoverageRun = {
  sourceId: string;
  startedAt: string;
  status: string | null;
};

export type CoverageJob = {
  lastSeenAt: string | null;
};

export type BoardCoverageSnapshot = {
  recorded_at: string;
  trigger: CoverageTrigger;
  workflow_success_is_not_coverage: true;
  enabled_allowed_boards: number;
  successful_fetches_24h: number;
  successful_fetches_48h: number;
  coverage_24h: number;
  coverage_48h: number;
  complete_24h: boolean;
  complete_48h: boolean;
  partial: number;
  failed: number;
  no_fetch_24h: number;
  no_fetch_48h: number;
  no_fetch_72h: number;
  oldest_last_fetch: string | null;
  oldest_last_fetch_board: string | null;
  published_sourced_jobs: number;
  published_sourced_unseen_48h: number;
  published_sourced_unseen_7d: number;
  seed_remaining: number | null;
  seed_error: string | null;
};

export function parseCoverageTrigger(value: string | null | undefined): CoverageTrigger {
  if (value === "slot" || value === "morning") return value;
  return "manual";
}

function parseTime(iso: string | null | undefined) {
  if (!iso) return NaN;
  return Date.parse(iso);
}

function ratio(part: number, total: number) {
  if (total <= 0) return 0;
  return Math.round((part / total) * 10000) / 10000;
}

function unseenSince(lastSeenAt: string | null | undefined, cutoffMs: number) {
  const seen = parseTime(lastSeenAt);
  return !Number.isFinite(seen) || seen < cutoffMs;
}

/** Latest run per board. Coverage later counts only status=success inside the window. */
export function latestRunsBySource(runs: readonly CoverageRun[]) {
  const latest = new Map<string, CoverageRun>();
  for (const run of runs) {
    const started = parseTime(run.startedAt);
    if (!Number.isFinite(started)) continue;
    const previous = latest.get(run.sourceId);
    if (!previous || started > parseTime(previous.startedAt)) latest.set(run.sourceId, run);
  }
  return latest;
}

function hasSuccessfulFetchSince(runs: readonly CoverageRun[], sourceId: string, cutoffMs: number) {
  for (const run of runs) {
    if (run.sourceId !== sourceId) continue;
    if ((run.status || "") !== "success") continue;
    const started = parseTime(run.startedAt);
    if (Number.isFinite(started) && started >= cutoffMs) return true;
  }
  return false;
}

/**
 * Real board coverage. A finished workflow is ignored.
 * Successful fetch means a sourcing_source_runs row with status=success.
 */
export function summarizeBoardCoverage(args: {
  now: Date;
  trigger?: CoverageTrigger;
  sources: readonly CoverageSource[];
  runs: readonly CoverageRun[];
  jobs: readonly CoverageJob[];
  seedRemaining?: number | null;
  seedError?: string | null;
}): BoardCoverageSnapshot {
  const nowMs = args.now.getTime();
  const cutoff24 = nowMs - COVERAGE_DAY_MS;
  const cutoff48 = nowMs - 2 * COVERAGE_DAY_MS;
  const cutoff72 = nowMs - 3 * COVERAGE_DAY_MS;
  const cutoff7d = nowMs - 7 * COVERAGE_DAY_MS;
  const latest = latestRunsBySource(args.runs);

  let successful24 = 0;
  let successful48 = 0;
  let partial = 0;
  let failed = 0;
  let noFetch24 = 0;
  let noFetch48 = 0;
  let noFetch72 = 0;
  let oldestAt: string | null = null;
  let oldestBoard: string | null = null;
  let oldestMs = Number.POSITIVE_INFINITY;
  let sawNeverFetched = false;

  for (const source of args.sources) {
    if (hasSuccessfulFetchSince(args.runs, source.id, cutoff24)) successful24 += 1;
    if (hasSuccessfulFetchSince(args.runs, source.id, cutoff48)) successful48 += 1;

    const last = latest.get(source.id) || null;
    const lastMs = last ? parseTime(last.startedAt) : NaN;
    const status = last?.status || null;
    if (status === "partial") partial += 1;
    if (status === "failed") failed += 1;

    if (!Number.isFinite(lastMs) || lastMs < cutoff24) noFetch24 += 1;
    if (!Number.isFinite(lastMs) || lastMs < cutoff48) noFetch48 += 1;
    if (!Number.isFinite(lastMs) || lastMs < cutoff72) noFetch72 += 1;

    if (!Number.isFinite(lastMs)) {
      if (!sawNeverFetched || source.name.localeCompare(oldestBoard || "") < 0) {
        sawNeverFetched = true;
        oldestAt = null;
        oldestBoard = source.name;
        oldestMs = Number.NEGATIVE_INFINITY;
      }
      continue;
    }
    if (sawNeverFetched) continue;
    if (lastMs < oldestMs || (lastMs === oldestMs && source.name.localeCompare(oldestBoard || "") < 0)) {
      oldestMs = lastMs;
      oldestAt = last!.startedAt;
      oldestBoard = source.name;
    }
  }

  let unseen48 = 0;
  let unseen7d = 0;
  for (const job of args.jobs) {
    if (unseenSince(job.lastSeenAt, cutoff48)) unseen48 += 1;
    if (unseenSince(job.lastSeenAt, cutoff7d)) unseen7d += 1;
  }

  const enabled = args.sources.length;
  return {
    recorded_at: args.now.toISOString(),
    trigger: args.trigger || "manual",
    workflow_success_is_not_coverage: true,
    enabled_allowed_boards: enabled,
    successful_fetches_24h: successful24,
    successful_fetches_48h: successful48,
    coverage_24h: ratio(successful24, enabled),
    coverage_48h: ratio(successful48, enabled),
    complete_24h: enabled > 0 && successful24 === enabled,
    complete_48h: enabled > 0 && successful48 === enabled,
    partial,
    failed,
    no_fetch_24h: noFetch24,
    no_fetch_48h: noFetch48,
    no_fetch_72h: noFetch72,
    oldest_last_fetch: oldestAt,
    oldest_last_fetch_board: oldestBoard,
    published_sourced_jobs: args.jobs.length,
    published_sourced_unseen_48h: unseen48,
    published_sourced_unseen_7d: unseen7d,
    seed_remaining: typeof args.seedRemaining === "number" ? args.seedRemaining : null,
    seed_error: args.seedError ? String(args.seedError) : null,
  };
}
