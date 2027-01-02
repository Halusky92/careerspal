import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseSalarySource,
  countPublishOutcomes,
  parseSliceMode,
  shouldReopenUnpublishedCandidate,
  sliceBudgetMs,
  forEachBatch,
  sliceExpired,
  failureCooldownMs,
  refreshSlotStart,
  REFRESH_SLICE_MS,
  REFRESH_SLOT_BUDGET_MS,
  SLOT_FAILED_ATTEMPT_CAP,
  sourceAttemptsFromRuns,
  sourcingDayKey,
  sourcingDayStart,
  sourcesDueForRefresh,
  type SourceRunRef,
} from "./slice";

const NOW = Date.parse("2026-11-10T16:00:00.000Z");
const TODAY = "2026-11-10T06:00:00.000Z";

function hoursAgo(hours: number, now = NOW) {
  return new Date(now - hours * 60 * 60 * 1000).toISOString();
}

function attempt(
  id: string,
  lastSuccessAt: string | null,
  lastStatus: string | null = lastSuccessAt ? "success" : null,
  lastAttemptAt: string | null = lastSuccessAt,
) {
  return { id, lastSuccessAt, lastAttemptAt, lastStatus };
}

test("refresh and salary slices stay inside the platform limit", () => {
  assert.equal(parseSliceMode(null), "refresh");
  assert.equal(parseSliceMode("salary"), "salary");
  assert.equal(sliceBudgetMs("refresh"), 45_000);
  assert.equal(sliceBudgetMs("salary"), 45_000);
  assert.equal(sliceBudgetMs("full"), 240_000);
  assert.equal(sliceExpired(NOW, NOW), true);
  assert.equal(sliceExpired(NOW + 1, NOW), false);
  assert.equal(sliceExpired(null, NOW), false);
});

test("the sourcing day follows Europe/Bratislava across the summer midnight", () => {
  const beforeUtcMidnight = new Date("2026-07-15T23:30:00.000Z");
  const afterUtcMidnight = new Date("2026-07-16T01:00:00.000Z");
  assert.equal(sourcingDayKey(beforeUtcMidnight), "2026-07-16");
  assert.equal(sourcingDayKey(afterUtcMidnight), "2026-07-16");
  assert.equal(sourcingDayStart(beforeUtcMidnight).toISOString(), "2026-07-15T22:00:00.000Z");
  assert.equal(sourcingDayStart(afterUtcMidnight).toISOString(), "2026-07-15T22:00:00.000Z");
  assert.equal(sourcingDayKey(new Date("2026-11-12T00:30:00.000Z")), "2026-11-12");
  assert.equal(sourcingDayStart(new Date("2026-11-12T00:30:00.000Z")).toISOString(), "2026-11-11T23:00:00.000Z");
});

test("the three nightly runs stay on one Bratislava day across both clock changes", () => {
  const spring = [
    new Date("2026-03-29T00:30:00.000Z"),
    new Date("2026-03-29T01:00:00.000Z"),
    new Date("2026-03-29T02:30:00.000Z"),
  ];
  const autumn = [
    new Date("2026-10-24T23:30:00.000Z"),
    new Date("2026-10-25T02:00:00.000Z"),
    new Date("2026-10-25T03:30:00.000Z"),
  ];
  assert.deepEqual(spring.map((time) => sourcingDayKey(time)), ["2026-03-29", "2026-03-29", "2026-03-29"]);
  assert.deepEqual(autumn.map((time) => sourcingDayKey(time)), ["2026-10-25", "2026-10-25", "2026-10-25"]);
  for (const runs of [spring, autumn]) {
    const due = sourcesDueForRefresh(
      [attempt("done", runs[0].toISOString())],
      runs[2],
      5,
    );
    assert.deepEqual(due, []);
  }
});

test("never-fetched boards come first, then the oldest successful fetch", () => {
  const due = sourcesDueForRefresh(
    [
      attempt("fresh", hoursAgo(2)),
      attempt("day", hoursAgo(30)),
      attempt("older", hoursAgo(40)),
      attempt("never", null),
    ],
    new Date(NOW),
    10,
  );
  assert.deepEqual(due, ["never", "older", "day"]);
});

