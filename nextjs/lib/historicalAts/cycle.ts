import { boardKey } from "./identity";
import type { HistoricalBoard } from "./evaluate";
import { HISTORICAL_SLICE_DAYS } from "./slice";

export const CYCLE_GROUPS = HISTORICAL_SLICE_DAYS;
export const CURSOR_SCHEMA = 1;
export const BOARD_RESCAN_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const SCAN_LEASE_MS = 240 * 60 * 1000;
export const WORKABLE_RATE_SCHEMA = 1;

export type GroupStatus = "pending" | "in_progress" | "complete";

export type ScanCursor = {
  schema: typeof CURSOR_SCHEMA;
  cycle_id: number;
  group_index: number;
  group_status: GroupStatus;
  groups: string[][];
  groups_complete: boolean[];
  done_keys: string[];
  cycle_done_keys: string[];
  retry_keys: string[];
  deferred_keys: string[];
  last_success_at: Record<string, string>;
  run_id: string | null;
  lease_until: string | null;
  updated_at: string;
  migrated_from_day_index?: number | null;
};

export type WorkableRateState = {
  schema: typeof WORKABLE_RATE_SCHEMA;
  last_request_at: string | null;
  cooldown_until: string | null;
  stop_reason: string | null;
  retry_after: string | null;
};

export type CursorRestore = {
  cursor: ScanCursor | null;
  corrupt: boolean;
  missing: boolean;
};

const GROUP_STATUSES = new Set<GroupStatus>(["pending", "in_progress", "complete"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || !item.trim()) return null;
    if (seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

function asBoolArray(value: unknown, length: number): boolean[] | null {
  if (!Array.isArray(value) || value.length !== length) return null;
  if (value.some((item) => typeof item !== "boolean")) return null;
  return value as boolean[];
}

export function emptyWorkableRateState(): WorkableRateState {
  return {
    schema: WORKABLE_RATE_SCHEMA,
    last_request_at: null,
    cooldown_until: null,
    stop_reason: null,
    retry_after: null,
  };
}

export function parseWorkableRateState(raw: unknown): WorkableRateState | null {
  if (!isRecord(raw)) return null;
  if (raw.schema !== WORKABLE_RATE_SCHEMA) return null;
  const last = raw.last_request_at;
  const cooldown = raw.cooldown_until;
  if (last != null && typeof last !== "string") return null;
  if (cooldown != null && typeof cooldown !== "string") return null;
  if (raw.stop_reason != null && typeof raw.stop_reason !== "string") return null;
  if (raw.retry_after != null && typeof raw.retry_after !== "string") return null;
  return {
    schema: WORKABLE_RATE_SCHEMA,
    last_request_at: typeof last === "string" ? last : null,
    cooldown_until: typeof cooldown === "string" ? cooldown : null,
    stop_reason: typeof raw.stop_reason === "string" ? raw.stop_reason : null,
    retry_after: typeof raw.retry_after === "string" ? raw.retry_after : null,
  };
}

export function freezeCycleGroups(registry: HistoricalBoard[]): string[][] {
  const groups = Array.from({ length: CYCLE_GROUPS }, () => [] as string[]);
  const seen = new Set<string>();
  registry.forEach((board, index) => {
    const key = boardKey(board);
    if (!key || seen.has(key)) return;
    seen.add(key);
    groups[index % CYCLE_GROUPS].push(key);
  });
  return groups;
}

export function parseScanCursor(raw: unknown): ScanCursor | null {
  if (!isRecord(raw)) return null;
  if (raw.schema !== CURSOR_SCHEMA) return null;
  const cycleId = Number(raw.cycle_id);
  const groupIndex = Number(raw.group_index);
  if (!Number.isInteger(cycleId) || cycleId < 1) return null;
  if (!Number.isInteger(groupIndex) || groupIndex < 0 || groupIndex >= CYCLE_GROUPS) return null;
  if (typeof raw.group_status !== "string" || !GROUP_STATUSES.has(raw.group_status as GroupStatus)) return null;
  if (!Array.isArray(raw.groups) || raw.groups.length !== CYCLE_GROUPS) return null;
  const groups: string[][] = [];
  for (const group of raw.groups) {
    const keys = asStringArray(group);
    if (!keys) return null;
    groups.push(keys);
  }
  const complete = asBoolArray(raw.groups_complete, CYCLE_GROUPS);
  const done = asStringArray(raw.done_keys);
  const cycleDone = asStringArray(raw.cycle_done_keys);
  const retry = asStringArray(raw.retry_keys);
  const deferred = asStringArray(raw.deferred_keys);
  if (!complete || !done || !cycleDone || !retry || !deferred) return null;
  if (!isRecord(raw.last_success_at)) return null;
  const lastSuccess: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw.last_success_at)) {
    if (typeof value !== "string" || !value.trim()) return null;
    lastSuccess[key] = value;
  }
  if (raw.run_id != null && typeof raw.run_id !== "string") return null;
  if (raw.lease_until != null && typeof raw.lease_until !== "string") return null;
  if (typeof raw.updated_at !== "string" || !raw.updated_at.trim()) return null;
  return {
    schema: CURSOR_SCHEMA,
    cycle_id: cycleId,
    group_index: groupIndex,
    group_status: raw.group_status as GroupStatus,
    groups,
    groups_complete: complete,
    done_keys: done,
    cycle_done_keys: cycleDone,
    retry_keys: retry,
    deferred_keys: deferred,
    last_success_at: lastSuccess,
    run_id: typeof raw.run_id === "string" ? raw.run_id : null,
    lease_until: typeof raw.lease_until === "string" ? raw.lease_until : null,
    updated_at: raw.updated_at,
    migrated_from_day_index:
      typeof raw.migrated_from_day_index === "number" && Number.isInteger(raw.migrated_from_day_index)
        ? raw.migrated_from_day_index
        : null,
  };
}

