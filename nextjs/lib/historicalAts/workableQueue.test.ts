import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { mergeSnapshots } from "./snapshots";
import {
  oldestUnreadAgeMs,
  plannedWorkableWaitMs,
  retryAfterMs,
  runWorkableQueue,
  selectWorkableScanBoards,
  unreadFromPreviousErrors,
  workableQueueConfig,
  WORKABLE_QUEUE,
  type UnreadWorkableBoard,
  type WorkableFetchResult,
} from "./workableQueue";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

const board = (slug: string, company = slug) => ({
  ats: "workable",
  slug,
  region: "default",
  company,
});

function unread(slug: string, since: string, reason: UnreadWorkableBoard["reason"] = "http_429"): UnreadWorkableBoard {
  return {
    ats: "workable",
    slug,
    region: "default",
    company: slug,
    reason,
    unread_since: since,
    last_deferred_at: since,
  };
}

test("Retry-After seconds and HTTP dates become milliseconds", () => {
  assert.equal(retryAfterMs("2", Date.parse("2026-12-30T00:00:00.000Z")), 2000);
  assert.equal(retryAfterMs("Wed, 30 Dec 2026 00:00:05 GMT", Date.parse("2026-12-30T00:00:00.000Z")), 5000);
  assert.equal(retryAfterMs(null), null);
});

test("missing Retry-After uses exponential backoff with jitter", () => {
  const planned = plannedWorkableWaitMs({
    retryAfter: null,
    attempt: 1,
    random: () => 0.5,
    jitterRatio: 0.25,
  });
  assert.equal(planned.source, "backoff");
  assert.equal(planned.waitMs, 4000 + Math.floor(4000 * 0.25 * 0.5));
});

test("cooldown waits Retry-After, retries the same board, then continues the queue", async () => {
  const waits: number[] = [];
  const fetched: string[] = [];
  const attempts = new Map<string, number>();
  const result = await runWorkableQueue({
    boards: [board("alpha"), board("bravo"), board("charlie")],
    sleep: async (ms) => {
      waits.push(ms);
    },
    random: () => 0,
    fetchBoard: async (item) => {
      fetched.push(item.slug);
      const count = (attempts.get(item.slug) || 0) + 1;
      attempts.set(item.slug, count);
      if (item.slug === "bravo" && count === 1) {
        return { ok: false, status: 429, retryAfter: "2" } satisfies WorkableFetchResult;
      }
      return { ok: true, status: 200, retryAfter: null };
    },
  });
  assert.deepEqual(fetched, ["alpha", "bravo", "bravo", "charlie"]);
  assert.deepEqual(waits, [2000]);
  assert.deepEqual(
    result.read.map((row) => row.slug),
    ["alpha", "bravo", "charlie"],
  );
  assert.equal(result.http429, 1);
  assert.deepEqual(result.retryAfterValues, ["2"]);
  assert.equal(result.deferred.length, 0);
  assert.equal(result.stopped, false);
});

test("a second 429 after cooldown stops the Workable queue and defers the rest", async () => {
  const fetched: string[] = [];
  const result = await runWorkableQueue({
    boards: [board("alpha"), board("bravo"), board("charlie"), board("delta")],
    previousUnread: [unread("bravo", "2026-12-28T00:00:00.000Z")],
    now: () => "2026-12-30T00:10:00.000Z",
    sleep: async () => undefined,
    random: () => 0,
    fetchBoard: async (item) => {
      fetched.push(item.slug);
      if (item.slug === "bravo") return { ok: false, status: 429, retryAfter: "1" };
      return { ok: true, status: 200, retryAfter: null };
    },
  });
  assert.deepEqual(fetched, ["alpha", "bravo", "bravo"]);
  assert.deepEqual(
    result.read.map((row) => row.slug),
    ["alpha"],
  );
  assert.equal(result.stopReason, "http_429_after_cooldown");
  assert.deepEqual(
    result.deferred.map((row) => `${row.slug}:${row.reason}`),
    ["bravo:http_429", "charlie:workable_cooldown", "delta:workable_cooldown"],
  );
  assert.equal(result.deferred[0]?.unread_since, "2026-12-28T00:00:00.000Z");
});

test("Retry-After above the maximum wait stops the queue without sleeping", async () => {
  const waits: number[] = [];
  const fetched: string[] = [];
  const result = await runWorkableQueue({
    boards: [board("alpha"), board("bravo"), board("charlie")],
    config: { ...WORKABLE_QUEUE, max_wait_ms: 60_000 },
    now: () => "2026-12-30T00:10:00.000Z",
    sleep: async (ms) => {
      waits.push(ms);
    },
    random: () => 0,
    fetchBoard: async (item) => {
      fetched.push(item.slug);
      if (item.slug === "bravo") return { ok: false, status: 429, retryAfter: "120" };
      return { ok: true, status: 200, retryAfter: null };
    },
  });
  assert.deepEqual(fetched, ["alpha", "bravo"]);
  assert.deepEqual(waits, []);
  assert.equal(result.stopReason, "retry_after_exceeds_max");
  assert.deepEqual(
    result.deferred.map((row) => row.slug),
    ["bravo", "charlie"],
  );
});