test("a new Bratislava day keeps the unfinished tail instead of restarting from newer boards", () => {
  const beforeMidnight = new Date("2026-11-11T22:30:00.000Z");
  const afterMidnight = new Date("2026-11-11T23:30:00.000Z");
  const boards = [
    attempt("newest", hoursAgo(6, afterMidnight.getTime())),
    attempt("tail", hoursAgo(50, afterMidnight.getTime())),
    attempt("never", null),
  ];
  assert.equal(sourcingDayKey(beforeMidnight), "2026-11-11");
  assert.equal(sourcingDayKey(afterMidnight), "2026-11-12");
  assert.deepEqual(sourcesDueForRefresh(boards, beforeMidnight, 10), ["never", "tail"]);
  assert.deepEqual(sourcesDueForRefresh(boards, afterMidnight, 10), ["never", "tail"]);
});

test("a board with no successful fetch for 48 hours is taken before newer boards", () => {
  const due = sourcesDueForRefresh(
    [
      attempt("newer", hoursAgo(26)),
      attempt("ceiling", hoursAgo(49)),
      attempt("also-due", hoursAgo(30)),
    ],
    new Date(NOW),
    10,
  );
  assert.deepEqual(due, ["ceiling", "also-due", "newer"]);
});

test("a failed or partial board is retried later and does not stay at the front", () => {
  const due = sourcesDueForRefresh(
    [
      attempt("failed-never", null, "failed", hoursAgo(1)),
      attempt("partial-old", hoursAgo(50), "partial", hoursAgo(2)),
      attempt("waiting", hoursAgo(30)),
      attempt("never", null),
    ],
    new Date(NOW),
    10,
  );
  assert.deepEqual(due, ["never", "waiting", "partial-old", "failed-never"]);
});

test("a board that fails again moves behind older retries", () => {
  const due = sourcesDueForRefresh(
    [
      attempt("just-failed", hoursAgo(60), "failed", hoursAgo(0.1)),
      attempt("failed-earlier", hoursAgo(55), "failed", hoursAgo(3)),
      attempt("waiting", hoursAgo(28)),
    ],
    new Date(NOW),
    10,
  );
  assert.deepEqual(due, ["waiting", "failed-earlier", "just-failed"]);
});

test("an empty refresh queue does not fall back to boards fetched in the last 24 hours", () => {
  const due = sourcesDueForRefresh([attempt("done", hoursAgo(2))], new Date(NOW), 1);
  assert.deepEqual(due, []);
});

test("a failed board with a successful fetch in the last 24 hours is not due", () => {
  const due = sourcesDueForRefresh(
    [attempt("recent-fail", hoursAgo(3), "failed", hoursAgo(1))],
    new Date(NOW),
    10,
  );
  assert.deepEqual(due, []);
});

test("run history keeps the latest success even after a later partial or failed attempt", () => {
  const attempts = sourceAttemptsFromRuns(
    ["zoox", "never"],
    [
      { sourceId: "zoox", startedAt: hoursAgo(1), status: "partial", fetchedCount: 18 },
      { sourceId: "zoox", startedAt: hoursAgo(40), status: "success" },
      { sourceId: "zoox", startedAt: hoursAgo(10), status: "failed" },
    ],
    new Date(NOW),
  );
  assert.equal(attempts[0].lastSuccessAt, hoursAgo(40));
  assert.equal(attempts[0].lastAttemptAt, hoursAgo(1));
  assert.equal(attempts[0].lastStatus, "partial");
  assert.equal(attempts[0].resumePartial, true);
  assert.equal(attempts[0].failedAttemptsSinceSuccess, 1);
  assert.equal(attempts[0].partialAttemptsSinceSuccess, 1);
  assert.deepEqual(
    { id: attempts[1].id, lastSuccessAt: attempts[1].lastSuccessAt, lastAttemptAt: attempts[1].lastAttemptAt, lastStatus: attempts[1].lastStatus },
    { id: "never", lastSuccessAt: null, lastAttemptAt: null, lastStatus: null },
  );
});

test("a board finished before the UTC date changes stays finished until 24 hours pass", () => {
  const now = new Date("2026-07-16T01:00:00.000Z");
  const due = sourcesDueForRefresh(
    [
      attempt("done", "2026-07-15T23:30:00.000Z"),
      attempt("failed", "2026-07-14T20:00:00.000Z", "failed", "2026-07-15T23:40:00.000Z"),
      attempt("partial", "2026-07-15T10:00:00.000Z", "partial", "2026-07-15T23:45:00.000Z"),
      attempt("yesterday", "2026-07-14T20:00:00.000Z"),
    ],
    now,
    10,
  );
  assert.deepEqual(due, ["yesterday", "failed", "partial"]);
});

