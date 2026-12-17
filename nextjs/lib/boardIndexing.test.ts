import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { boardQueryIndexing } from "./boardIndexing";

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

test("the jobs board reads the query when it chooses a canonical", () => {
  const source = fs.readFileSync(new URL("../app/jobs/(board)/page.tsx", import.meta.url), "utf8");
  assert.match(source, /boardQueryIndexing/);
  assert.match(source, /await searchParams/);
});
