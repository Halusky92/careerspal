import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  claimDailyDisabledClose,
  disabledCloseClaimDecision,
  runDailyDisabledSourceClose,
} from "./disabledCloseDay";
import { closeDisabledSourcePublishedJobs } from "./pipeline/closeMissingJobs";

const NOW = new Date("2027-01-02T01:00:00.000Z");

test("disabled close runs once per day, skips a duplicate start, and resumes after failure", () => {
  assert.equal(disabledCloseClaimDecision(null, NOW), "run");
  assert.equal(disabledCloseClaimDecision({ status: "failed", createdAt: "2027-01-02T00:30:00.000Z" }, NOW), "run");
  assert.equal(disabledCloseClaimDecision({ status: "partial", createdAt: "2027-01-02T00:30:00.000Z" }, NOW), "run");
  assert.equal(disabledCloseClaimDecision({ status: "done", createdAt: "2027-01-01T23:40:00.000Z" }, NOW), "skip");
  assert.equal(disabledCloseClaimDecision({ status: "running", createdAt: "2027-01-02T00:59:30.000Z" }, NOW), "skip");
  assert.equal(disabledCloseClaimDecision({ status: "running", createdAt: "2027-01-02T00:58:00.000Z" }, NOW), "run");
});

type AuditRow = { id: string; created_at: string; action: string; metadata: Record<string, unknown> };

function memorySb(seed: AuditRow[] = []) {
  const rows = [...seed];
  let nextId = rows.length + 1;
  return {
    rows,
    from(table: string) {
      const filters: Array<{ op: string; col: string; val: unknown }> = [];
      let pendingInsert: Record<string, unknown> | null = null;
      let pendingUpdate: Record<string, unknown> | null = null;
      const q: Record<string, unknown> = {
        select() {
          return q;
        },
        eq(col: string, val: unknown) {
          filters.push({ op: "eq", col, val });
          return q;
        },
        contains(col: string, val: unknown) {
          filters.push({ op: "contains", col, val });
          return q;
        },
        order() {
          return q;
        },
        limit() {
          return q;
        },
        insert(payload: Record<string, unknown>) {
          pendingInsert = payload;
          return q;
        },
        update(payload: Record<string, unknown>) {
          pendingUpdate = payload;
          return q;
        },
        maybeSingle() {
          const match = rows.find((row) => filters.every((filter) => filter.op !== "eq" || (row as never)[filter.col] === filter.val || (filter.col === "id" && row.id === filter.val)));
          return Promise.resolve({ data: match || null, error: null });
        },
        single() {
          if (pendingInsert) {
            const row: AuditRow = {
              id: `claim-${nextId}`,
              created_at: new Date(Date.parse("2027-01-02T01:00:00.000Z") + nextId * 1000).toISOString(),
              action: String(pendingInsert.action || ""),
              metadata: (pendingInsert.metadata as Record<string, unknown>) || {},
            };
            nextId += 1;
            rows.push(row);
            return Promise.resolve({ data: { id: row.id, created_at: row.created_at }, error: null });
          }
          return Promise.resolve({ data: null, error: { message: "missing" } });
        },
        then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
          if (pendingUpdate) {
            const id = filters.find((filter) => filter.col === "id")?.val;
            const row = rows.find((item) => item.id === id);
            if (row) row.metadata = { ...row.metadata, ...((pendingUpdate.metadata as Record<string, unknown>) || {}) };
            return Promise.resolve({ data: null, error: null }).then(resolve, reject);
          }
          const matched = rows.filter((row) =>
            filters.every((filter) => {
              if (filter.op === "eq") return (row as never)[filter.col] === filter.val;
              if (filter.op === "contains") {
                const wanted = filter.val as Record<string, unknown>;
                return Object.entries(wanted).every(([key, value]) => row.metadata[key] === value);
              }
              return true;
            }),
          );
          return Promise.resolve({ data: matched, error: null }).then(resolve, reject);
        },
      };
      return q;
    },
  };
}

test("a finished day is skipped and a failed day can be claimed again", async () => {
  const done = memorySb([
    {
      id: "done-1",
      created_at: "2027-01-02T00:40:00.000Z",
      action: "sourcing_disabled_close_day",
      metadata: { day: "2027-01-02", status: "done", processedSourceIds: ["a"], closed: 1 },
    },
  ]);
  const skipped = await claimDailyDisabledClose(done as never, NOW);
  assert.equal(skipped.action, "skip");
  if (skipped.action === "skip") assert.equal(skipped.reason, "already_ran_today");

  const failed = memorySb([
    {
      id: "fail-1",
      created_at: "2027-01-02T00:40:00.000Z",
      action: "sourcing_disabled_close_day",
      metadata: { day: "2027-01-02", status: "failed", processedSourceIds: ["board-1"], closed: 2 },
    },
  ]);
  const resumed = await claimDailyDisabledClose(failed as never, NOW);
  assert.equal(resumed.action, "run");
  if (resumed.action === "run") {
    assert.deepEqual(resumed.processedSourceIds, ["board-1"]);
    assert.equal(resumed.closed, 2);
  }
});

