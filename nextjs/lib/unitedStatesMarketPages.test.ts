import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import type { Job } from "../types";
import { toBoardCard } from "./boardListQuery";
import {
  HELD_UNITED_STATES_PATHS,
  UNITED_STATES_MARKET_PAGES,
  UNITED_STATES_UNIQUE_MIN,
  indexableUnitedStatesMarketPages,
  jobsOnUnitedStatesMarketPage,
  unitedStatesMarketPageByPath,
  unitedStatesMarketPageIsIndexable,
} from "./unitedStatesMarketPages";

const now = Date.parse("2026-12-22T16:00:00.000Z");
const day = 24 * 60 * 60 * 1000;

function role(partial: Partial<Job> & { id: string; title: string }): Job {
  return {
    id: partial.id,
    title: partial.title,
    company: partial.company || "Northwind",
    location: partial.location ?? "Remote • United States",
    type: partial.type || "Full-time",
    salary: partial.salary ?? "",
    postedAt: "",
    category: partial.category || "Operations",
    description: partial.description || "",
    tags: partial.tags || [],
    tools: partial.tools || [],
    remotePolicy: partial.remotePolicy ?? "Remote",
    logo: "",
    applyUrl: partial.applyUrl || "https://example.com/jobs/1",
    timestamp: "timestamp" in partial ? partial.timestamp : now - 10 * day,
    publishedAt: partial.publishedAt ?? "2026-11-01T12:00:00.000Z",
    origin: partial.origin ?? "ashby",
    status: partial.status ?? "published",
    unitedStatesMarket: partial.unitedStatesMarket,
  };
}

test("held United States URLs stay unpublished and approved paths stay unique", () => {
  assert.equal(UNITED_STATES_UNIQUE_MIN, 3);
  assert.equal(UNITED_STATES_MARKET_PAGES.length, 33);
  const paths = new Set(UNITED_STATES_MARKET_PAGES.map((page) => page.path));
  assert.equal(paths.size, UNITED_STATES_MARKET_PAGES.length);
  for (const held of HELD_UNITED_STATES_PATHS) {
    assert.equal(unitedStatesMarketPageByPath(held), null);
    assert.equal(fs.existsSync(new URL(`../app${held}/page.tsx`, import.meta.url)), false);
  }
  for (const thin of [
    "/united-states-gtm-systems-jobs",
    "/united-states-business-systems-jobs",
    "/united-states-systems-jobs",
    "/united-states-product-ops-jobs",
    "/remote-united-states-deal-desk-jobs",
    "/remote-united-states-gtm-engineer-jobs",
    "/united-states-business-systems-analyst-jobs",
    "/remote-united-states-business-systems-analyst-jobs",
    "/united-states-gtm-program-manager-jobs",
    "/remote-united-states-gtm-program-manager-jobs",
    "/gtm-operations-jobs",
    "/salary-insights/strategy-ops-lead",
  ]) {
    assert.equal(paths.has(thin), false);
  }
});

test("a United States page lists stamped US roles and stays unpublished when the list repeats the global hub", () => {
  const page = unitedStatesMarketPageByPath("/united-states-jobs")!;
  const jobs = [
    ...Array.from({ length: 8 }, (_, index) =>
      role({ id: `us${index}`, title: "Operations Manager", unitedStatesMarket: true }),
    ),
    role({ id: "de1", title: "Operations Manager", location: "Remote • Germany", unitedStatesMarket: false }),
    role({ id: "de2", title: "Operations Manager", location: "Berlin", remotePolicy: "Hybrid", unitedStatesMarket: false }),
    role({ id: "de3", title: "Operations Manager", location: "Remote • Canada", unitedStatesMarket: false }),
    role({ id: "office", title: "Operations Manager", location: "New York", remotePolicy: "Onsite", unitedStatesMarket: true }),
  ];
  assert.deepEqual(
    jobsOnUnitedStatesMarketPage(jobs, page, now)
      .map((job) => job.id)
      .sort(),
    ["us0", "us1", "us2", "us3", "us4", "us5", "us6", "us7"],
  );
  assert.equal(unitedStatesMarketPageIsIndexable(8, 10, 8), false);
  assert.equal(unitedStatesMarketPageIsIndexable(8, 11, 8), true);
  const thin = jobs.filter((job) => job.id !== "de3");
  assert.equal(
    indexableUnitedStatesMarketPages(thin, now).some((entry) => entry.page.path === "/united-states-jobs"),
    true,
  );
  const repeatsGlobal = jobs.filter((job) => job.unitedStatesMarket);
  assert.equal(
    indexableUnitedStatesMarketPages(repeatsGlobal, now).some((entry) => entry.page.path === "/united-states-jobs"),
    false,
  );
  const shipped = indexableUnitedStatesMarketPages(jobs, now).find((entry) => entry.page.path === "/united-states-jobs");
  assert.equal(shipped?.count, 8);
});

test("catalog cards keep the United States flag after the posting body is dropped", () => {
  const job = role({
    id: "desc",
    title: "Revenue Operations Manager",
    location: "Remote",
    description: "This role is remote in the United States.",
  });
  const card = toBoardCard(job);
  card.unitedStatesMarket = true;
  assert.equal(card.description, "");
  const page = unitedStatesMarketPageByPath("/united-states-revenue-operations-jobs")!;
  assert.deepEqual(
    jobsOnUnitedStatesMarketPage([card], page, now).map((item) => item.id),
    ["desc"],
  );
});

test("United States routes, sitemap, footer, and category links stay wired", () => {
  const screen = fs.readFileSync(new URL("../components/UnitedStatesMarketScreen.tsx", import.meta.url), "utf8");
  const sitemap = fs.readFileSync(new URL("../app/sitemap.ts", import.meta.url), "utf8");
  const footer = fs.readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
  const categories = fs.readFileSync(new URL("../app/categories/page.tsx", import.meta.url), "utf8");
  const catalog = fs.readFileSync(new URL("./publicBoardCatalog.ts", import.meta.url), "utf8");
  assert.match(screen, /This list is live United States roles on CareersPal/);
  assert.match(screen, /freezeCatalog/);
  assert.match(screen, /page\.globalPath/);
  assert.match(sitemap, /indexableUnitedStatesMarketPages/);
  assert.match(footer, /indexableUnitedStatesMarketPages/);
  assert.match(categories, /indexableUnitedStatesMarketPages/);
  assert.match(catalog, /unitedStatesMarket/);
  assert.match(catalog, /public-board-catalog-v2/);
  for (const page of UNITED_STATES_MARKET_PAGES) {
    const route = fs.readFileSync(new URL(`../app${page.path}/page.tsx`, import.meta.url), "utf8");
    assert.match(route, new RegExp(`PATH = "${page.path}"`));
    assert.match(route, /unitedStatesMarketMetadata/);
    assert.match(route, /revalidate = 300/);
    assert.equal(route.includes("force-dynamic"), false);
  }
});
