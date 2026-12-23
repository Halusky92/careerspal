import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import type { Job } from "../types";
import {
  loadSitemapCatalog,
  publishedSeoSitemapPaths,
  readBeforeTimeout,
  SITEMAP_CATALOG_TIMEOUT_MS,
} from "./sitemapCatalog";

function job(id: string): Job {
  return { id, title: "Operations Manager", status: "published" } as Job;
}

test("a slow catalog read returns null before the sitemap budget", async () => {
  const started = Date.now();
  const value = await readBeforeTimeout(new Promise<string>(() => undefined), 40);
  assert.equal(value, null);
  assert.ok(Date.now() - started < 500);
});

test("a failed catalog read returns null instead of throwing", async () => {
  const value = await readBeforeTimeout(Promise.reject(new Error("jobs read failed")), 200);
  assert.equal(value, null);
});

test("sitemap catalog prefers the cached board and falls back to the last good catalog", async () => {
  const cached = [job("cached")];
  const snapshot = [job("snapshot")];
  const memory = [job("memory")];

  assert.deepEqual(
    await loadSitemapCatalog(
      async () => cached,
      async () => snapshot,
      () => memory,
    ),
    cached,
  );

  assert.deepEqual(
    await loadSitemapCatalog(
      async () => [],
      async () => snapshot,
      () => memory,
    ),
    snapshot,
  );

  assert.deepEqual(
    await loadSitemapCatalog(
      () => new Promise(() => undefined),
      async () => snapshot,
      () => memory,
      { catalogMs: 40, snapshotMs: 40 },
    ),
    snapshot,
  );

  assert.deepEqual(
    await loadSitemapCatalog(
      async () => {
        throw new Error("cached read failed");
      },
      async () => [],
      () => memory,
    ),
    memory,
  );
});

test("published SEO paths stay available when live roles are missing", () => {
  const paths = publishedSeoSitemapPaths();
  assert.ok(paths.includes("/gtm-jobs"));
  assert.ok(paths.includes("/salary-insights/united-states"));
  assert.ok(paths.includes("/united-states-jobs"));
  for (const path of [
    "/canada-jobs",
    "/business-systems-analyst-jobs",
    "/deal-desk-analyst-jobs",
    "/customer-success-operations-jobs",
    "/united-states-customer-operations-jobs",
    "/remote-austin-jobs",
    "/boston-jobs",
    "/seattle-jobs",
    "/remote-seattle-jobs",
    "/atlanta-jobs",
    "/remote-atlanta-jobs",
    "/palo-alto-jobs",
    "/apac-jobs",
    "/remote-apac-jobs",
    "/remote-singapore-jobs",
    "/senior-jobs",
  ]) {
    assert.ok(paths.includes(path), path);
  }
  assert.equal(paths.includes("/toronto-jobs"), false);
  assert.equal(paths.includes("/manager-jobs"), false);
  const sitemap = fs.readFileSync(new URL("../app/sitemap.ts", import.meta.url), "utf8");
  assert.match(sitemap, /loadSitemapCatalog/);
  assert.match(sitemap, /publishedSeoSitemapPaths/);
  assert.match(sitemap, /readBeforeTimeout/);
  assert.match(sitemap, /SITEMAP_SALARY_TIMEOUT_MS/);
  assert.match(sitemap, /unstable_noStore/);
  assert.match(sitemap, /live\.length === 0/);
  assert.ok(SITEMAP_CATALOG_TIMEOUT_MS < 60_000);
});

test("an empty cached catalog still yields live roles from the last good snapshot", async () => {
  const snapshot = [job("recovered")];
  assert.deepEqual(
    await loadSitemapCatalog(
      async () => [],
      async () => snapshot,
      () => [],
    ),
    snapshot,
  );
});
