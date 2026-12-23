import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import type { Job } from "../types";
import { publicBoardHeaderStats } from "./boardStrip";
import { loadPublicBoardHeaderStats, loadPublicCatalogJobs } from "./publicBoardCounts";

function job(id: string, publishedAt: string, origin = "ashby"): Job {
  return {
    id,
    title: "Operations Manager",
    company: "Northwind",
    status: "published",
    origin,
    publishedAt,
  } as Job;
}

test("public catalog prefers live cached roles and falls back to the last snapshot", async () => {
  const cached = [job("cached", "2026-12-20T12:00:00.000Z")];
  const snapshot = [job("snapshot", "2026-12-19T12:00:00.000Z")];
  assert.deepEqual(
    await loadPublicCatalogJobs(
      async () => cached,
      async () => snapshot,
    ),
    cached,
  );
  assert.deepEqual(
    await loadPublicCatalogJobs(
      async () => [],
      async () => snapshot,
    ),
    snapshot,
  );
});

test("public header stats use the same catalog count as the board", async () => {
  const now = Date.parse("2026-12-23T10:00:00.000Z");
  const jobs = [
    job("a", "2026-12-22T10:00:00.000Z"),
    job("b", "2026-12-10T10:00:00.000Z"),
    job("c", "2026-12-21T10:00:00.000Z", "employer"),
  ];
  const stats = await loadPublicBoardHeaderStats(now, async () => jobs);
  assert.deepEqual(stats, publicBoardHeaderStats(jobs, now));
  assert.equal(stats.active, 3);
});

test("public count APIs and the jobs API use the board catalog, not a raw published total", () => {
  const count = fs.readFileSync(new URL("../app/api/jobs/count/route.ts", import.meta.url), "utf8");
  assert.match(count, /loadPublicBoardHeaderStats/);
  assert.match(count, /stats\.active/);
  assert.match(count, /status === "published"/);

  const hero = fs.readFileSync(new URL("../app/api/metrics/hero/route.ts", import.meta.url), "utf8");
  assert.match(hero, /loadPublicBoardHeaderStats/);
  assert.match(hero, /jobs: header\.active/);
  assert.equal(hero.includes('from("jobs").select("*", { count: "exact", head: true }).eq("status", "published")'), false);

  const jobs = fs.readFileSync(new URL("../app/api/jobs/route.ts", import.meta.url), "utf8");
  assert.match(jobs, /publicBoardHeaderStats\(visible\)/);
  assert.match(jobs, /newThisWeek: header\.newThisWeek/);
  assert.match(jobs, /catalogActive: header\.active/);
  assert.equal(jobs.includes("boardStripStats(visible)"), false);

  const home = fs.readFileSync(new URL("../app/(home)/page.tsx", import.meta.url), "utf8");
  const catalogAt = home.indexOf("loadCachedBoardCatalog()");
  const snapshotAt = home.indexOf('loadHomeBoardSnapshot("guest")');
  assert.ok(catalogAt > 0 && snapshotAt > catalogAt);
  assert.match(home, /publicBoardHeaderStats\(catalog\)/);
});
