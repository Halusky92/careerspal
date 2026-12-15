import assert from "node:assert/strict";
import test from "node:test";
import { jobIdToRestore, jobRestoreAction, jobsBoardHref, readJobsReturnPlace, returnPlaceForJob } from "./jobsReturn";

test("a job link in the address wins over the saved return point", () => {
  assert.equal(jobIdToRestore("from-url", JSON.stringify({ jobId: "saved" })), "from-url");
});

test("the saved place keeps the list window and scroll position", () => {
  const place = readJobsReturnPlace(JSON.stringify({ jobId: "saved", scrollY: 1800, visibleCount: 28, loadedCount: 50 }));
  assert.deepEqual(place, { jobId: "saved", scrollY: 1800, visibleCount: 28, loadedCount: 50, search: "" });
  assert.equal(jobIdToRestore(null, JSON.stringify({ jobId: "saved", scrollY: 1800, visibleCount: 28 })), "saved");
  assert.equal(jobIdToRestore("  ", "{"), null);
});

test("a stored place for a different role does not override the job in the address", () => {
  const stored = JSON.stringify({ jobId: "saved", scrollY: 1800, visibleCount: 80, loadedCount: 80 });
  assert.equal(returnPlaceForJob("from-url", stored), null);
  assert.equal(returnPlaceForJob("saved", stored)?.jobId, "saved");
  assert.equal(returnPlaceForJob(null, stored)?.scrollY, 1800);
});

test("back to the board keeps the filters and the same role", () => {
  const place = readJobsReturnPlace(
    JSON.stringify({
      jobId: "role-1",
      scrollY: 400,
      visibleCount: 20,
      loadedCount: 40,
      search: "category=revops&salaryMin=100000&workMode=Remote%2CHybrid&location=United+States+%7C%7C+Canada&jobId=role-1",
    }),
  );
  assert.equal(place?.search.includes("category=revops"), true);
  assert.equal(place?.search.includes("salaryMin=100000"), true);
  const href = jobsBoardHref("role-1", place);
  const params = new URLSearchParams(href.split("?")[1]);
  assert.equal(params.get("category"), "revops");
  assert.equal(params.get("salaryMin"), "100000");
  assert.equal(params.get("workMode"), "Remote,Hybrid");
  assert.equal(params.get("location"), "United States || Canada");
  assert.equal(params.get("jobId"), "role-1");
  assert.equal(jobsBoardHref("other", place), "/jobs?jobId=other");
  assert.equal(jobsBoardHref("role-1", null), "/jobs?jobId=role-1");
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