test("a second claim loses when a newer running mark already owns the day", async () => {
  const sb = memorySb();
  const first = await claimDailyDisabledClose(sb as never, NOW);
  assert.equal(first.action, "run");
  const second = await claimDailyDisabledClose(sb as never, NOW);
  assert.equal(second.action, "skip");
  if (second.action === "skip") assert.equal(second.reason, "in_progress");
});

test("daily close resumes unfinished boards and then skips the rest of the day", async () => {
  const sb = memorySb([
    {
      id: "partial-1",
      created_at: "2027-01-02T00:40:00.000Z",
      action: "sourcing_disabled_close_day",
      metadata: { day: "2027-01-02", status: "partial", processedSourceIds: ["board-1"], closed: 1 },
    },
  ]);
  const seen: string[][] = [];
  const first = await runDailyDisabledSourceClose(sb as never, {
    now: NOW,
    close: async (_sb, args) => {
      seen.push([...(args?.skipSourceIds || [])]);
      if (args?.onSourceDone) await args.onSourceDone("board-2", 1);
      return {
        closed: 1,
        processedSourceIds: ["board-1", "board-2"],
        remainingSourceIds: [],
        deferredSourceIds: [],
        stopped: false,
      };
    },
  });
  assert.equal(first.done, true);
  assert.equal(first.closed, 2);
  assert.deepEqual(seen, [["board-1"]]);

  const second = await runDailyDisabledSourceClose(sb as never, {
    now: NOW,
    close: async () => {
      throw new Error("should not run again");
    },
  });
  assert.equal(second.action, "skip");
  assert.equal(second.reason, "already_ran_today");
});

test("closeDisabled skips finished boards and leaves a temporary fetch for resume", async () => {
  const probes: string[] = [];
  const fetches: string[] = [];
  const sb = {
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const q: Record<string, unknown> = {
        select() {
          return q;
        },
        eq(col: string, val: unknown) {
          filters[col] = val;
          return q;
        },
        not() {
          return q;
        },
        limit() {
          return q;
        },
        maybeSingle() {
          if (table === "sourcing_sources") {
            return Promise.resolve({
              data: { id: filters.id, source_type: "greenhouse", ats_identifier: "acme", normalized_url: "https://boards.greenhouse.io/acme" },
              error: null,
            });
          }
          return Promise.resolve({ data: null, error: null });
        },
        then(resolve: (value: unknown) => unknown) {
          if (table === "sourcing_sources") {
            return Promise.resolve({
              data: [
                { id: "board-1", source_type: "greenhouse", ats_identifier: "one", normalized_url: "https://boards.greenhouse.io/one" },
                { id: "board-2", source_type: "greenhouse", ats_identifier: "two", normalized_url: "https://boards.greenhouse.io/two" },
                { id: "board-3", source_type: "greenhouse", ats_identifier: "three", normalized_url: "https://boards.greenhouse.io/three" },
              ],
              error: null,
            }).then(resolve);
          }
          if (table === "sourcing_sourced_job_candidates") {
            probes.push(String(filters.source_id || ""));
            return Promise.resolve({ data: [{ id: "c1", published_job_id: "j1" }], error: null }).then(resolve);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve);
        },
      };
      return q;
    },
  };

  const result = await closeDisabledSourcePublishedJobs(sb as never, {
    skipSourceIds: ["board-1"],
    fetchLiveIds: async (_type, token) => {
      fetches.push(token);
      if (token === "three") throw new Error("Greenhouse list failed (503)");
      return ["live-1"];
    },
  });
  assert.deepEqual(fetches, ["two", "three"]);
  assert.deepEqual(result.processedSourceIds, ["board-1", "board-2"]);
  assert.deepEqual(result.deferredSourceIds, ["board-3"]);
  assert.equal(result.closed, 0);
  assert.ok(!probes.includes("board-1"));
});

test("refresh slices keep close-from-board and no longer close disabled boards on every slice", () => {
  const root = process.cwd();
  const pipeline = fs.readFileSync(path.join(root, "lib/sourcing/runGreenhousePipeline.ts"), "utf8");
  const workflow = fs.readFileSync(path.join(root, "../.github/workflows/careerspal-greenhouse-daily.yml"), "utf8");
  const close = fs.readFileSync(path.join(root, "lib/sourcing/pipeline/closeMissingJobs.ts"), "utf8");
  assert.match(pipeline, /closeJobsMissingFromBoard/);
  assert.match(pipeline, /closeConfirmedGoneJobs/);
  assert.match(pipeline, /closeUnlinkedConfirmedGoneJobs/);
  assert.match(pipeline, /runDailyDisabledSourceClose/);
  assert.doesNotMatch(pipeline, /closeDisabledSourcePublishedJobs/);
  assert.match(workflow, /api\/cron\/sourcing\/disabled-close/);
  assert.match(workflow, /run_disabled_close/);
  assert.match(close, /export async function closeJobsMissingFromBoard/);
  assert.match(close, /shouldExpireSourcedByAge|closed_from_board/);
});
