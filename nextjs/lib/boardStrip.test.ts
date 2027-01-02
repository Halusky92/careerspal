import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { boardStripStats, countJobsNewThisWeek, newThisWeekCutoffMs, NEW_THIS_WEEK_MS, publicBoardHeaderStats } from "./boardStrip";
import { isEarlyAccessListing, isNewListing, listingsForViewer } from "./listingWindow";

const now = Date.parse("2026-12-02T12:00:00.000Z");
const hour = 60 * 60 * 1000;
const day = 24 * hour;

test("new this week uses publish time, not the source post date", () => {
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
  const created = { company: "A", origin: "employer", createdAt: new Date(now - hour).toISOString(), timestamp: now - 10 * day };
  const stamped = { company: "B", origin: "employer", timestamp: now - 3 * day };
  const blank = { company: "C", origin: "employer" };
  const future = { company: "D", origin: "employer", publishedAt: new Date(now + hour).toISOString() };
  const exactWeek = { company: "E", origin: "employer", publishedAt: new Date(now - NEW_THIS_WEEK_MS).toISOString() };
  const justInside = { company: "F", origin: "employer", publishedAt: new Date(now - NEW_THIS_WEEK_MS + 1).toISOString() };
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

test("the jobs header and the no-script strip share one new-role count", () => {
  const jobs = fs.readFileSync(new URL("../app/jobs/(board)/page.tsx", import.meta.url), "utf8");
  assert.match(jobs, /const liveCounts = headerStats \?\? strip/);
  assert.match(jobs, /newThisWeek=\{liveCounts\.newThisWeek\}/);
  assert.equal(jobs.includes("newThisWeek={strip.newThisWeek}"), false);
  assert.equal(jobs.includes("newThisWeek={headerStats.newThisWeek}"), false);
  const shared = jobs.match(/newThisWeek=\{liveCounts\.newThisWeek\}/g) || [];
  assert.equal(shared.length, 2);
});

test("the jobs strip stays on the viewer catalog when the list is filtered", () => {
  const page = fs.readFileSync(new URL("../app/jobs/(board)/page.tsx", import.meta.url), "utf8");
  assert.match(page, /const strip = boardStripStats\(index\)/);
  assert.equal(page.includes("boardStripStats(jobs)"), false);
  assert.match(page, /initialTotal=\{total\}/);
  assert.equal(page.includes("initialCatalogPremium"), false);

  const client = fs.readFileSync(new URL("../app/jobs/JobsClient.tsx", import.meta.url), "utf8");
  assert.match(client, /const stats = publicBoardHeaderStats\(catalog\)/);
  assert.match(client, /setBoardTotal\(filtered\.length\)/);
  assert.equal(client.includes("boardStripStats(filtered)"), false);
  assert.equal(client.includes("catalogActive"), false);
  assert.equal(client.includes("You see"), false);

  const route = fs.readFileSync(new URL("../app/api/jobs/route.ts", import.meta.url), "utf8");
  assert.match(route, /const header = publicBoardHeaderStats\(visible\)/);
  assert.match(route, /catalogActive: header\.active/);
  assert.match(route, /companies: header\.companies/);
  assert.match(route, /newThisWeek: header\.newThisWeek/);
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
  assert.deepEqual(boardStripStats(guest, now), { active: 3, companies: 2, newThisWeek: 1 });
  assert.deepEqual(boardStripStats(paid, now), { active: 3, companies: 2, newThisWeek: 1 });
  assert.deepEqual(publicBoardHeaderStats([early, employer, older], now), { active: 3, companies: 2, newThisWeek: 2 });
});

test("new this week is the public time in Europe/Bratislava, not the New label", () => {
  const at = Date.parse("2026-12-13T11:00:00.000Z");
  const opened = {
    company: "Wagmo",
    origin: "ashby",
    publishedAt: new Date(at - 8 * day + hour).toISOString(),
  };
  const onCutoff = {
    company: "Edge",
    origin: "ashby",
    publishedAt: new Date(at - 8 * day).toISOString(),
  };
  const stillPremium = {
    company: "Newco",
    origin: "greenhouse",
    publishedAt: new Date(at - 2 * day).toISOString(),
  };
  const employer = {
    company: "Contoso",
    origin: "employer",
    publishedAt: new Date(at - 2 * day).toISOString(),
  };
  const stats = publicBoardHeaderStats([opened, onCutoff, stillPremium, employer], at);
  assert.deepEqual(stats, { active: 4, companies: 4, newThisWeek: 3 });
  assert.equal(countJobsNewThisWeek([stillPremium], at), 0);
  assert.equal(publicBoardHeaderStats([stillPremium], at).newThisWeek, 1);
  assert.equal(new Date(newThisWeekCutoffMs(at)).toISOString(), "2026-12-06T11:00:00.000Z");
  const summer = Date.parse("2026-04-01T10:00:00.000Z");
  assert.equal(new Date(newThisWeekCutoffMs(summer)).toISOString(), "2026-03-25T11:00:00.000Z");
});

test("the headline includes a Premium-window role and ignores the New label", () => {
  const at = Date.parse("2026-12-20T11:00:00.000Z");
  const stillPremium = {
    company: "Newco",
    origin: "greenhouse",
    publishedAt: new Date(at - 2 * day).toISOString(),
  };
  const pastNew = {
    company: "Wagmo",
    origin: "ashby",
    publishedAt: new Date(at - 8 * day).toISOString(),
  };
  const old = {
    company: "Oldco",
    origin: "ashby",
    publishedAt: new Date(at - 20 * day).toISOString(),
  };
  assert.equal(isEarlyAccessListing(stillPremium, at), true);
  assert.equal(isNewListing(pastNew, at), false);
  assert.equal(isEarlyAccessListing(pastNew, at), false);
  assert.deepEqual(publicBoardHeaderStats([stillPremium, pastNew, old], at), {
    active: 3,
    companies: 3,
    newThisWeek: 2,
  });
  const guest = listingsForViewer([stillPremium, pastNew, old], "guest", at);
  assert.equal(guest.length, 3);
  assert.deepEqual(boardStripStats(guest, at), { active: 3, companies: 3, newThisWeek: 1 });
});

test("the board header is on the homepage and /jobs, and a missing figure is left out", () => {
  const header = fs.readFileSync(new URL("../components/PublicBoardHeader.tsx", import.meta.url), "utf8");
  assert.match(header, /Active Jobs/);
  assert.match(header, /New This Week/);
  assert.match(header, /Companies Hiring/);
  assert.match(header, /bg-\[#282241\]/);
  assert.match(header, /text-teal-300/);
  assert.match(header, /if \(items\.length === 0\) return null/);
  assert.equal(header.includes("You see"), false);
  assert.equal(header.includes("grid-cols-3"), true);
  assert.match(header, /sm:flex sm:w-fit sm:max-w-full sm:justify-start sm:gap-x-8/);
  assert.match(header, /sm:shrink-0 sm:px-0 sm:text-left/);
  assert.equal(/inline \? "sm:flex/.test(header), false);
  assert.equal(/inline \? "sm:shrink-0/.test(header), false);
  assert.match(header, /mx-auto max-w-6xl px-4 py-3 sm:px-6 sm:py-3\.5/);
  assert.match(header, /text-lg font-semibold tabular-nums leading-none text-teal-300 sm:text-xl/);
  assert.match(header, /text-\[11px\] font-medium leading-4 text-indigo-100\/80 sm:text-sm/);

  const hero = fs.readFileSync(new URL("../components/Hero.tsx", import.meta.url), "utf8");
  assert.ok(hero.indexOf("Find my next role") > 0);
  assert.equal(hero.includes("Browse all jobs"), false);
  assert.equal(hero.includes("Post a job"), false);
  assert.match(hero, /flex flex-wrap gap-2/);
  assert.match(hero, /variant="inline"/);
  assert.match(hero, /PublicBoardHeader/);

  const home = fs.readFileSync(new URL("../app/(home)/page.tsx", import.meta.url), "utf8");
  assert.match(home, /loadPublicBoardCountGeneration\(\)/);
  assert.equal(home.includes("loadHomeBoardSnapshot"), false);
  assert.match(home, /header=\{header\}/);
  assert.match(home, /total=\{counts\.active\}/);
  assert.match(home, /premium=\{counts\.active\}/);
  const client = fs.readFileSync(new URL("../app/HomeClient.tsx", import.meta.url), "utf8");
  assert.match(client, /For candidates/);
  assert.match(client, /Alert for candidates/);
  assert.match(client, /For employers/);
  assert.match(client, /Post a role/);

  const jobs = fs.readFileSync(new URL("../app/jobs/(board)/page.tsx", import.meta.url), "utf8");
  assert.match(jobs, /PublicBoardHeader/);
  assert.match(jobs, /headerReady/);
  assert.match(jobs, /const strip = boardStripStats\(index\)/);
  assert.match(jobs, /headerStats = await loadPublicBoardCountGeneration/);
  assert.match(jobs, /const liveCounts = headerStats \?\? strip/);
  assert.match(jobs, /active=\{liveCounts\.active\}/);
  assert.match(jobs, /newThisWeek=\{liveCounts\.newThisWeek\}/);
  assert.match(jobs, /companies=\{liveCounts\.companies\}/);
  assert.equal(jobs.includes("newThisWeek={strip.newThisWeek}"), false);
  assert.equal(jobs.includes("newThisWeek={headerStats.newThisWeek}"), false);
  assert.equal(jobs.includes("publicBoardHeaderStats(index)"), false);
  assert.equal(jobs.includes("You see"), false);

  const catalog = fs.readFileSync(new URL("./publicBoardCatalog.ts", import.meta.url), "utf8");
  assert.match(catalog, /header: publicBoardHeaderStats\(snap\.stamps, now\)/);
});

test("the homepage header uses the same public count generation as the board", () => {
  const home = fs.readFileSync(new URL("../app/(home)/page.tsx", import.meta.url), "utf8");
  assert.match(home, /loadPublicBoardCountGeneration\(\)/);
  assert.equal(home.includes("loadHomeBoardSnapshot"), false);
  const counts = fs.readFileSync(new URL("./publicBoardCounts.ts", import.meta.url), "utf8");
  assert.match(counts, /loadPublicCatalogJobs/);
  assert.match(counts, /publicBoardHeaderStats\(jobs, now\)/);
  const catalog = fs.readFileSync(new URL("./publicBoardCatalog.ts", import.meta.url), "utf8");
  assert.match(catalog, /return \(await fromStored\(\)\) \?\? empty/);
  assert.match(catalog, /snapshotFromCards\(cards, Date\.now\(\), source, now\)/);
  assert.match(catalog, /The last stored snapshot still has the live headline counts/);
});
