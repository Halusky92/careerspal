import { cursorAdvanced, parseRefreshCursor } from "./refreshCursor";

export const SLICE_BUDGET_MS = 45_000;
export const FULL_BUDGET_MS = 240_000;
export const SALARY_DAILY_CAP = 8;
export const SALARY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const REFRESH_DUE_MS = 24 * 60 * 60 * 1000;
export const REFRESH_CEILING_MS = 48 * 60 * 60 * 1000;
export const SOURCING_DAY_TIME_ZONE = "Europe/Bratislava";
export const SLOT_FAILED_ATTEMPT_CAP = 2;
export const SLOT_RESUME_CAP = 2;
export const SLOT_ATTEMPT_CAP = 5;
export const REFRESH_SLOT_BUDGET_MS = 54 * 60 * 1000;
export const REFRESH_SLICE_MS = 23_500;
export const FAILURE_COOLDOWN_AFTER_2_MS = 60 * 60 * 1000;
export const FAILURE_COOLDOWN_AFTER_4_MS = 3 * 60 * 60 * 1000;
export const FAILURE_COOLDOWN_AFTER_6_MS = 6 * 60 * 60 * 1000;
export const FAILURE_COOLDOWN_AFTER_8_MS = 12 * 60 * 60 * 1000;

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
  failedAttemptsSinceSuccess?: number;
  partialAttemptsSinceSuccess?: number;
  failedAttemptsThisSlot?: number;
  partialAttemptsThisSlot?: number;
  resumeContinuationsThisSlot?: number;
  lastFailedAt?: string | null;
  lastPartialAt?: string | null;
  cooldownUntil?: string | null;
  retryAfterUntil?: string | null;
  resumePartial?: boolean;
  cursorProgressed?: boolean;
  attemptsThisSlot?: number;
};

export type SourceRunRef = {
  sourceId: string;
  startedAt: string;
  status: string | null;
  fetchedCount?: number | null;
  httpSummary?: unknown;
  errorSummary?: string | null;
};

function parseTime(iso: string | null | undefined) {
  if (!iso) return NaN;
  return Date.parse(iso);
}

function runCursor(run: SourceRunRef) {
  return parseRefreshCursor(run.httpSummary);
}

function isResumePartial(run: SourceRunRef, previousPartial: SourceRunRef | null) {
  if ((run.status || "") !== "partial") return false;
  return cursorAdvanced(previousPartial ? runCursor(previousPartial) : null, runCursor(run));
}

function isFailedAttempt(run: SourceRunRef, previousPartial: SourceRunRef | null) {
  const status = run.status || "";
  if (status === "failed") return true;
  return status === "partial" && !isResumePartial(run, previousPartial);
}

function retryAfterUntilFromRun(run: SourceRunRef | undefined): string | null {
  if (!run?.httpSummary || typeof run.httpSummary !== "object") return null;
  const until = (run.httpSummary as { retryAfterUntil?: unknown }).retryAfterUntil;
  return typeof until === "string" && until ? until : null;
}

/** Cooldown after repeated failures. One failure can still retry in the same slot. */
export function failureCooldownMs(consecutiveFailures: number) {
  if (consecutiveFailures < 2) return 0;
  if (consecutiveFailures < 4) return FAILURE_COOLDOWN_AFTER_2_MS;
  if (consecutiveFailures < 6) return FAILURE_COOLDOWN_AFTER_4_MS;
  if (consecutiveFailures < 8) return FAILURE_COOLDOWN_AFTER_6_MS;
  return FAILURE_COOLDOWN_AFTER_8_MS;
}

function cooldownUntilIso(lastFailedAt: string | null, consecutiveFailures: number) {
  const wait = failureCooldownMs(consecutiveFailures);
  const failedMs = parseTime(lastFailedAt);
  if (!wait || !Number.isFinite(failedMs)) return null;
  return new Date(failedMs + wait).toISOString();
}

