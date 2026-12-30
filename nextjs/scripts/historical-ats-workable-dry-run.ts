/**
 * Dry-run of the Workable queue. Does not fetch live boards, publish, or write production.
 */
import {
  oldestUnreadAgeMs,
  runWorkableQueue,
  selectWorkableScanBoards,
  workableQueueConfig,
  type UnreadWorkableBoard,
} from "../lib/historicalAts/workableQueue";

const config = workableQueueConfig({
  HISTORICAL_ATS_WORKABLE_RESCAN_LIMIT: process.env.HISTORICAL_ATS_WORKABLE_RESCAN_LIMIT,
  HISTORICAL_ATS_WORKABLE_MAX_WAIT_MS: process.env.HISTORICAL_ATS_WORKABLE_MAX_WAIT_MS,
});

const previousUnread: UnreadWorkableBoard[] = [
  {
    ats: "workable",
    slug: "oldest-unread",
    region: "default",
    company: "Oldest Unread",
    reason: "http_429",
    unread_since: "2026-12-27T00:00:00.000Z",
    last_deferred_at: "2026-12-29T00:00:00.000Z",
  },
  {
    ats: "workable",
    slug: "newer-unread",
    region: "default",
    company: "Newer Unread",
    reason: "workable_cooldown",
    unread_since: "2026-12-29T00:00:00.000Z",
    last_deferred_at: "2026-12-29T00:00:00.000Z",
  },
];

const today = [
  { ats: "workable", slug: "slice-ok", region: "default", company: "Slice Ok" },
  { ats: "workable", slug: "oldest-unread", region: "default", company: "Oldest Unread" },
  { ats: "workable", slug: "slice-429", region: "default", company: "Slice 429" },
  { ats: "workable", slug: "slice-later", region: "default", company: "Slice Later" },
];

const selected = selectWorkableScanBoards({
  unread: previousUnread,
  today,
  registry: [...today, { ats: "workable", slug: "newer-unread", region: "default", company: "Newer Unread" }],
  rescanLimit: config.rescan_limit,
});

const attempts = new Map<string, number>();
const waits: number[] = [];

async function main() {
  const result = await runWorkableQueue({
    boards: selected.boards,
    previousUnread,
    config,
    now: () => "2026-12-30T07:00:00.000Z",
    random: () => 0,
    sleep: async (ms) => {
      waits.push(ms);
    },
    fetchBoard: async (board) => {
      const count = (attempts.get(board.slug) || 0) + 1;
      attempts.set(board.slug, count);
      if (board.slug === "slice-429") {
        return { ok: false, status: 429, retryAfter: count === 1 ? "2" : "3" };
      }
      return { ok: true, status: 200, retryAfter: null };
    },
  });

  const backlog = [...selected.deferredUnread, ...result.deferred];
  const summary = {
    dry_run: true,
    publish: false,
    production_write: false,
    workable_read: result.read.length,
    workable_http_429: result.http429,
    workable_deferred: result.deferred.length + selected.deferredUnread.length,
    workable_retry_after: result.retryAfterValues,
    workable_backlog: backlog.length,
    workable_oldest_unread_age_ms: oldestUnreadAgeMs(backlog, Date.parse("2026-12-30T07:00:00.000Z")),
    workable_rescan_limit: config.rescan_limit,
    workable_max_wait_ms: config.max_wait_ms,
    selected_order: selected.boards.map((board) => board.slug),
    read: result.read.map((board) => board.slug),
    deferred: backlog.map((board) => `${board.slug}:${board.reason}`),
    waits_ms: waits,
    stop_reason: result.stopReason,
  };
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "workable dry-run failed");
  process.exit(1);
});
