import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { jobsForDigest, jobsForOpenAlerts } from "./digestJobs";

test("trial digest uses live jobs when nothing new matched", () => {
  assert.deepEqual(jobsForDigest([], ["a", "b", "c"], true, 2), ["a", "b"]);
});

test("a free account stays on Tuesday and instant alerts stay on Premium", () => {
  const source = readFileSync(new URL("./sendDigest.ts", import.meta.url), "utf8");
  assert.match(source, /if \(cadence === "daily" && !paid && !trial\) continue/);
  assert.match(source, /if \(cadence === "weekly" && paid && !trial\) continue/);
  assert.match(source, /Tuesday roles on CareersPal/);
  assert.match(source, /Once a week, on Tuesday/);
  assert.match(source, /It stops when Premium ends/);
});

test("the tuesday note is a few roles, not a link dump", () => {
  const source = readFileSync(new URL("./sendDigest.ts", import.meta.url), "utf8");
  const template = readFileSync(new URL("./emailTemplate.ts", import.meta.url), "utf8");
  assert.match(source, /DIGEST_NOTE_LIMIT = 3/);
  assert.match(source, /isEarlyAccessListing/);
  assert.match(source, /Pay is not on the listing/);
  assert.equal(source.includes("Browse all jobs"), false);
  assert.equal(template.includes("View on CareersPal"), false);
});

test("digest matching reads the cadence window, not the newest 80 jobs", () => {
  const source = readFileSync(new URL("./sendDigest.ts", import.meta.url), "utf8");
  assert.match(source, /loadPublishedAlertJobs/);
  assert.match(source, /alertJobsSince\(now, lookbackDays\)/);
  assert.match(source, /alertJobIsOnNiche/);
  assert.equal(source.includes(".limit(trial ? 40 : 80)"), false);
  assert.equal(source.includes("apply_url"), false);
  assert.match(source, /lookbackDays = trial \? 30 : cadence === "weekly" \? 8 : 4/);
});

test("scheduled digest stays silent when nothing matched", () => {
  assert.deepEqual(jobsForDigest([], ["a"], false), []);
});

test("matched jobs win over the live fallback", () => {
  assert.deepEqual(jobsForDigest(["m"], ["a"], true), ["m"]);
});

test("an anywhere alert keeps Germany and leads with the United States", () => {
  const ordered = jobsForOpenAlerts(
    [
      { id: "berlin", location: "Remote - Germany", remote_policy: "Remote" },
      { id: "austin", location: "Remote • United States", remote_policy: "Remote" },
    ],
    [{ id: "london", location: "Remote - United Kingdom", remote_policy: "Remote" }],
  );
  assert.deepEqual(
    ordered.map((job) => job.id),
    ["austin", "berlin", "london"],
  );
});