export function restoreScanCursor(candidates: unknown[]): CursorRestore {
  let sawCorrupt = false;
  for (const candidate of candidates) {
    if (candidate == null) continue;
    const parsed = parseScanCursor(candidate);
    if (parsed) return { cursor: parsed, corrupt: sawCorrupt, missing: false };
    sawCorrupt = true;
  }
  return { cursor: null, corrupt: sawCorrupt, missing: !sawCorrupt };
}

export function startCycle(args: {
  registry: HistoricalBoard[];
  cycleId: number;
  groupIndex?: number;
  lastSuccessAt?: Record<string, string>;
  now: string;
  migratedFromDayIndex?: number | null;
  completedGroups?: number[];
}): ScanCursor {
  const groups = freezeCycleGroups(args.registry);
  const complete = Array.from({ length: CYCLE_GROUPS }, (_, index) => (args.completedGroups || []).includes(index));
  const groupIndex = ((args.groupIndex ?? 0) % CYCLE_GROUPS + CYCLE_GROUPS) % CYCLE_GROUPS;
  return {
    schema: CURSOR_SCHEMA,
    cycle_id: args.cycleId,
    group_index: groupIndex,
    group_status: complete[groupIndex] ? "complete" : "pending",
    groups,
    groups_complete: complete,
    done_keys: [],
    cycle_done_keys: [],
    retry_keys: [],
    deferred_keys: [],
    last_success_at: { ...(args.lastSuccessAt || {}) },
    run_id: null,
    lease_until: null,
    updated_at: args.now,
    migrated_from_day_index: args.migratedFromDayIndex ?? null,
  };
}

export function migrateCursorFromDayIndex(args: {
  dayIndex: number;
  registry: HistoricalBoard[];
  lastSuccessAt?: Record<string, string>;
  now: string;
}): ScanCursor {
  const day = ((Math.floor(args.dayIndex) % CYCLE_GROUPS) + CYCLE_GROUPS) % CYCLE_GROUPS;
  return startCycle({
    registry: args.registry,
    cycleId: 1,
    groupIndex: (day + 1) % CYCLE_GROUPS,
    lastSuccessAt: args.lastSuccessAt,
    now: args.now,
    migratedFromDayIndex: day,
    completedGroups: [day],
  });
}

export function leaseIsHeld(args: {
  cursor: ScanCursor;
  nowMs: number;
  currentRunId: string | null;
  ownerStillRunning: boolean;
}): boolean {
  if (!args.cursor.run_id || !args.cursor.lease_until) return false;
  if (args.currentRunId && args.cursor.run_id === args.currentRunId) return false;
  const until = Date.parse(args.cursor.lease_until);
  if (!Number.isFinite(until) || until <= args.nowMs) return false;
  return args.ownerStillRunning;
}

export function acquireLease(cursor: ScanCursor, runId: string | null, now: string, leaseMs = SCAN_LEASE_MS): ScanCursor {
  const started = Date.parse(now);
  const until = new Date((Number.isFinite(started) ? started : Date.now()) + leaseMs).toISOString();
  return {
    ...cursor,
    run_id: runId,
    lease_until: until,
    group_status: cursor.group_status === "complete" ? "pending" : cursor.group_status,
    updated_at: now,
  };
}

