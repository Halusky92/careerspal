export const SLICE_BUDGET_MS = 45_000;
export const FULL_BUDGET_MS = 240_000;
export const SALARY_DAILY_CAP = 8;
export const SALARY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const REFRESH_DUE_MS = 24 * 60 * 60 * 1000;
export const REFRESH_CEILING_MS = 48 * 60 * 60 * 1000;
export const SOURCING_DAY_TIME_ZONE = "Europe/Bratislava";

export type SliceMode = "refresh" | "salary" | "full";

export function parseSliceMode(value: string | null | undefined): SliceMode {
  if (value === "salary") return "salary";
  if (value === "full") return "full";
  return "refresh";
}

export function sliceBudgetMs(mode: SliceMode) {
  return mode === "full" ? FULL_BUDGET_MS : SLICE_BUDGET_MS;
}

export function sliceExpired(deadline: number | null | undefined, now = Date.now()) {
  return typeof deadline === "number" && now >= deadline;
}

export type SourceAttempt = {
  id: string;
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  lastStatus: string | null;
};

export type SourceRunRef = {
  sourceId: string;
  startedAt: string;
  status: string | null;
};

function parseTime(iso: string | null | undefined) {
  if (!iso) return NaN;
  return Date.parse(iso);
}

/** Latest attempt and latest successful fetch per board. Success means status=success. */
export function sourceAttemptsFromRuns(sourceIds: readonly string[], runs: readonly SourceRunRef[]): SourceAttempt[] {
  const latest = new Map<string, SourceRunRef>();
  const lastSuccess = new Map<string, string>();
  for (const run of runs) {
    const started = parseTime(run.startedAt);
    if (!Number.isFinite(started)) continue;
    const previous = latest.get(run.sourceId);
    if (!previous || started > parseTime(previous.startedAt)) latest.set(run.sourceId, run);
    if ((run.status || "") !== "success") continue;
    const previousSuccess = lastSuccess.get(run.sourceId);
    if (!previousSuccess || started > parseTime(previousSuccess)) lastSuccess.set(run.sourceId, run.startedAt);
  }
  return sourceIds.map((id) => ({
    id,
    lastSuccessAt: lastSuccess.get(id) || null,
    lastAttemptAt: latest.get(id)?.startedAt || null,
    lastStatus: latest.get(id)?.status || null,
  }));
}

function lastSuccessMs(source: SourceAttempt) {
  const ms = parseTime(source.lastSuccessAt);
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
}

function lastAttemptMs(source: SourceAttempt) {
  const ms = parseTime(source.lastAttemptAt);
  return Number.isFinite(ms) ? ms : 0;
}

function retryLater(source: SourceAttempt) {
  return source.lastStatus === "failed" || source.lastStatus === "partial";
}

function overdueCeiling(source: SourceAttempt, nowMs: number) {
  const successMs = lastSuccessMs(source);
  return successMs === Number.NEGATIVE_INFINITY || nowMs - successMs >= REFRESH_CEILING_MS;
}

function compareRefreshQueue(a: SourceAttempt, b: SourceAttempt, nowMs: number) {
  const retry = Number(retryLater(a)) - Number(retryLater(b));
  if (retry !== 0) return retry;
  if (retryLater(a)) {
    const attempt = lastAttemptMs(a) - lastAttemptMs(b);
    if (attempt !== 0) return attempt;
  }
  const ceiling = Number(!overdueCeiling(a, nowMs)) - Number(!overdueCeiling(b, nowMs));
  if (ceiling !== 0) return ceiling;
  const age = lastSuccessMs(a) - lastSuccessMs(b);
  if (age !== 0) return age;
  return a.id.localeCompare(b.id);
}

/** Local calendar day in Europe/Bratislava, including the summer offset. */
export function sourcingDayKey(now: Date, timeZone = SOURCING_DAY_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function zonedOffsetMs(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(now);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value || "0");
  const hour = value("hour") === 24 ? 0 : value("hour");
  const asUtc = Date.UTC(value("year"), value("month") - 1, value("day"), hour, value("minute"), value("second"));
  return asUtc - now.getTime();
}

/** UTC instant when the current Bratislava calendar day began. */
export function sourcingDayStart(now: Date, timeZone = SOURCING_DAY_TIME_ZONE) {
  const offset = zonedOffsetMs(now, timeZone);
  const local = new Date(now.getTime() + offset);
  const midnightUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const guess = new Date(midnightUtc - offset);
  return new Date(midnightUtc - zonedOffsetMs(guess, timeZone));
}

/**
 * Refresh queue ordered by the oldest successful fetch.
 * Never fetched comes first. A new Bratislava day does not reset the tail.
 * Boards with no successful fetch for 48 hours stay ahead of newer boards.
 * A failed or partial board is retried later so it cannot block the others.
 */