test("salary slice picks one company and stops after eight lookups that day", () => {
  const rows = [
    ...Array.from({ length: 8 }, () => ({
      sourceId: "full",
      provenance: { salary_enrichment_attempt: { attempted_at: TODAY } },
    })),
    { sourceId: "due", provenance: {} },
    { sourceId: "cooled", provenance: { salary_enrichment_attempt: { attempted_at: "2026-11-10T15:30:00.000Z" } } },
    { sourceId: "off", provenance: {} },
  ];
  assert.equal(chooseSalarySource(rows, ["full", "due", "cooled"], NOW), "due");
  assert.equal(chooseSalarySource([{ sourceId: "due", provenance: {} }], ["due"], NOW), "due");
  assert.equal(
    chooseSalarySource(
      [{ sourceId: "cooled", provenance: { salary_enrichment: { fetched_at: "2026-11-10T15:00:00.000Z" } } }],
      ["cooled"],
      NOW,
    ),
    null,
  );
});

test("salary does not repeat a company after UTC midnight on the same Bratislava day", () => {
  const attempted = "2026-07-15T23:30:00.000Z";
  const now = Date.parse("2026-07-16T01:00:00.000Z");
  assert.equal(
    chooseSalarySource(
      [{ sourceId: "checked", provenance: { salary_enrichment_attempt: { attempted_at: attempted } } }],
      ["checked"],
      now,
      0,
      1,
    ),
    null,
  );
  assert.equal(chooseSalarySource([{ sourceId: "fresh", provenance: {} }], ["fresh"], now, 0, 1), "fresh");
});

test("each skipped job is counted once even when several rules fail", () => {
  const reasons = countPublishOutcomes([
    { status: "skipped", reason: ["salary_missing", "off_niche_title", "score_below_min(70<85)"] },
    { status: "skipped", reason: ["onsite_only"] },
    { status: "skipped", reason: "apply_dead:404" },
    { status: "published" },
    { status: "skipped_duplicate" },
  ]);
  assert.deepEqual(reasons, { salary_missing: 1, onsite_only: 1, apply_dead: 1 });
});

test("detail batches stop when the slice deadline has already passed", async () => {
  let ran = 0;
  const stopped = await forEachBatch(["a", "b", "c", "d"], 2, 0, async () => {
    ran += 1;
  });
  assert.equal(stopped.stopped, true);
  assert.equal(ran, 0);
  const done = await forEachBatch(["a", "b", "c"], 2, Date.now() + 60_000, async () => {
    ran += 1;
  });
  assert.equal(done.stopped, false);
  assert.equal(ran, 2);
});

test("refresh slots start at :30 Europe/Bratislava", () => {
  assert.equal(refreshSlotStart(new Date("2026-11-10T23:45:00.000Z")).toISOString(), "2026-11-10T23:30:00.000Z");
  assert.equal(refreshSlotStart(new Date("2026-11-11T00:10:00.000Z")).toISOString(), "2026-11-10T23:30:00.000Z");
  assert.equal(refreshSlotStart(new Date("2026-11-11T00:30:00.000Z")).toISOString(), "2026-11-11T00:30:00.000Z");
});

test("a board may fail twice in one slot and then waits", () => {
  const slotNow = new Date("2026-11-10T23:50:00.000Z");
  const runs: SourceRunRef[] = [
    { sourceId: "down", startedAt: "2026-11-10T23:40:00.000Z", status: "failed" },
    { sourceId: "down", startedAt: "2026-11-10T23:35:00.000Z", status: "failed" },
    { sourceId: "waiting", startedAt: hoursAgo(30, slotNow.getTime()), status: "success" },
  ];
  const due = sourcesDueForRefresh(sourceAttemptsFromRuns(["down", "waiting"], runs, slotNow), slotNow, 10);
  assert.deepEqual(due, ["waiting"]);
  assert.equal(SLOT_FAILED_ATTEMPT_CAP, 2);
});

