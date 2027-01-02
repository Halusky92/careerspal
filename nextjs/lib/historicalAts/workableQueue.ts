import { boardKey } from "./identity";

export const WORKABLE_QUEUE = {
  concurrency: 1,
  gap_ms: 1200,
  max_retries: 3,
  backoff_ms: [2000, 4000, 8000],
  max_wait_ms: 60_000,
  rescan_limit: 200,
  jitter_ratio: 0.25,
};

export type WorkableQueueConfig = {
  concurrency: number;
  gap_ms: number;
  max_retries: number;
  backoff_ms: number[];
  max_wait_ms: number;
  rescan_limit: number;
  jitter_ratio: number;
};

export type WorkableBoardRef = {
  ats: string;
  slug: string;
  region: string;
  company?: string | null;
};

export type UnreadWorkableBoard = {
  ats: string;
  slug: string;
  region: string;
  company: string;
  reason: "http_429" | "workable_cooldown";
  unread_since: string;
  last_deferred_at: string;
};

export type WorkableFetchResult = {
  ok: boolean;
  status: number | "timeout";
  retryAfter: string | null;
  error?: string;
};

export type WorkableQueueRun<T extends WorkableBoardRef> = {
  read: T[];
  failed: Array<T & { error: string; status: number | "timeout" | null }>;
  deferred: UnreadWorkableBoard[];
  retryAfterValues: Array<string | null>;
  http429: number;
  stopped: boolean;
  stopReason: "retry_after_exceeds_max" | "http_429_after_cooldown" | null;
};

function positiveInt(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.floor(parsed);
}

export function workableQueueConfig(env: Record<string, string | undefined> = process.env): WorkableQueueConfig {
  return {
    ...WORKABLE_QUEUE,
    max_wait_ms: positiveInt(env.HISTORICAL_ATS_WORKABLE_MAX_WAIT_MS, WORKABLE_QUEUE.max_wait_ms),
    rescan_limit: positiveInt(env.HISTORICAL_ATS_WORKABLE_RESCAN_LIMIT, WORKABLE_QUEUE.rescan_limit),
  };
}

export function retryAfterMs(header: string | null, now = Date.now()) {
  if (!header) return null;
  const text = header.trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) return Number(text) * 1000;
  const when = Date.parse(text);
  if (Number.isFinite(when)) return Math.max(0, when - now);
  return null;
}

export function withJitter(baseMs: number, random: () => number, ratio = WORKABLE_QUEUE.jitter_ratio) {
  const base = Math.max(0, baseMs);
  const jitter = Math.floor(base * Math.max(0, ratio) * Math.min(1, Math.max(0, random())));
  return base + jitter;
}

export function plannedWorkableWaitMs(args: {
  retryAfter: string | null;
  attempt: number;
  backoffMs?: number[];
  random?: () => number;
  now?: number;
  jitterRatio?: number;
}) {
  const headerMs = retryAfterMs(args.retryAfter, args.now);
  const backoff = args.backoffMs || WORKABLE_QUEUE.backoff_ms;
  const fallback = backoff[Math.min(Math.max(args.attempt, 0), backoff.length - 1)] || backoff[backoff.length - 1] || 0;
  const base = headerMs == null ? fallback : headerMs;
  return {
    headerMs,
    waitMs: withJitter(base, args.random || Math.random, args.jitterRatio),
    source: headerMs == null ? ("backoff" as const) : ("retry_after" as const),
  };
}

export function unreadFromPreviousErrors(
  errors: Array<{ ats?: string; slug?: string; region?: string; company?: string | null; error?: string | null }>,
  now: string,
): UnreadWorkableBoard[] {
  const rows: UnreadWorkableBoard[] = [];
  const seen = new Set<string>();
  for (const error of errors) {
    if ((error.ats || "") !== "workable") continue;
    const reason = (error.error || "").trim();
    if (reason !== "http_429" && reason !== "workable_cooldown") continue;
    const board = {
      ats: "workable",
      slug: String(error.slug || ""),
      region: String(error.region || "default"),
      company: (error.company || error.slug || "").trim() || String(error.slug || ""),
      reason: reason as UnreadWorkableBoard["reason"],
      unread_since: now,
      last_deferred_at: now,
    };
    const key = boardKey(board);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    rows.push(board);
  }
  return rows;
}

