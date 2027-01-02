import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import type { Job } from "../types";
import { publicBoardHeaderStats } from "./boardStrip";
import { listingsForViewer } from "./listingWindow";
import {
  catalogCountGeneration,
  loadPublicBoardCountGeneration,
  loadPublicBoardHeaderStats,
  loadPublicCatalogJobs,
  PUBLIC_BOARD_COUNT_CACHE_CONTROL,
} from "./publicBoardCounts";

function job(id: string, publishedAt: string, origin = "ashby", company = "Northwind"): Job {
  return {
    id,
    title: "Operations Manager",
    company,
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

test("one catalog generation feeds homepage, jobs, and count API figures", async () => {
  const now = Date.parse("2026-12-30T10:00:00.000Z");
  const jobs = [
    job("live-1", "2026-12-29T10:00:00.000Z", "ashby", "Render"),
    job("live-2", "2026-12-20T10:00:00.000Z", "greenhouse", "Hudu"),
    job("live-3", "2026-12-28T10:00:00.000Z", "employer", "Homebase"),
  ];
  const guest = listingsForViewer(jobs, "guest", now);
  assert.equal(guest.length, jobs.length);
  const generation = 1_767_000_000_000;
  const shared = await loadPublicBoardCountGeneration(
    now,
    async () => jobs,
    async () => generation,
  );
  const home = publicBoardHeaderStats(jobs, now);
  const board = publicBoardHeaderStats(guest, now);
  const countApi = { count: shared.active, companies: shared.companies, generation: shared.generation };
  const heroApi = { jobs: shared.active, companies: shared.companies, generation: shared.generation };
  assert.deepEqual(home, { active: 3, companies: 3, newThisWeek: board.newThisWeek });
  assert.equal(shared.active, home.active);
  assert.equal(shared.companies, home.companies);
  assert.equal(shared.newThisWeek, home.newThisWeek);
  assert.equal(countApi.count, board.active);
  assert.equal(heroApi.jobs, board.active);
  assert.equal(countApi.companies, board.companies);
  assert.equal(heroApi.companies, board.companies);
  assert.equal(countApi.generation, generation);
  assert.equal(heroApi.generation, generation);
  assert.equal(shared.active, guest.length);
});

test("a stale count cache cannot keep an older generation after the board moves", async () => {
  const now = Date.parse("2026-12-30T10:45:00.000Z");
  const previous = [job("old", "2026-12-20T10:00:00.000Z")];
  const current = [...previous, job("new", "2026-12-30T10:40:00.000Z", "ashby", "Aescape")];
  const staleApi = await loadPublicBoardCountGeneration(
    now,
    async () => previous,
    async () => 100,
  );
  const live = await loadPublicBoardCountGeneration(
    now,
    async () => current,
    async () => 200,
  );
  assert.equal(staleApi.active, 1);
  assert.equal(live.active, 2);
  assert.notEqual(staleApi.generation, live.generation);
  assert.equal(PUBLIC_BOARD_COUNT_CACHE_CONTROL.includes("stale-while-revalidate=0"), true);
  assert.equal(PUBLIC_BOARD_COUNT_CACHE_CONTROL.includes("s-maxage=300"), true);
  assert.equal(PUBLIC_BOARD_COUNT_CACHE_CONTROL.includes("s-maxage=60"), false);
});

test("catalog generation falls back to a fingerprint when the snapshot id is missing", () => {
  const jobs = [job("a", "2026-12-20T10:00:00.000Z"), job("b", "2026-12-21T10:00:00.000Z")];
  assert.equal(catalogCountGeneration(jobs, 55), 55);
  assert.equal(catalogCountGeneration(jobs, 0), catalogCountGeneration(jobs, 0));
  assert.notEqual(catalogCountGeneration(jobs, 0), catalogCountGeneration(jobs.slice(0, 1), 0));
});

test("public count APIs and the jobs API use the board catalog, not a raw published total", () => {
  const count = fs.readFileSync(new URL("../app/api/jobs/count/route.ts", import.meta.url), "utf8");
  assert.match(count, /loadPublicBoardCountGeneration/);
  assert.match(count, /stats\.active/);
  assert.match(count, /generation: stats\.generation/);
  assert.match(count, /PUBLIC_BOARD_COUNT_CACHE_CONTROL/);
  assert.equal(count.includes("s-maxage=60"), false);
  assert.match(count, /status === "published"/);

  const hero = fs.readFileSync(new URL("../app/api/metrics/hero/route.ts", import.meta.url), "utf8");
  assert.match(hero, /loadPublicBoardCountGeneration/);
  assert.match(hero, /jobs: header\.active/);
  assert.match(hero, /generation: header\.generation/);
  assert.match(hero, /PUBLIC_BOARD_COUNT_CACHE_CONTROL/);
  assert.equal(hero.includes("s-maxage=60"), false);
  assert.equal(hero.includes('from("jobs").select("*", { count: "exact", head: true }).eq("status", "published")'), false);

  const jobs = fs.readFileSync(new URL("../app/api/jobs/route.ts", import.meta.url), "utf8");
  assert.match(jobs, /publicBoardHeaderStats\(visible\)/);
  assert.match(jobs, /newThisWeek: header\.newThisWeek/);
  assert.match(jobs, /catalogActive: header\.active/);
  assert.equal(jobs.includes("boardStripStats(visible)"), false);

  const home = fs.readFileSync(new URL("../app/(home)/page.tsx", import.meta.url), "utf8");
  assert.match(home, /loadPublicBoardCountGeneration\(\)/);
  assert.equal(home.includes("loadHomeBoardSnapshot"), false);
  assert.equal(home.includes("You see"), false);
  assert.equal(/hidden total/i.test(home), false);

  const board = fs.readFileSync(new URL("../app/jobs/(board)/page.tsx", import.meta.url), "utf8");
  assert.match(board, /loadPublicCatalogJobs\(\)/);
  assert.match(board, /loadPublicBoardCountGeneration/);
  assert.equal(board.includes("You see"), false);

  const index = fs.readFileSync(new URL("../app/api/board-index/route.ts", import.meta.url), "utf8");
  assert.match(index, /loadPublicCatalogJobs/);
  assert.match(index, /loadPublicBoardCountGeneration/);
  assert.match(index, /PUBLIC_BOARD_COUNT_CACHE_CONTROL/);
  assert.equal(index.includes("stale-while-revalidate=300"), false);

  const catalog = fs.readFileSync(new URL("./publicBoardCatalog.ts", import.meta.url), "utf8");
  assert.match(catalog, /readBoardSnapshotGeneration/);
  assert.match(catalog, /built_at,source_updated_at,lease_until/);
  assert.equal(catalog.includes('select("payload,built_at,source_updated_at,counts")'), false);
  assert.match(catalog, /countsColumn === "off" \? await save\(row\) : await save\(\{ \.\.\.row, counts \}\)/);
  assert.match(catalog, /tags: \[PUBLIC_BOARD_CATALOG_TAG\]/);
});
