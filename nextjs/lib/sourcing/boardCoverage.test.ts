import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { parseCoverageTrigger, summarizeBoardCoverage } from "./boardCoverage";

const NOW = new Date("2027-01-02T08:00:00.000Z");

function hoursAgo(hours: number) {
  return new Date(NOW.getTime() - hours * 60 * 60 * 1000).toISOString();
}

test("coverage counts successful fetches and ignores a finished workflow", () => {
  const snapshot = summarizeBoardCoverage({
    now: NOW,
    trigger: "slot",
    sources: [
      { id: "fresh", name: "Fresh Co" },
      { id: "day", name: "Day Co" },
      { id: "partial", name: "Zoox" },
      { id: "failed", name: "Failed Co" },
      { id: "stale", name: "SpaceX" },
      { id: "never", name: "Never Co" },
    ],
    runs: [
      { sourceId: "fresh", startedAt: hoursAgo(2), status: "success" },
      { sourceId: "day", startedAt: hoursAgo(30), status: "success" },
      { sourceId: "partial", startedAt: hoursAgo(3), status: "partial" },
      { sourceId: "partial", startedAt: hoursAgo(40), status: "success" },
      { sourceId: "failed", startedAt: hoursAgo(5), status: "failed" },
      { sourceId: "stale", startedAt: hoursAgo(80), status: "success" },
    ],
    jobs: [
      { lastSeenAt: hoursAgo(2) },
      { lastSeenAt: hoursAgo(50) },
      { lastSeenAt: hoursAgo(24 * 8) },
      { lastSeenAt: null },
    ],
    seedRemaining: 1,
    seedError: "Unable to save monday.com company: duplicate key value violates unique constraint \"companies_slug_key\"",
  });

  assert.equal(snapshot.workflow_success_is_not_coverage, true);
  assert.equal(snapshot.enabled_allowed_boards, 6);
  assert.equal(snapshot.successful_fetches_24h, 1);
  assert.equal(snapshot.successful_fetches_48h, 3);
  assert.equal(snapshot.coverage_24h, 0.1667);
  assert.equal(snapshot.coverage_48h, 0.5);
  assert.equal(snapshot.complete_24h, false);
  assert.equal(snapshot.complete_48h, false);
  assert.equal(snapshot.partial, 1);
  assert.equal(snapshot.failed, 1);
  assert.equal(snapshot.no_fetch_24h, 3);
  assert.equal(snapshot.no_fetch_48h, 2);
  assert.equal(snapshot.no_fetch_72h, 2);
  assert.equal(snapshot.oldest_last_fetch, null);
  assert.equal(snapshot.oldest_last_fetch_board, "Never Co");
  assert.equal(snapshot.published_sourced_jobs, 4);
  assert.equal(snapshot.published_sourced_unseen_48h, 3);
  assert.equal(snapshot.published_sourced_unseen_7d, 2);
  assert.equal(snapshot.seed_remaining, 1);
  assert.match(snapshot.seed_error || "", /monday\.com/);
});

test("a later partial does not erase an earlier successful fetch in the same window", () => {
  const snapshot = summarizeBoardCoverage({
    now: NOW,
    sources: [{ id: "zoox", name: "Zoox" }],
    runs: [
      { sourceId: "zoox", startedAt: hoursAgo(1), status: "partial" },
      { sourceId: "zoox", startedAt: hoursAgo(4), status: "success" },
    ],
    jobs: [],
  });
  assert.equal(snapshot.successful_fetches_24h, 1);
  assert.equal(snapshot.partial, 1);
  assert.equal(snapshot.no_fetch_24h, 0);
  assert.equal(snapshot.complete_24h, true);
});

test("full 48 hour coverage needs a successful fetch of every enabled board", () => {
  const snapshot = summarizeBoardCoverage({
    now: NOW,
    trigger: "morning",
    sources: [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
    ],
    runs: [
      { sourceId: "a", startedAt: hoursAgo(10), status: "success" },
      { sourceId: "b", startedAt: hoursAgo(20), status: "success" },
    ],
    jobs: [{ lastSeenAt: hoursAgo(1) }],
    seedRemaining: 0,
    seedError: null,
  });
  assert.equal(snapshot.complete_24h, true);
  assert.equal(snapshot.complete_48h, true);
  assert.equal(snapshot.coverage_48h, 1);
  assert.equal(snapshot.oldest_last_fetch_board, "B");
  assert.equal(snapshot.seed_remaining, 0);
  assert.equal(snapshot.seed_error, null);
});

test("the oldest last fetch uses the stalest board that still has a run", () => {
  const snapshot = summarizeBoardCoverage({
    now: NOW,
    sources: [
      { id: "new", name: "Western Digital" },
      { id: "old", name: "SpaceX" },
    ],
    runs: [
      { sourceId: "new", startedAt: hoursAgo(6), status: "success" },
      { sourceId: "old", startedAt: "2026-12-30T00:22:00.000Z", status: "success" },
    ],
    jobs: [],
  });
  assert.equal(snapshot.oldest_last_fetch, "2026-12-30T00:22:00.000Z");
  assert.equal(snapshot.oldest_last_fetch_board, "SpaceX");
  assert.equal(snapshot.no_fetch_72h, 1);
});

test("coverage trigger parsing keeps slot and morning distinct", () => {
  assert.equal(parseCoverageTrigger("slot"), "slot");
  assert.equal(parseCoverageTrigger("morning"), "morning");
  assert.equal(parseCoverageTrigger("nightly"), "manual");
});

test("the coverage snapshot does not change the queue, seed writes, hash skip, or slots", () => {
  const root = process.cwd();
  const slice = fs.readFileSync(path.join(root, "lib/sourcing/pipeline/slice.ts"), "utf8");
  const pipeline = fs.readFileSync(path.join(root, "lib/sourcing/runGreenhousePipeline.ts"), "utf8");
  const workflow = fs.readFileSync(path.join(root, "../.github/workflows/careerspal-greenhouse-daily.yml"), "utf8");
  const vercel = fs.readFileSync(path.join(root, "vercel.json"), "utf8");
  const route = fs.readFileSync(path.join(root, "app/api/cron/sourcing/coverage/route.ts"), "utf8");

  assert.match(slice, /A board is due until this Bratislava day's fetch finished/);
  assert.match(pipeline, /ensureSeedSlice/);
  assert.match(pipeline, /sourcesDueForRefresh/);
  assert.doesNotMatch(pipeline, /recordBoardCoverage/);
  assert.match(workflow, /BUDGET_SECONDS=3240/);
  assert.match(workflow, /api\/cron\/sourcing\/coverage/);
  assert.match(workflow, /trigger=slot/);
  assert.equal((vercel.match(/sourcing-greenhouse-/g) || []).length, 3);
  assert.match(vercel, /sourcing-coverage-morning-0900/);
  assert.match(vercel, /\/api\/cron\/sourcing\/coverage\?trigger=morning/);
  assert.match(route, /recordBoardCoverage/);
  assert.match(route, /cronRequestAuthorized/);
});