test("rescan prefers the boards unread longest and keeps the configured rescan limit", () => {
  const selected = selectWorkableScanBoards({
    unread: [
      unread("newer", "2026-12-29T00:00:00.000Z"),
      unread("oldest", "2026-12-27T00:00:00.000Z"),
      unread("middle", "2026-12-28T00:00:00.000Z"),
    ],
    today: [board("slice-a"), board("oldest"), board("newer"), board("slice-b")],
    registry: [board("oldest"), board("middle"), board("newer"), board("slice-a"), board("slice-b")],
    rescanLimit: 2,
  });
  assert.deepEqual(
    selected.boards.map((row) => row.slug),
    ["oldest", "middle", "newer", "slice-a", "slice-b"],
  );
  assert.equal(selected.deferredUnread.length, 0);
  assert.equal(selected.rescanLimit, 2);
  assert.equal(workableQueueConfig({ HISTORICAL_ATS_WORKABLE_RESCAN_LIMIT: "50" }).rescan_limit, 50);
  assert.equal(workableQueueConfig({}).rescan_limit, 200);
  assert.equal(WORKABLE_QUEUE.rescan_limit, 200);
});

test("oldest unread boards take the successful-read budget before current-group boards", async () => {
  const selected = selectWorkableScanBoards({
    unread: [
      unread("group-unread", "2026-12-29T00:00:00.000Z"),
      unread("oldest", "2026-12-27T00:00:00.000Z"),
      unread("middle", "2026-12-28T00:00:00.000Z"),
    ],
    today: [board("group-fresh"), board("group-unread"), board("group-later")],
    registry: [
      board("oldest"),
      board("middle"),
      board("group-unread"),
      board("group-fresh"),
      board("group-later"),
    ],
    rescanLimit: WORKABLE_QUEUE.rescan_limit,
  });
  assert.deepEqual(
    selected.boards.map((row) => row.slug),
    ["oldest", "middle", "group-unread", "group-fresh", "group-later"],
  );

  const fetched: string[] = [];
  const result = await runWorkableQueue({
    boards: selected.boards,
    previousUnread: [
      unread("oldest", "2026-12-27T00:00:00.000Z"),
      unread("middle", "2026-12-28T00:00:00.000Z"),
      unread("group-unread", "2026-12-29T00:00:00.000Z"),
    ],
    now: () => "2026-12-30T00:10:00.000Z",
    sleep: async () => undefined,
    random: () => 0,
    fetchBoard: async (item) => {
      fetched.push(item.slug);
      if (item.slug === "group-unread") return { ok: false, status: 429, retryAfter: "1" };
      return { ok: true, status: 200, retryAfter: null };
    },
  });
  assert.deepEqual(fetched, ["oldest", "middle", "group-unread", "group-unread"]);
  assert.deepEqual(
    result.read.map((row) => row.slug),
    ["oldest", "middle"],
  );
  assert.equal(result.stopReason, "http_429_after_cooldown");
  assert.deepEqual(
    result.deferred.map((row) => row.slug),
    ["group-unread", "group-fresh", "group-later"],
  );
  assert.equal(result.deferred[0]?.unread_since, "2026-12-29T00:00:00.000Z");
});

test("HTTP 429 and deferred Workable boards keep previous snapshots and do not expire offers", () => {
  const previous = [
    { key: "workable|kept|default|1", ats: "workable", slug: "kept", region: "default", job_id: "1" },
    { key: "workable|fresh|default|2", ats: "workable", slug: "fresh", region: "default", job_id: "2" },
  ];
  const today = [{ key: "workable|fresh|default|3", ats: "workable", slug: "fresh", region: "default", job_id: "3" }];
  const merged = mergeSnapshots(previous, today, [{ ats: "workable", slug: "fresh", region: "default" }]);
  assert.deepEqual(
    merged.map((row) => row.key).sort(),
    ["workable|fresh|default|3", "workable|kept|default|1"],
  );
  const scanner = readFileSync(join(ROOT, "scripts/historical-ats-scan.ts"), "utf8");
  assert.equal(scanner.includes("closeMissingJobs"), false);
  assert.equal(scanner.includes("syncPublishedJobs"), false);
  assert.equal(scanner.includes("expireStaleJobs"), false);
  assert.equal(scanner.includes("scannedOk"), true);
  const failed = unreadFromPreviousErrors(
    [
      { ats: "workable", slug: "kept", region: "default", error: "http_429" },
      { ats: "greenhouse", slug: "other", region: "default", error: "http_429" },
    ],
    "2026-12-30T00:00:00.000Z",
  );
  assert.deepEqual(
    failed.map((row) => row.slug),
    ["kept"],
  );
  assert.equal(oldestUnreadAgeMs(failed, Date.parse("2026-12-31T00:00:00.000Z")), 86_400_000);
});

test("other ATS pacing stays on the existing concurrency and gap", () => {
  const scanner = readFileSync(join(ROOT, "scripts/historical-ats-scan.ts"), "utf8");
  assert.equal(scanner.includes("const OTHER = { concurrency: 4, gap_ms: 120 }"), true);
  assert.equal(scanner.includes("mapPool(otherBoards, OTHER.concurrency"), true);
  assert.equal(WORKABLE_QUEUE.concurrency, 1);
  assert.equal(WORKABLE_QUEUE.gap_ms, 1200);
  assert.equal(WORKABLE_QUEUE.max_retries, 3);
  assert.deepEqual(WORKABLE_QUEUE.backoff_ms, [2000, 4000, 8000]);
  assert.equal(WORKABLE_QUEUE.max_wait_ms, 60_000);
  assert.equal(WORKABLE_QUEUE.rescan_limit, 200);
  const workable = readFileSync(join(ROOT, "lib/historicalAts/workableQueue.ts"), "utf8");
  assert.equal(workable.includes("http_429_after_cooldown"), true);
  assert.equal(scanner.includes("runWorkableQueue"), true);
  assert.equal(scanner.includes("remainingGroupBoards"), true);
  assert.equal(scanner.includes("scan-cursor.json"), true);
  assert.equal(scanner.includes("rescanLimit: WORKABLE.rescan_limit"), true);
});