test("repeated failures stay in cooldown across the next slot", () => {
  const firstSlot = new Date("2026-11-10T23:50:00.000Z");
  const nextSlot = new Date("2026-11-11T00:35:00.000Z");
  const runs: SourceRunRef[] = [
    { sourceId: "down", startedAt: "2026-11-10T23:40:00.000Z", status: "failed" },
    { sourceId: "down", startedAt: "2026-11-10T23:35:00.000Z", status: "failed" },
  ];
  assert.deepEqual(sourcesDueForRefresh(sourceAttemptsFromRuns(["down"], runs, firstSlot), firstSlot, 10), []);
  assert.deepEqual(sourcesDueForRefresh(sourceAttemptsFromRuns(["down"], runs, nextSlot), nextSlot, 10), []);
  assert.equal(failureCooldownMs(2), 60 * 60 * 1000);
  assert.equal(failureCooldownMs(4), 3 * 60 * 60 * 1000);
  assert.equal(failureCooldownMs(6), 6 * 60 * 60 * 1000);
  assert.equal(failureCooldownMs(8), 12 * 60 * 60 * 1000);
});

test("HTTP 429 waits until Retry-After", () => {
  const now = new Date("2026-11-10T23:40:00.000Z");
  const runs: SourceRunRef[] = [
    {
      sourceId: "limited",
      startedAt: "2026-11-10T23:35:00.000Z",
      status: "failed",
      httpSummary: { httpStatus: 429, retryAfterUntil: "2026-11-10T23:50:00.000Z" },
    },
  ];
  assert.deepEqual(sourcesDueForRefresh(sourceAttemptsFromRuns(["limited"], runs, now), now, 10), []);
  const later = new Date("2026-11-10T23:51:00.000Z");
  assert.deepEqual(sourcesDueForRefresh(sourceAttemptsFromRuns(["limited"], runs, later), later, 10), ["limited"]);
});

test("a successful fetch resets the failure count", () => {
  const now = new Date("2026-11-11T02:00:00.000Z");
  const runs: SourceRunRef[] = [
    { sourceId: "back", startedAt: "2026-11-11T01:50:00.000Z", status: "success" },
    { sourceId: "back", startedAt: "2026-11-10T23:40:00.000Z", status: "failed" },
    { sourceId: "back", startedAt: "2026-11-10T23:35:00.000Z", status: "failed" },
  ];
  const [attempt] = sourceAttemptsFromRuns(["back"], runs, now);
  assert.equal(attempt.failedAttemptsSinceSuccess, 0);
  assert.equal(attempt.cooldownUntil, null);
  assert.equal(attempt.lastStatus, "success");
});

test("partial progress and failed results stay on separate counts", () => {
  const now = new Date("2026-11-10T23:50:00.000Z");
  const runs: SourceRunRef[] = [
    {
      sourceId: "big",
      startedAt: "2026-11-10T23:45:00.000Z",
      status: "partial",
      fetchedCount: 40,
      errorSummary: "Stopped before the time limit. The next slice resumes this board.",
    },
    { sourceId: "big", startedAt: "2026-11-10T23:40:00.000Z", status: "failed" },
    {
      sourceId: "empty-partial",
      startedAt: "2026-11-10T23:44:00.000Z",
      status: "partial",
      fetchedCount: 0,
    },
  ];
  const attempts = sourceAttemptsFromRuns(["big", "empty-partial"], runs, now);
  const big = attempts.find((row) => row.id === "big");
  const empty = attempts.find((row) => row.id === "empty-partial");
  assert.equal(big?.resumePartial, true);
  assert.equal(big?.partialAttemptsSinceSuccess, 1);
  assert.equal(big?.failedAttemptsSinceSuccess, 1);
  assert.equal(empty?.resumePartial, false);
  assert.equal(empty?.partialAttemptsSinceSuccess, 0);
  assert.equal(empty?.failedAttemptsSinceSuccess, 1);
  const due = sourcesDueForRefresh(attempts, now, 10);
  assert.deepEqual(due, ["empty-partial", "big"]);
});

test("a partial board with progress can resume in the same slot after other boards", () => {
  const now = new Date("2026-11-10T23:50:00.000Z");
  const due = sourcesDueForRefresh(
    sourceAttemptsFromRuns(
      ["resume", "waiting"],
      [
        {
          sourceId: "resume",
          startedAt: "2026-11-10T23:45:00.000Z",
          status: "partial",
          fetchedCount: 22,
        },
        { sourceId: "waiting", startedAt: hoursAgo(30, now.getTime()), status: "success" },
      ],
      now,
    ),
    now,
    10,
  );
  assert.deepEqual(due, ["waiting", "resume"]);
});