export function releaseLease(cursor: ScanCursor, now: string): ScanCursor {
  return {
    ...cursor,
    run_id: null,
    lease_until: null,
    updated_at: now,
  };
}

export function boardInCooldown(lastSuccessAt: Record<string, string>, key: string, nowMs: number, cooldownMs = BOARD_RESCAN_COOLDOWN_MS) {
  const stamp = lastSuccessAt[key];
  if (!stamp) return false;
  const at = Date.parse(stamp);
  if (!Number.isFinite(at)) return false;
  return nowMs - at < cooldownMs;
}

export function boardsFromFrozenGroup(args: {
  registry: HistoricalBoard[];
  keys: string[];
}): HistoricalBoard[] {
  const byKey = new Map(args.registry.map((board) => [boardKey(board), board]));
  const out: HistoricalBoard[] = [];
  for (const key of args.keys) {
    const board = byKey.get(key);
    if (board) out.push(board);
  }
  return out;
}

export function remainingGroupBoards(args: {
  cursor: ScanCursor;
  registry: HistoricalBoard[];
  nowMs: number;
}): { boards: HistoricalBoard[]; cooldown: HistoricalBoard[]; retry: HistoricalBoard[]; done: number } {
  const keys = args.cursor.groups[args.cursor.group_index] || [];
  const done = new Set([...args.cursor.done_keys, ...args.cursor.cycle_done_keys]);
  const deferred = new Set(args.cursor.deferred_keys);
  const retryKeys = new Set(args.cursor.retry_keys);
  const boards: HistoricalBoard[] = [];
  const cooldown: HistoricalBoard[] = [];
  const retry: HistoricalBoard[] = [];
  let doneCount = 0;
  for (const board of boardsFromFrozenGroup({ registry: args.registry, keys })) {
    const key = boardKey(board);
    if (done.has(key) || deferred.has(key)) {
      doneCount += 1;
      continue;
    }
    if (retryKeys.has(key)) {
      retry.push(board);
      continue;
    }
    if (boardInCooldown(args.cursor.last_success_at, key, args.nowMs)) {
      cooldown.push(board);
      continue;
    }
    boards.push(board);
  }
  return { boards, cooldown, retry, done: doneCount };
}

export function markBoardDone(cursor: ScanCursor, key: string, now: string, success: boolean): ScanCursor {
  const done = new Set(cursor.done_keys);
  const cycleDone = new Set(cursor.cycle_done_keys);
  const retry = new Set(cursor.retry_keys);
  const deferred = new Set(cursor.deferred_keys);
  done.add(key);
  cycleDone.add(key);
  retry.delete(key);
  deferred.delete(key);
  const lastSuccess = { ...cursor.last_success_at };
  if (success) lastSuccess[key] = now;
  return {
    ...cursor,
    group_status: "in_progress",
    done_keys: [...done],
    cycle_done_keys: [...cycleDone],
    retry_keys: [...retry],
    deferred_keys: [...deferred],
    last_success_at: lastSuccess,
    updated_at: now,
  };
}

export function markBoardRetry(cursor: ScanCursor, key: string, now: string): ScanCursor {
  if (cursor.done_keys.includes(key) || cursor.deferred_keys.includes(key)) return cursor;
  const retry = new Set(cursor.retry_keys);
  retry.add(key);
  return {
    ...cursor,
    group_status: "in_progress",
    retry_keys: [...retry],
    updated_at: now,
  };
}

export function markBoardDeferred(cursor: ScanCursor, key: string, now: string): ScanCursor {
  const done = new Set(cursor.done_keys);
  const retry = new Set(cursor.retry_keys);
  const deferred = new Set(cursor.deferred_keys);
  if (done.has(key)) return cursor;
  deferred.add(key);
  retry.delete(key);
  return {
    ...cursor,
    group_status: "in_progress",
    retry_keys: [...retry],
    deferred_keys: [...deferred],
    updated_at: now,
  };
}

export function groupIsProcessed(cursor: ScanCursor, registry: HistoricalBoard[], nowMs: number): boolean {
  const remaining = remainingGroupBoards({ cursor, registry, nowMs });
  return remaining.boards.length === 0 && remaining.cooldown.length === 0;
}

