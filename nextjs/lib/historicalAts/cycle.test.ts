import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  acquireLease,
  advanceAfterGroup,
  allGroupsProcessed,
  blockingWorkflowRunning,
  boardInCooldown,
  completeCurrentGroup,
  freezeCycleGroups,
  groupIsProcessed,
  leaseIsHeld,
  markBoardDeferred,
  markBoardDone,
  markBoardRetry,
  migrateCursorFromDayIndex,
  parseScanCursor,
  remainingGroupBoards,
  restoreScanCursor,
  startCycle,
  workableCooldownWaitMs,
  workableGapWaitMs,
  BOARD_RESCAN_COOLDOWN_MS,
} from "./cycle";
import { sliceForDay } from "./slice";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

const board = (slug: string, ats = "greenhouse") => ({
  ats,
  slug,
  region: "default",
  company: slug,
});

const registry = Array.from({ length: 14 }, (_, index) => board(`b${index}`));

test("frozen cycle groups match the existing seven slices and do not change when later boards appear", () => {
  const frozen = freezeCycleGroups(registry);
  for (let day = 0; day < 7; day += 1) {
    assert.deepEqual(
      frozen[day],
      sliceForDay(registry, day).map((row) => `${row.ats}|${row.slug}|${row.region}`),
    );
  }
  const grown = [...registry, board("new-board")];
  const later = freezeCycleGroups(grown);
  assert.equal(later.flat().includes("greenhouse|new-board|default"), true);
  assert.deepEqual(frozen[0], freezeCycleGroups(registry)[0]);
});

test("a second run continues the next unfinished group instead of the calendar day", () => {
  const now = "2027-01-02T12:00:00.000Z";
  let cursor = startCycle({ registry, cycleId: 1, groupIndex: 2, now });
  const first = remainingGroupBoards({ cursor, registry, nowMs: Date.parse(now) });
  assert.deepEqual(
    first.boards.map((row) => row.slug),
    ["b2", "b9"],
  );
  cursor = markBoardDone(cursor, "greenhouse|b2|default", now, true);
  cursor = markBoardDone(cursor, "greenhouse|b9|default", now, true);
  assert.equal(groupIsProcessed(cursor, registry, Date.parse(now)), true);
  cursor = completeCurrentGroup(cursor, now);
  cursor = advanceAfterGroup({ cursor, registry, now });
  assert.equal(cursor.group_index, 3);
  assert.equal(cursor.cycle_id, 1);
  const second = remainingGroupBoards({ cursor, registry, nowMs: Date.parse(now) });
  assert.deepEqual(
    second.boards.map((row) => row.slug),
    ["b3", "b10"],
  );
});

test("a new cycle starts only after every group is processed and keeps deferred boards on the previous cursor", () => {
  const now = "2027-01-02T12:00:00.000Z";
  let cursor = startCycle({ registry, cycleId: 4, now });
  for (let group = 0; group < 7; group += 1) {
    const remaining = remainingGroupBoards({ cursor, registry, nowMs: Date.parse(now) });
    for (const row of remaining.boards) {
      const key = `${row.ats}|${row.slug}|${row.region}`;
      if (row.slug === "b0") cursor = markBoardDeferred(cursor, key, now);
      else cursor = markBoardDone(cursor, key, now, true);
    }
    assert.equal(groupIsProcessed(cursor, registry, Date.parse(now)), true);
    cursor = completeCurrentGroup(cursor, now);
    if (group < 6) {
      cursor = advanceAfterGroup({ cursor, registry, now });
      assert.equal(cursor.cycle_id, 4);
    }
  }
  assert.equal(allGroupsProcessed(cursor), true);
  assert.deepEqual(cursor.deferred_keys, ["greenhouse|b0|default"]);
  const next = advanceAfterGroup({ cursor, registry, now });
  assert.equal(next.cycle_id, 5);
  assert.equal(next.group_index, 0);
  assert.deepEqual(next.deferred_keys, []);
  assert.equal(next.last_success_at["greenhouse|b1|default"], now);
});

test("24h cooldown skips a successfully read board at the start of a new cycle", () => {
  const scannedAt = "2027-01-02T01:00:00.000Z";
  const soon = Date.parse("2027-01-02T12:00:00.000Z");
  const later = Date.parse("2027-01-03T02:00:00.000Z");
  assert.equal(boardInCooldown({ "greenhouse|b0|default": scannedAt }, "greenhouse|b0|default", soon), true);
  assert.equal(later - Date.parse(scannedAt) >= BOARD_RESCAN_COOLDOWN_MS, true);
  let cursor = startCycle({
    registry,
    cycleId: 2,
    lastSuccessAt: { "greenhouse|b0|default": scannedAt, "greenhouse|b7|default": scannedAt },
    now: "2027-01-02T12:00:00.000Z",
  });
  const blocked = remainingGroupBoards({ cursor, registry, nowMs: soon });
  assert.deepEqual(
    blocked.cooldown.map((row) => row.slug),
    ["b0", "b7"],
  );
  assert.equal(blocked.boards.length, 0);
  assert.equal(groupIsProcessed(cursor, registry, soon), false);
  const ready = remainingGroupBoards({ cursor, registry, nowMs: later });
  assert.deepEqual(
    ready.boards.map((row) => row.slug),
    ["b0", "b7"],
  );
});