function simulateSlot(failingCount: number, waitingCount = 12) {
  const start = new Date("2026-11-10T23:30:00.000Z");
  const ids = [
    ...Array.from({ length: waitingCount }, (_, index) => `wait-${String(index).padStart(2, "0")}`),
    ...Array.from({ length: failingCount }, (_, index) => `fail-${String(index).padStart(2, "0")}`),
  ];
  const failing = new Set(ids.filter((id) => id.startsWith("fail-")));
  const runs: SourceRunRef[] = ids
    .filter((id) => id.startsWith("wait-"))
    .map((id) => ({ sourceId: id, startedAt: hoursAgo(30, start.getTime()), status: "success" }));
  let nowMs = start.getTime();
  const endMs = start.getTime() + REFRESH_SLOT_BUDGET_MS;
  let slices = 0;
  let failedSlices = 0;
  const failAttempts = new Map<string, number>();
  while (nowMs < endMs) {
    const now = new Date(nowMs);
    const due = sourcesDueForRefresh(sourceAttemptsFromRuns(ids, runs, now), now, 1);
    if (due.length === 0) {
      return { slices, failedSlices, endedEarly: true, remainingMs: endMs - nowMs, failAttempts };
    }
    const id = due[0];
    slices += 1;
    if (failing.has(id)) {
      failedSlices += 1;
      failAttempts.set(id, (failAttempts.get(id) || 0) + 1);
      runs.unshift({ sourceId: id, startedAt: now.toISOString(), status: "failed" });
    } else {
      runs.unshift({ sourceId: id, startedAt: now.toISOString(), status: "success" });
    }
    nowMs += REFRESH_SLICE_MS;
  }
  return { slices, failedSlices, endedEarly: false, remainingMs: 0, failAttempts };
}

test("the 54-minute simulation caps permanently failing boards and ends the slot early", () => {
  for (const failingCount of [1, 2, 10]) {
    const result = simulateSlot(failingCount);
    assert.equal(result.endedEarly, true, `${failingCount} failing boards should end the slot early`);
    assert.ok(result.failedSlices <= failingCount * SLOT_FAILED_ATTEMPT_CAP);
    for (const count of result.failAttempts.values()) assert.ok(count <= SLOT_FAILED_ATTEMPT_CAP);
    assert.ok(result.slices < 40, `${failingCount} failing boards used ${result.slices} slices`);
  }
});

test("a board becomes available again after a temporary outage", () => {
  const failAt = new Date("2026-11-10T23:35:00.000Z");
  const secondFail = new Date("2026-11-10T23:40:00.000Z");
  const duringCooldown = new Date("2026-11-11T00:20:00.000Z");
  const afterCooldown = new Date("2026-11-11T00:41:00.000Z");
  const runs: SourceRunRef[] = [
    { sourceId: "blip", startedAt: secondFail.toISOString(), status: "failed" },
    { sourceId: "blip", startedAt: failAt.toISOString(), status: "failed" },
    { sourceId: "blip", startedAt: hoursAgo(30, failAt.getTime()), status: "success" },
  ];
  assert.deepEqual(sourcesDueForRefresh(sourceAttemptsFromRuns(["blip"], runs, duringCooldown), duringCooldown, 1), []);
  assert.deepEqual(sourcesDueForRefresh(sourceAttemptsFromRuns(["blip"], runs, afterCooldown), afterCooldown, 1), ["blip"]);
  runs.unshift({ sourceId: "blip", startedAt: afterCooldown.toISOString(), status: "success" });
  const recovered = sourceAttemptsFromRuns(["blip"], runs, afterCooldown);
  assert.equal(recovered[0].failedAttemptsSinceSuccess, 0);
  assert.equal(recovered[0].lastStatus, "success");
});

test("a changed board listing reopens an unpublished candidate and leaves a live job alone", () => {
  assert.equal(
    shouldReopenUnpublishedCandidate({ publishedJobId: null, previousHash: "a", nextHash: "b" }),
    true,
  );
  assert.equal(
    shouldReopenUnpublishedCandidate({ publishedJobId: null, previousHash: "a", nextHash: "a" }),
    false,
  );
  assert.equal(
    shouldReopenUnpublishedCandidate({ publishedJobId: "job-1", previousHash: "a", nextHash: "b" }),
    false,
  );
});