export function completeCurrentGroup(cursor: ScanCursor, now: string): ScanCursor {
  const complete = [...cursor.groups_complete];
  complete[cursor.group_index] = true;
  return {
    ...cursor,
    groups_complete: complete,
    group_status: "complete",
    updated_at: now,
  };
}

export function allGroupsProcessed(cursor: ScanCursor): boolean {
  return cursor.groups_complete.length === CYCLE_GROUPS && cursor.groups_complete.every(Boolean);
}

export function advanceAfterGroup(args: {
  cursor: ScanCursor;
  registry: HistoricalBoard[];
  now: string;
}): ScanCursor {
  if (!allGroupsProcessed(args.cursor)) {
    let next = (args.cursor.group_index + 1) % CYCLE_GROUPS;
    for (let step = 0; step < CYCLE_GROUPS; step += 1) {
      if (!args.cursor.groups_complete[next]) break;
      next = (next + 1) % CYCLE_GROUPS;
    }
    return {
      ...args.cursor,
      group_index: next,
      group_status: "pending",
      done_keys: [],
      cycle_done_keys: args.cursor.cycle_done_keys,
      retry_keys: args.cursor.retry_keys,
      deferred_keys: args.cursor.deferred_keys,
      updated_at: args.now,
    };
  }
  return startCycle({
    registry: args.registry,
    cycleId: args.cursor.cycle_id + 1,
    groupIndex: 0,
    lastSuccessAt: args.cursor.last_success_at,
    now: args.now,
  });
}

export function workableCooldownWaitMs(state: WorkableRateState, nowMs: number): number {
  if (!state.cooldown_until) return 0;
  const until = Date.parse(state.cooldown_until);
  if (!Number.isFinite(until)) return 0;
  return Math.max(0, until - nowMs);
}

export function workableGapWaitMs(state: WorkableRateState, nowMs: number, gapMs: number): number {
  if (!state.last_request_at) return 0;
  const last = Date.parse(state.last_request_at);
  if (!Number.isFinite(last)) return 0;
  return Math.max(0, last + gapMs - nowMs);
}

export function nextWorkableRateState(args: {
  previous: WorkableRateState;
  now: string;
  requested: boolean;
  cooldownUntil?: string | null;
  stopReason?: string | null;
  retryAfter?: string | null;
}): WorkableRateState {
  return {
    schema: WORKABLE_RATE_SCHEMA,
    last_request_at: args.requested ? args.now : args.previous.last_request_at,
    cooldown_until: args.cooldownUntil === undefined ? args.previous.cooldown_until : args.cooldownUntil,
    stop_reason: args.stopReason === undefined ? args.previous.stop_reason : args.stopReason,
    retry_after: args.retryAfter === undefined ? args.previous.retry_after : args.retryAfter,
  };
}

export function cooldownUntilFromStop(args: {
  nowMs: number;
  retryAfterHeader: string | null;
  fallbackMs: number;
}): string {
  const header = (args.retryAfterHeader || "").trim();
  if (/^\d+$/.test(header)) return new Date(args.nowMs + Number(header) * 1000).toISOString();
  const when = Date.parse(header);
  if (header && Number.isFinite(when)) return new Date(Math.max(args.nowMs, when)).toISOString();
  return new Date(args.nowMs + Math.max(0, args.fallbackMs)).toISOString();
}

export const BLOCKING_SCAN_WORKFLOWS = [
  "careerspal-historical-ats-auto-handoff.yml",
  "careerspal-historical-ats-handoff.yml",
  "careerspal-historical-ats-activation.yml",
] as const;

export function blockingWorkflowRunning(
  rows: Array<{ workflowName?: string; name?: string; path?: string; status?: string }>,
): string | null {
  for (const row of rows) {
    const status = (row.status || "").toLowerCase();
    if (status && status !== "in_progress" && status !== "queued" && status !== "waiting" && status !== "pending") continue;
    const blob = `${row.workflowName || ""} ${row.name || ""} ${row.path || ""}`.toLowerCase();
    for (const file of BLOCKING_SCAN_WORKFLOWS) {
      if (blob.includes(file.toLowerCase())) return file;
    }
    if (blob.includes("historical ats automatic handoff")) return "careerspal-historical-ats-auto-handoff.yml";
    if (blob.includes("historical ats handoff") && !blob.includes("automatic")) return "careerspal-historical-ats-handoff.yml";
    if (blob.includes("historical ats lasting activation") || blob.includes("historical ats activation")) {
      return "careerspal-historical-ats-activation.yml";
    }
  }
  return null;
}