/** Latest attempt and latest successful fetch per board. Success means status=success. */
export function sourceAttemptsFromRuns(
  sourceIds: readonly string[],
  runs: readonly SourceRunRef[],
  now: Date = new Date(),
): SourceAttempt[] {
  const bySource = new Map<string, SourceRunRef[]>();
  for (const run of runs) {
    if (!Number.isFinite(parseTime(run.startedAt))) continue;
    const list = bySource.get(run.sourceId) || [];
    list.push(run);
    bySource.set(run.sourceId, list);
  }
  const slotStartMs = refreshSlotStart(now).getTime();
  return sourceIds.map((id) => {
    const history = (bySource.get(id) || []).slice().sort((a, b) => parseTime(b.startedAt) - parseTime(a.startedAt));
    const latest = history[0];
    let lastSuccessAt: string | null = null;
    let failedAttemptsSinceSuccess = 0;
    let partialAttemptsSinceSuccess = 0;
    let failedAttemptsThisSlot = 0;
    let partialAttemptsThisSlot = 0;
    let lastFailedAt: string | null = null;
    let lastPartialAt: string | null = null;
    let previousPartial: SourceRunRef | null = null;
    let previousAttempt: SourceRunRef | null = null;
    let attemptsThisSlot = 0;
    let resumeContinuationsThisSlot = 0;
    const chronological = history.slice().reverse();
    for (const run of chronological) {
      if ((run.status || "") === "success") {
        lastSuccessAt = run.startedAt;
        previousPartial = null;
        previousAttempt = run;
        failedAttemptsSinceSuccess = 0;
        partialAttemptsSinceSuccess = 0;
        failedAttemptsThisSlot = 0;
        partialAttemptsThisSlot = 0;
        attemptsThisSlot = 0;
        resumeContinuationsThisSlot = 0;
        lastFailedAt = null;
        lastPartialAt = null;
        continue;
      }
      const startedMs = parseTime(run.startedAt);
      if (isResumePartial(run, previousPartial)) {
        partialAttemptsSinceSuccess += 1;
        lastPartialAt = run.startedAt;
        if (startedMs >= slotStartMs) {
          partialAttemptsThisSlot += 1;
          attemptsThisSlot += 1;
          if ((previousAttempt?.status || "") === "partial") resumeContinuationsThisSlot += 1;
        }
        previousPartial = run;
        previousAttempt = run;
        continue;
      }
      if (!isFailedAttempt(run, previousPartial)) continue;
      failedAttemptsSinceSuccess += 1;
      lastFailedAt = run.startedAt;
      previousAttempt = run;
      if (startedMs >= slotStartMs) {
        failedAttemptsThisSlot += 1;
        attemptsThisSlot += 1;
      }
    }
    const priorPartial = history.slice(1).find((run) => (run.status || "") === "partial") || null;
    const latestFailed = history.find((run) => (run.status || "") === "failed" || ((run.status || "") === "partial" && !parseRefreshCursor(run.httpSummary)));
    const resumePartial = latest ? isResumePartial(latest, priorPartial) : false;
    return {
      id,
      lastSuccessAt,
      lastAttemptAt: latest?.startedAt || null,
      lastStatus: latest?.status || null,
      failedAttemptsSinceSuccess,
      partialAttemptsSinceSuccess,
      failedAttemptsThisSlot,
      partialAttemptsThisSlot,
      lastFailedAt,
      lastPartialAt,
      cooldownUntil: cooldownUntilIso(lastFailedAt, failedAttemptsSinceSuccess),
      retryAfterUntil: latest && !resumePartial && ((latest.status || "") === "failed" || (latest.status || "") === "partial")
        ? retryAfterUntilFromRun(latestFailed || latest)
        : null,
      resumePartial,
      cursorProgressed: resumePartial,
      resumeContinuationsThisSlot,
      attemptsThisSlot,
    };
  });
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

function stillCoolingDown(source: SourceAttempt, nowMs: number) {
  const cooldownMs = parseTime(source.cooldownUntil);
  if (Number.isFinite(cooldownMs) && nowMs < cooldownMs) return true;
  const retryMs = parseTime(source.retryAfterUntil);
  if (Number.isFinite(retryMs) && nowMs < retryMs) return true;
  return false;
}

function slotFailureCapReached(source: SourceAttempt) {
  return (source.failedAttemptsThisSlot || 0) >= SLOT_FAILED_ATTEMPT_CAP;
}

function slotResumeCapReached(source: SourceAttempt) {
  return (source.resumeContinuationsThisSlot || 0) >= SLOT_RESUME_CAP;
}

function slotAttemptCapReached(source: SourceAttempt) {
  return (source.attemptsThisSlot || 0) >= SLOT_ATTEMPT_CAP;
}

function eligibleForRefresh(source: SourceAttempt, nowMs: number) {
  if (slotAttemptCapReached(source)) return false;
  if (source.resumePartial) {
    if (!source.cursorProgressed) return false;
    if (slotResumeCapReached(source)) return false;
    const retryMs = parseTime(source.retryAfterUntil);
    return !(Number.isFinite(retryMs) && nowMs < retryMs);
  }
  if (stillCoolingDown(source, nowMs)) return false;
  const failedLike = source.lastStatus === "failed" || (source.lastStatus === "partial" && !source.resumePartial);
  if (failedLike && slotFailureCapReached(source)) return false;
  if (source.lastStatus === "partial" || source.lastStatus === "failed") {
    if (source.lastStatus === "failed") {
      const successMs = parseTime(source.lastSuccessAt);
      if (Number.isFinite(successMs) && nowMs - successMs < REFRESH_DUE_MS) return false;
    }
    return true;
  }
  const successMs = parseTime(source.lastSuccessAt);
  if (!Number.isFinite(successMs)) return true;
  return nowMs - successMs >= REFRESH_DUE_MS;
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

/** Slot windows start at :30 Europe/Bratislava, matching the 00:30, 01:30 and 02:30 runs. */
export function refreshSlotStart(now: Date, timeZone = SOURCING_DAY_TIME_ZONE) {
  const offset = zonedOffsetMs(now, timeZone);
  const local = new Date(now.getTime() + offset);
  let year = local.getUTCFullYear();
  let month = local.getUTCMonth();
  let day = local.getUTCDate();
  let hour = local.getUTCHours();
  if (local.getUTCMinutes() < 30) {
    hour -= 1;
    if (hour < 0) {
      hour = 23;
      const previous = new Date(Date.UTC(year, month, day) - 24 * 60 * 60 * 1000);
      year = previous.getUTCFullYear();
      month = previous.getUTCMonth();
      day = previous.getUTCDate();
    }
  }
  const localSlot = Date.UTC(year, month, day, hour, 30, 0);
  const guess = new Date(localSlot - offset);
  return new Date(localSlot - zonedOffsetMs(guess, timeZone));
}

/**
 * Refresh queue ordered by the oldest successful fetch.
 * Never fetched comes first. A new Bratislava day does not reset the tail.
 * Boards with no successful fetch for 48 hours stay ahead of newer boards.
 * A failed or partial board is retried later so it cannot block the others.
 * A board may fail at most twice in one slot. Repeated failures cool down across slots.
 * A partial result with real cursor progress resumes later and does not count as a failure.
 * A board may resume at most twice in one slot, and may take at most 5 attempts in that slot.
 * After the resume cap, the cursor stays and the next eligible slot continues.
 */
export function sourcesDueForRefresh(sources: SourceAttempt[], now: Date, limit: number): string[] {
  const nowMs = now.getTime();
  const pending = sources.filter((source) => eligibleForRefresh(source, nowMs));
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
