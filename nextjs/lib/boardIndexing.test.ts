import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { boardQueryIndexing } from "./boardIndexing";
import { jobsDocumentShouldIndex } from "./jobsQueryIndex";

const siteUrl = "https://www.careerspal.com";

test("the open board is indexable at /jobs", () => {
  const decision = boardQueryIndexing({ search: {}, siteUrl });
  assert.equal(decision.canonical, "https://www.careerspal.com/jobs");
  assert.equal(decision.index, true);
});

test("a location or tool filter is not an indexable page", () => {
  for (const search of [{ location: "Singapore" }, { tools: "Salesforce" }, { workMode: "Remote" }]) {
    const decision = boardQueryIndexing({ search, siteUrl });
    assert.equal(decision.canonical, "https://www.careerspal.com/jobs");
    assert.equal(decision.index, false);
  }
});

test("a jobId query canonicalizes to the role and is not the indexable address", () => {
  const decision = boardQueryIndexing({
    search: { jobId: "7c516781-dffb-479a-b675-dbea6b5126a9", location: "Singapore" },
    job: { id: "7c516781-dffb-479a-b675-dbea6b5126a9", title: "Product Operations Manager" },
    siteUrl,
  });
  assert.equal(
    decision.canonical,
    "https://www.careerspal.com/jobs/product-operations-manager--7c516781-dffb-479a-b675-dbea6b5126a9",
  );
  assert.equal(decision.canonical.includes("?"), false);
  assert.equal(decision.index, false);
});

test("an unknown jobId is not indexed as a role", () => {
  const decision = boardQueryIndexing({ search: { jobId: "missing" }, job: null, siteUrl });
  assert.equal(decision.canonical, "https://www.careerspal.com/jobs");
  assert.equal(decision.index, false);
});

test("the jobs board is one cached page and a filtered address stays out of the index", () => {
  const page = fs.readFileSync(new URL("../app/jobs/(board)/page.tsx", import.meta.url), "utf8");
  const middleware = fs.readFileSync(new URL("../middleware.ts", import.meta.url), "utf8");
  const pending = fs.readFileSync(new URL("../components/JobsBoardPending.tsx", import.meta.url), "utf8");
  const find = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  const nav = fs.readFileSync(new URL("../components/Navbar.tsx", import.meta.url), "utf8");
  assert.match(page, /boardQueryIndexing/);
  assert.match(page, /loadCachedBoardCatalog/);
  assert.match(page, /indexDelivery="prefetch"/);
  assert.equal(page.includes("filterIndex={index}"), false);
  assert.match(page, /export const revalidate = 300/);
  assert.equal(page.includes("await searchParams"), false);
  assert.equal(page.includes("getBoardCatalog"), false);
  assert.equal(page.includes("cookies("), false);
  assert.match(middleware, /jobsDocumentShouldIndex/);
  assert.match(middleware, /X-Robots-Tag", "noindex, follow"/);
  assert.equal(jobsDocumentShouldIndex("/jobs", new URLSearchParams()), true);
  assert.equal(jobsDocumentShouldIndex("/jobs", new URLSearchParams("location=Singapore")), false);
  assert.equal(jobsDocumentShouldIndex("/jobs", new URLSearchParams("jobId=abc")), false);
  assert.equal(jobsDocumentShouldIndex("/jobs", new URLSearchParams("workMode=Remote")), false);
  assert.equal(jobsDocumentShouldIndex("/pricing", new URLSearchParams("q=ops")), true);
  assert.equal(boardQueryIndexing({ search: { tools: "Salesforce" }, siteUrl }).index, false);
  assert.match(pending, /h-32 w-32/);
  assert.equal(pending.includes("Try fewer"), false);
  assert.match(pending, /\{seconds\}s/);
  assert.match(find, /filteredAndSorted\.length === 0 && catalogSettled &&/);
  assert.match(nav, /jobsLabel/);
  assert.match(nav, /beginJobsNavigation/);
});