export function mergeUnreadBacklog(previous: UnreadWorkableBoard[], incoming: UnreadWorkableBoard[]) {
  const byKey = new Map<string, UnreadWorkableBoard>();
  for (const row of [...previous, ...incoming]) {
    if (row.ats !== "workable") continue;
    const key = boardKey(row);
    if (!key) continue;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, row);
      continue;
    }
    const existingSince = Date.parse(existing.unread_since);
    const nextSince = Date.parse(row.unread_since);
    const unreadSince =
      Number.isFinite(existingSince) && Number.isFinite(nextSince)
        ? existingSince <= nextSince
          ? existing.unread_since
          : row.unread_since
        : existing.unread_since || row.unread_since;
    byKey.set(key, {
      ...existing,
      ...row,
      unread_since: unreadSince,
      last_deferred_at: row.last_deferred_at || existing.last_deferred_at,
    });
  }
  return [...byKey.values()];
}

export function sortUnreadOldestFirst(rows: UnreadWorkableBoard[]) {
  return [...rows].sort((left, right) => {
    const leftMs = Date.parse(left.unread_since);
    const rightMs = Date.parse(right.unread_since);
    const leftSafe = Number.isFinite(leftMs) ? leftMs : Number.POSITIVE_INFINITY;
    const rightSafe = Number.isFinite(rightMs) ? rightMs : Number.POSITIVE_INFINITY;
    if (leftSafe !== rightSafe) return leftSafe - rightSafe;
    return boardKey(left).localeCompare(boardKey(right));
  });
}

export function selectWorkableScanBoards<T extends WorkableBoardRef>(args: {
  unread: UnreadWorkableBoard[];
  today: T[];
  registry: T[];
  rescanLimit: number;
}) {
  const registryByKey = new Map(args.registry.map((board) => [boardKey(board), board]));
  const todayByKey = new Map(args.today.map((board) => [boardKey(board), board]));
  const orderedUnread = sortUnreadOldestFirst(args.unread.filter((row) => row.ats === "workable"));
  const selectedUnread: T[] = [];
  const deferredUnread: UnreadWorkableBoard[] = [];
  const selectedKeys = new Set<string>();
  const unreadKeys = new Set<string>();
  // Keep the configured rescan_limit value. Oldest unread still fill the
  // Workable queue first; the existing HTTP 429 stop remains the per-run budget.
  const configuredLimit = Math.max(0, args.rescanLimit);
  for (const row of orderedUnread) {
    const key = boardKey(row);
    if (key) unreadKeys.add(key);
    const board = registryByKey.get(key) || todayByKey.get(key);
    if (!board) continue;
    if (selectedKeys.has(key)) continue;
    selectedKeys.add(key);
    selectedUnread.push(board);
  }
  const rest: T[] = [];
  for (const board of args.today) {
    if (board.ats !== "workable") continue;
    const key = boardKey(board);
    if (!key || selectedKeys.has(key) || unreadKeys.has(key)) continue;
    selectedKeys.add(key);
    rest.push(board);
  }
  return {
    boards: [...selectedUnread, ...rest],
    deferredUnread,
    selectedUnread: selectedUnread.length,
    rescanLimit: configuredLimit,
  };
}

export function oldestUnreadAgeMs(rows: UnreadWorkableBoard[], now = Date.now()) {
  let oldest: number | null = null;
  for (const row of rows) {
    const seen = Date.parse(row.unread_since);
    if (!Number.isFinite(seen)) continue;
    if (oldest == null || seen < oldest) oldest = seen;
  }
  if (oldest == null) return null;
  return Math.max(0, now - oldest);
}