test("crash resume keeps done boards and retries only the unfinished remainder", () => {
  const now = "2027-01-02T12:00:00.000Z";
  let cursor = startCycle({ registry, cycleId: 1, groupIndex: 1, now });
  cursor = markBoardDone(cursor, "greenhouse|b1|default", now, true);
  cursor = markBoardRetry(cursor, "greenhouse|b8|default", now);
  cursor = acquireLease(cursor, "run-crash", now);
  const parsed = parseScanCursor(JSON.parse(JSON.stringify(cursor)));
  assert.ok(parsed);
  const remaining = remainingGroupBoards({ cursor: parsed, registry, nowMs: Date.parse(now) });
  assert.deepEqual(
    remaining.boards.map((row) => row.slug),
    [],
  );
  assert.deepEqual(
    remaining.retry.map((row) => row.slug),
    ["b8"],
  );
  assert.equal(parsed.group_index, 1);
  assert.equal(parsed.groups_complete[1], false);
});

test("an expired or crashed lease can be taken over and a live lease cannot", () => {
  const now = "2027-01-02T12:00:00.000Z";
  const cursor = acquireLease(startCycle({ registry, cycleId: 1, now }), "run-a", now);
  assert.equal(
    leaseIsHeld({ cursor, nowMs: Date.parse(now) + 1_000, currentRunId: "run-b", ownerStillRunning: true }),
    true,
  );
  assert.equal(
    leaseIsHeld({ cursor, nowMs: Date.parse(now) + 1_000, currentRunId: "run-b", ownerStillRunning: false }),
    false,
  );
  assert.equal(
    leaseIsHeld({
      cursor,
      nowMs: Date.parse(cursor.lease_until || now) + 1,
      currentRunId: "run-b",
      ownerStillRunning: true,
    }),
    false,
  );
});

test("a corrupt checkpoint is ignored and the last valid cursor is restored", () => {
  const now = "2027-01-02T12:00:00.000Z";
  const valid = startCycle({ registry, cycleId: 3, groupIndex: 5, now });
  const restored = restoreScanCursor([{ schema: 1, cycle_id: "nope" }, valid, startCycle({ registry, cycleId: 1, now })]);
  assert.equal(restored.corrupt, true);
  assert.equal(restored.cursor?.cycle_id, 3);
  assert.equal(restored.cursor?.group_index, 5);
  const missing = restoreScanCursor([null, "{"]);
  assert.equal(missing.cursor, null);
  assert.equal(missing.corrupt, true);
});

test("migration from calendar day_index continues with the next group", () => {
  const cursor = migrateCursorFromDayIndex({
    dayIndex: 2,
    registry,
    now: "2027-01-02T12:00:00.000Z",
  });
  assert.equal(cursor.groups_complete[2], true);
  assert.equal(cursor.group_index, 3);
  assert.equal(cursor.migrated_from_day_index, 2);
});

test("Workable cooldown and gap survive into the next run", () => {
  const now = Date.parse("2027-01-02T12:00:00.000Z");
  assert.equal(
    workableCooldownWaitMs(
      {
        schema: 1,
        last_request_at: "2027-01-02T11:59:50.000Z",
        cooldown_until: "2027-01-02T12:00:30.000Z",
        stop_reason: "http_429_after_cooldown",
        retry_after: "30",
      },
      now,
    ),
    30_000,
  );
  assert.equal(
    workableGapWaitMs(
      {
        schema: 1,
        last_request_at: "2027-01-02T11:59:59.200Z",
        cooldown_until: null,
        stop_reason: null,
        retry_after: null,
      },
      now,
      1200,
    ),
    400,
  );
});

test("scan waits when historical handoff or activation is running", () => {
  assert.equal(
    blockingWorkflowRunning([
      { workflowName: "CareersPal - Historical ATS automatic handoff", path: "careerspal-historical-ats-auto-handoff.yml", status: "in_progress" },
    ]),
    "careerspal-historical-ats-auto-handoff.yml",
  );
  assert.equal(
    blockingWorkflowRunning([
      { workflowName: "CareersPal - Historical ATS lasting activation", path: "careerspal-historical-ats-activation.yml", status: "queued" },
    ]),
    "careerspal-historical-ats-activation.yml",
  );
  assert.equal(
    blockingWorkflowRunning([{ workflowName: "CareersPal - Historical ATS Monitoring", status: "in_progress" }]),
    null,
  );
});

test("monitoring workflow queues extra runs and restores a failed-run cursor", () => {
  const workflow = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-monitoring.yml"), "utf8");
  assert.equal(workflow.includes("queue: max"), true);
  assert.equal(workflow.includes("cancel-in-progress: false"), true);
  assert.equal(workflow.includes("scan-cursor.json"), true);
  assert.equal(workflow.includes("workable-rate-state.json"), true);
  assert.equal(workflow.includes("--status=success"), true);
  assert.equal(workflow.includes("historical-ats-prev/scan-cursor.json"), true);
  const scanner = readFileSync(join(ROOT, "scripts/historical-ats-scan.ts"), "utf8");
  assert.equal(scanner.includes("bratislavaDayIndex"), true);
  assert.equal(scanner.includes("new_candidates_waiting_for_handoff"), true);
  assert.equal(scanner.includes("scan-cursor.json"), true);
  assert.equal(scanner.includes("workable-rate-state.json"), true);
  assert.equal(scanner.includes("selectWorkableScanBoards"), true);
  assert.equal(scanner.includes("remainingGroupBoards"), true);
});