export function sourcesDueForRefresh(sources: SourceAttempt[], now: Date, limit: number): string[] {
  const nowMs = now.getTime();
  const pending = sources.filter((source) => {
    if (source.lastStatus === "partial") return true;
    const successMs = parseTime(source.lastSuccessAt);
    if (!Number.isFinite(successMs)) return true;
    return nowMs - successMs >= REFRESH_DUE_MS;
  });
  pending.sort((a, b) => compareRefreshQueue(a, b, nowMs));
  return pending.slice(0, Math.max(0, limit)).map((source) => source.id);
}

export function salaryAttemptIso(provenance: unknown): string | null {
  if (!provenance || typeof provenance !== "object") return null;
  const record = provenance as {
    salary_enrichment_attempt?: { attempted_at?: unknown };
    salary_enrichment?: { fetched_at?: unknown; fetchedAt?: unknown };
  };
  const ts =
    record.salary_enrichment_attempt?.attempted_at ||
    record.salary_enrichment?.fetched_at ||
    record.salary_enrichment?.fetchedAt ||
    null;
  return typeof ts === "string" && ts ? ts : null;
}

export function salaryLookupDue(provenance: unknown, nowMs: number, cooldownMs = SALARY_COOLDOWN_MS) {
  const iso = salaryAttemptIso(provenance);
  if (!iso || cooldownMs <= 0) return true;
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return true;
  return nowMs - at >= cooldownMs;
}

export type SalaryCandidateRef = { sourceId: string; provenance: unknown };

/** One company per slice, at most SALARY_DAILY_CAP page lookups per company per Bratislava day. */
export function chooseSalarySource(
  rows: SalaryCandidateRef[],
  enabledIds: string[],
  nowMs: number,
  cooldownMs = SALARY_COOLDOWN_MS,
  dailyCap = SALARY_DAILY_CAP,
): string | null {
  const enabled = new Set(enabledIds);
  const dayMs = sourcingDayStart(new Date(nowMs)).getTime();
  const attemptsToday = new Map<string, number>();
  const due: string[] = [];
  for (const row of rows) {
    if (!enabled.has(row.sourceId)) continue;
    const iso = salaryAttemptIso(row.provenance);
    const at = iso ? Date.parse(iso) : NaN;
    if (Number.isFinite(at) && at >= dayMs) attemptsToday.set(row.sourceId, (attemptsToday.get(row.sourceId) || 0) + 1);
    if (!salaryLookupDue(row.provenance, nowMs, cooldownMs)) continue;
    if (!due.includes(row.sourceId)) due.push(row.sourceId);
  }
  return due.find((sourceId) => (attemptsToday.get(sourceId) || 0) < dailyCap) || null;
}

const SKIP_REASON_ORDER = [
  "salary_missing",
  "salary_range_missing",
  "salary_zero",
  "off_niche_title",
  "onsite_only",
  "hybrid_not_remote",
  "outside_us",
  "geo_unconfirmed",
  "apply_missing",
  "description_thin",
  "apply_dead",
  "score_below_min",
  "decision",
];

/** One skipped job counts once, so the reason totals match the skipped total. */
export function countPublishOutcomes(results: Array<{ status?: string; reason?: string | string[] }>) {
  const reasons: Record<string, number> = {};
  for (const row of results) {
    if (row.status !== "skipped") continue;
    const list = (Array.isArray(row.reason) ? row.reason : row.reason ? [row.reason] : []).map(String);
    const key =
      SKIP_REASON_ORDER.find((name) => list.some((item) => item === name || item.startsWith(`${name}(`) || item.startsWith(`${name}:`))) ||
      list[0] ||
      "other";
    reasons[key] = (reasons[key] || 0) + 1;
  }
  return reasons;
}

export function shouldReopenUnpublishedCandidate(args: {
  publishedJobId: string | null;
  previousHash: string | null;
  nextHash: string | null;
}) {
  if (args.publishedJobId) return false;
  if (!args.previousHash || !args.nextHash) return false;
  return args.previousHash !== args.nextHash;
}

/** Runs each batch, then stops before the next one once the slice deadline has passed. */
export async function forEachBatch<T>(
  items: readonly T[],
  size: number,
  deadline: number | null | undefined,
  fn: (batch: T[]) => Promise<void>,
): Promise<{ stopped: boolean }> {
  const step = Math.max(1, size);
  for (let index = 0; index < items.length; index += step) {
    if (sliceExpired(deadline)) return { stopped: true };
    await fn(items.slice(index, index + step));
  }
  return { stopped: false };
}
