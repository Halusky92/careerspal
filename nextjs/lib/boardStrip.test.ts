import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { boardStripStats, countJobsNewThisWeek, NEW_THIS_WEEK_MS } from "./boardStrip";
import { listingsForViewer } from "./listingWindow";

const now = Date.parse("2026-12-02T12:00:00.000Z");
const hour = 60 * 60 * 1000;
const day = 24 * hour;

test("new this week uses the first publish time, not the source post date", () => {
  const listedThisWeek = {
    company: "Northwind",
    publishedAt: new Date(now - 3 * day).toISOString(),
    timestamp: now - 40 * day,
  };
  const sourceThisWeek = {
    company: "Contoso",
    publishedAt: new Date(now - 10 * day).toISOString(),
    timestamp: now - hour,
  };
  assert.equal(countJobsNewThisWeek([listedThisWeek, sourceThisWeek], now), 1);
});

test("createdAt and timestamp fill in only when publishedAt is missing", () => {
  const created = { company: "A", createdAt: new Date(now - hour).toISOString(), timestamp: now - 10 * day };
  const stamped = { company: "B", timestamp: now - 3 * day };
  const blank = { company: "C" };
  const future = { company: "D", publishedAt: new Date(now + hour).toISOString() };
  const exactWeek = { company: "E", publishedAt: new Date(now - NEW_THIS_WEEK_MS).toISOString() };
  const justInside = { company: "F", publishedAt: new Date(now - NEW_THIS_WEEK_MS + 1).toISOString() };
  assert.equal(countJobsNewThisWeek([created, stamped, blank, future, exactWeek, justInside], now), 3);
});

test("a role past the first day still counts inside seven days", () => {
  const yesterday = { company: "A", publishedAt: new Date(now - 26 * hour).toISOString() };
  const sixDays = { company: "B", publishedAt: new Date(now - 6 * day).toISOString() };
  const eightDays = { company: "C", publishedAt: new Date(now - 8 * day).toISOString() };
  assert.equal(countJobsNewThisWeek([yesterday, sixDays, eightDays], now), 2);
});

test("an empty set stays at zero", () => {
  assert.deepEqual(boardStripStats([], now), { active: 0, companies: 0, newThisWeek: 0 });
});

test("the jobs strip stays on the viewer catalog when the list is filtered", () => {
  const page = fs.readFileSync(new URL("../app/jobs/(board)/page.tsx", import.meta.url), "utf8");
  assert.match(page, /const strip = boardStripStats\(index\)/);
  assert.equal(page.includes("boardStripStats(jobs)"), false);
  assert.match(page, /initialTotal=\{total\}/);
  assert.equal(page.includes("initialCatalogPremium"), false);

  const client = fs.readFileSync(new URL("../app/jobs/JobsClient.tsx", import.meta.url), "utf8");
  assert.match(client, /const stats = boardStripStats\(catalog\)/);
  assert.match(client, /setBoardTotal\(filtered\.length\)/);
  assert.equal(client.includes("boardStripStats(filtered)"), false);
  assert.equal(client.includes("catalogActive"), false);
  assert.equal(client.includes("You see"), false);

  const route = fs.readFileSync(new URL("../app/api/jobs/route.ts", import.meta.url), "utf8");
  assert.match(route, /const strip = boardStripStats\(visible\)/);
  assert.match(route, /catalogActive: strip\.active/);
  assert.match(route, /companies: strip\.companies/);
  assert.match(route, /newThisWeek: strip\.newThisWeek/);
  assert.match(route, /total: page\.total/);
  assert.equal(route.includes("boardCompanyCount(filtered)"), false);
  assert.equal(route.includes("countJobsNewThisWeek(filtered)"), false);

  const find = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.equal(find.includes("CatalogWindowBar"), false);
  assert.equal(find.includes("You see"), false);
  assert.match(find, /relative z-20 mb-4 lg:sticky lg:top-16 lg:mb-0/);
  assert.match(find, /<div className="min-w-0">/);
  assert.equal(find.includes("order-1"), false);
  assert.equal(find.includes("order-2"), false);
  assert.equal(find.includes("active={listedCount}"), false);
  assert.match(find, /Show more jobs/);
  assert.match(find, /JOBS_PER_PAGE = 40/);
  assert.match(find, /CompactBoardFilters/);
});

test("counts follow the viewer-visible set", () => {
  const early = { company: "A", publishedAt: new Date(now - 2 * hour).toISOString(), origin: "greenhouse" };
  const employer = { company: "B", publishedAt: new Date(now - hour).toISOString(), origin: "employer" };
  const older = { company: "A", publishedAt: new Date(now - 10 * day).toISOString(), origin: "greenhouse" };
  const guest = listingsForViewer([early, employer, older], "guest", now);
  const paid = listingsForViewer([early, employer, older], "paid", now);
  assert.deepEqual(boardStripStats(guest, now), { active: 2, companies: 2, newThisWeek: 1 });
  assert.deepEqual(boardStripStats(paid, now), { active: 3, companies: 2, newThisWeek: 2 });
});
