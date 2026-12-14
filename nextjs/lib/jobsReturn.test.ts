import assert from "node:assert/strict";
import test from "node:test";
import { jobIdToRestore, jobRestoreAction, readJobsReturnPlace, returnPlaceForJob } from "./jobsReturn";

test("a job link in the address wins over the saved return point", () => {
  assert.equal(jobIdToRestore("from-url", JSON.stringify({ jobId: "saved" })), "from-url");
});

test("the saved place keeps the list window and scroll position", () => {
  const place = readJobsReturnPlace(JSON.stringify({ jobId: "saved", scrollY: 1800, visibleCount: 28, loadedCount: 50 }));
  assert.deepEqual(place, { jobId: "saved", scrollY: 1800, visibleCount: 28, loadedCount: 50 });
  assert.equal(jobIdToRestore(null, JSON.stringify({ jobId: "saved", scrollY: 1800, visibleCount: 28 })), "saved");
  assert.equal(jobIdToRestore("  ", "{"), null);
});

test("a stored place for a different role does not override the job in the address", () => {
  const stored = JSON.stringify({ jobId: "saved", scrollY: 1800, visibleCount: 80, loadedCount: 80 });
  assert.equal(returnPlaceForJob("from-url", stored), null);
  assert.equal(returnPlaceForJob("saved", stored)?.jobId, "saved");
  assert.equal(returnPlaceForJob(null, stored)?.scrollY, 1800);
});

test("a role past the first page is loaded before it can open", () => {
  const catalog = ["a", "b", "target"];
  assert.deepEqual(
    jobRestoreAction({ jobId: "target", loadedIds: ["a", "b"], catalogIds: catalog, boardTotal: 3, catalogSettled: true }),
    { type: "load", until: 3 },
  );
  assert.deepEqual(
    jobRestoreAction({ jobId: "target", loadedIds: catalog, catalogIds: catalog, boardTotal: 3, catalogSettled: true }),
    { type: "open" },
  );
});

test("a role missing from the guest catalog waits for the signed-in list, then drops", () => {
  assert.deepEqual(
    jobRestoreAction({ jobId: "early", loadedIds: ["a"], catalogIds: ["a"], boardTotal: 1, catalogSettled: false }),
    { type: "wait" },
  );
  assert.deepEqual(
    jobRestoreAction({ jobId: "early", loadedIds: ["a"], catalogIds: ["a"], boardTotal: 1, catalogSettled: true }),
    { type: "drop" },
  );
  assert.deepEqual(
    jobRestoreAction({ jobId: "early", loadedIds: [], catalogIds: [], boardTotal: null, catalogSettled: true }),
    { type: "wait" },
  );
});