export function deferUnreadBoard(
  board: WorkableBoardRef,
  reason: UnreadWorkableBoard["reason"],
  previous: UnreadWorkableBoard | undefined,
  now: string,
): UnreadWorkableBoard {
  return {
    ats: "workable",
    slug: board.slug,
    region: board.region,
    company: (board.company || board.slug).trim() || board.slug,
    reason,
    unread_since: previous?.unread_since || now,
    last_deferred_at: now,
  };
}

export async function runWorkableQueue<T extends WorkableBoardRef>(args: {
  boards: T[];
  previousUnread?: UnreadWorkableBoard[];
  config?: WorkableQueueConfig;
  now?: () => string;
  sleep: (ms: number) => Promise<void>;
  random?: () => number;
  fetchBoard: (board: T) => Promise<WorkableFetchResult>;
}): Promise<WorkableQueueRun<T>> {
  const config = args.config || WORKABLE_QUEUE;
  const previousByKey = new Map((args.previousUnread || []).map((row) => [boardKey(row), row]));
  const read: T[] = [];
  const failed: Array<T & { error: string; status: number | "timeout" | null }> = [];
  const deferred: UnreadWorkableBoard[] = [];
  const retryAfterValues: Array<string | null> = [];
  let http429 = 0;
  let stopped = false;
  let stopReason: WorkableQueueRun<T>["stopReason"] = null;
  const stamp = () => (args.now ? args.now() : new Date().toISOString());

  const deferRest = (from: number, reason: UnreadWorkableBoard["reason"]) => {
    const at = stamp();
    for (let index = from; index < args.boards.length; index += 1) {
      const board = args.boards[index];
      deferred.push(deferUnreadBoard(board, reason, previousByKey.get(boardKey(board)), at));
    }
  };

  for (let index = 0; index < args.boards.length; index += 1) {
    const board = args.boards[index];
    if (stopped) {
      deferRest(index, "workable_cooldown");
      break;
    }
    const first = await args.fetchBoard(board);
    if (first.ok) {
      read.push(board);
      continue;
    }
    if (first.status !== 429) {
      failed.push({
        ...board,
        error: first.error || (first.status === 404 ? "http_404" : `http_${first.status}`),
        status: first.status,
      });
      continue;
    }

    http429 += 1;
    retryAfterValues.push(first.retryAfter);
    const planned = plannedWorkableWaitMs({
      retryAfter: first.retryAfter,
      attempt: 0,
      backoffMs: config.backoff_ms,
      random: args.random,
      jitterRatio: config.jitter_ratio,
    });
    if (planned.waitMs > config.max_wait_ms) {
      stopped = true;
      stopReason = "retry_after_exceeds_max";
      const at = stamp();
      deferred.push(deferUnreadBoard(board, "http_429", previousByKey.get(boardKey(board)), at));
      deferRest(index + 1, "workable_cooldown");
      break;
    }

    await args.sleep(planned.waitMs);
    const retry = await args.fetchBoard(board);
    if (retry.ok) {
      read.push(board);
      continue;
    }
    if (retry.status === 429) {
      http429 += 1;
      retryAfterValues.push(retry.retryAfter);
      stopped = true;
      stopReason = "http_429_after_cooldown";
      const at = stamp();
      deferred.push(deferUnreadBoard(board, "http_429", previousByKey.get(boardKey(board)), at));
      deferRest(index + 1, "workable_cooldown");
      break;
    }
    failed.push({
      ...board,
      error: retry.error || (retry.status === 404 ? "http_404" : `http_${retry.status}`),
      status: retry.status,
    });
  }

  return { read, failed, deferred, retryAfterValues, http429, stopped, stopReason };
}

export function workableBoardsStayUnreadOnError(error?: string | null) {
  const value = (error || "").trim();
  return value === "http_429" || value === "workable_cooldown";
}
