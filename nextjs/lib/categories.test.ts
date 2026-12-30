import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  CATEGORY_SLUGS,
  boardCategoryLabel,
  boardCategorySlugs,
  categoryAvailability,
  earlyCountForCategory,
  categoryCountsForJobs,
  jobMatchesBoardCategory,
  normalizeBoardCategory,
  publicCategoryLabel,
  resolveCategoryHub,
} from "./categories";
import { PROFESSION_PAGES } from "./professionPages";

test("Strategy & Operations is Operations even if the DB says Systems Design", () => {
  const job = { title: "Startup Products Strategy & Operations, Insights", category: "Systems Design" };
  assert.equal(resolveCategoryHub(job)?.slug, "operations");
  assert.equal(publicCategoryLabel(job), "Operations");
});

test("Sales Operations is RevOps", () => {
  assert.equal(publicCategoryLabel({ title: "Sales Operations Manager", category: "Unknown" }), "RevOps");
});

test("a GTM program manager in Other counts once, in RevOps", () => {
  const titles = [
    "GTM Enablement Program Manager",
    "Strategic Program Manager, GTM Growth",
    "GTM Program Manager",
    "Program Manager -  GTM & AI Business Solutions",
    "Principal Technical Program Manager, GTM Integration & Launch",
    "Sr. Program Manager, GTM Programs",
    "GTM Program Manager",
    "Program Manager, GTM Strategic Programs",
  ];
  const jobs = [
    { title: "Revenue Operations Manager", category: "Marketing & Growth Ops" },
    ...titles.map((title) => ({ title, category: "Other" })),
    { title: "Workflow Specialist", category: "Other" },
    { title: "Software Engineer", category: "Other" },
  ];
  for (const title of titles) {
    assert.equal(resolveCategoryHub({ title, category: "Other" })?.slug, "revops", title);
  }
  assert.equal(resolveCategoryHub({ title: "Workflow Specialist", category: "Other" })?.slug, "operations");
  assert.equal(resolveCategoryHub({ title: "Software Engineer", category: "Other" }), null);
  assert.equal(resolveCategoryHub({ title: "GTM Engineer", category: "Other" }), null);
  assert.equal(
    resolveCategoryHub({
      title: "GTM Engineer",
      category: "Other",
      description: "Build go-to-market systems and internal process automation.",
    })?.slug,
    "operations",
  );
  const counts = categoryCountsForJobs(jobs);
  const hubs = ["operations", "systems", "automation", "revops", "product-ops", "chief-of-staff"];
  const assigned = hubs.reduce((sum, slug) => sum + (counts[slug] || 0), 0);
  assert.equal(counts["All Roles"], jobs.length);
  assert.equal(assigned, jobs.length - 1);
  assert.equal(counts.revops, titles.length + 1);
  assert.equal(counts.operations, 1);
});

test("a founder's associate and a CEO office title sit with chief of staff", () => {
  assert.equal(resolveCategoryHub({ title: "Founder's Associate", category: null })?.slug, "chief-of-staff");
  assert.equal(resolveCategoryHub({ title: "Operating Principal, CEO Office", category: null })?.slug, "chief-of-staff");
});

test("category counts follow the full visible board, not a short page", () => {
  const counts = categoryCountsForJobs([
    { title: "Revenue Operations Manager", category: null },
    { title: "Chief of Staff", category: null },
    { title: "Revenue Operations Analyst", category: null },
  ]);
  assert.equal(counts["All Roles"], 3);
  assert.equal(counts.revops, 2);
  assert.equal(counts["chief-of-staff"], 1);
});

test("a board category list matches any selected hub", () => {
  assert.equal(normalizeBoardCategory("chief-of-staff,operations"), "operations,chief-of-staff");
  assert.equal(normalizeBoardCategory("Operations"), "operations");
  assert.equal(normalizeBoardCategory("nope"), "All Roles");
  assert.deepEqual(boardCategorySlugs("revops,operations"), ["operations", "revops"]);
  const ops = { title: "Business Operations Manager", category: "Operations" };
  const rev = { title: "RevOps Manager", category: "Marketing & Growth Ops" };
  const staff = { title: "Chief of Staff", category: "Executive & Staff" };
  assert.equal(jobMatchesBoardCategory(ops, "operations,chief-of-staff"), true);
  assert.equal(jobMatchesBoardCategory(rev, "operations,chief-of-staff"), false);
  assert.equal(jobMatchesBoardCategory(staff, "operations,chief-of-staff"), true);
  assert.equal(jobMatchesBoardCategory(rev, "All Roles"), true);
});

test("a guest count leaves the first 24 hours out, and Premium includes them", () => {
  const now = Date.parse("2026-11-19T12:00:00.000Z");
  const jobs = [
    { title: "Revenue Operations Manager", category: null, publishedAt: "2026-11-10T12:00:00.000Z" },
    { title: "Revenue Operations Analyst", category: null, publishedAt: "2026-11-19T06:00:00.000Z" },
    { title: "Chief of Staff", category: null, publishedAt: "2026-11-19T08:00:00.000Z" },
  ];
  const guest = categoryAvailability(jobs, "guest", now);
  assert.equal(guest.open.revops, 2);
  assert.equal(guest.open["chief-of-staff"], 1);
  assert.equal(guest.early.revops, 1);
  assert.equal(guest.early["chief-of-staff"], 1);
  const paid = categoryAvailability(jobs, "paid", now);
  assert.equal(paid.open.revops, 2);
  assert.equal(paid.open["chief-of-staff"], 1);
  assert.equal(paid.early.revops, 0);
  assert.equal(earlyCountForCategory(guest.early, "All Roles"), null);
  assert.equal(earlyCountForCategory(guest.early, "revops"), 1);
  assert.equal(earlyCountForCategory(guest.early, "revops,chief-of-staff"), 2);
  assert.equal(boardCategoryLabel("revops"), "RevOps");
  assert.equal(boardCategoryLabel("revops,product-ops"), "RevOps and Product Ops");
});

test("category pages use the jobs board, and Compass sits next to Browse jobs", () => {
  const index = readFileSync(new URL("../app/categories/page.tsx", import.meta.url), "utf8");
  const hub = readFileSync(new URL("../app/categories/[slug]/page.tsx", import.meta.url), "utf8");
  assert.equal(index.includes("PremiumPlanChoices"), false);
  assert.equal(index.includes("BOARD_PREMIUM_PRICE"), false);
  assert.equal(index.includes("cp-teal-halo"), false);
  assert.match(index, /bg-\[#282241\]/);
  assert.match(index, /bg-\[#E9E5F0\]/);
  assert.match(index, /text-\[#0F766E\]/);
  assert.match(index, /Browse jobs/);
  assert.match(index, /href="\/onboard"/);
  assert.match(index, /Compass/);
  assert.match(index, /These are what the categories hold\./);
  assert.equal(index.includes("The number is how many roles are on the board."), false);
  assert.match(index, /loadPublicBoardHeaderStats\(\)/);
  assert.equal(index.includes("loadHomeBoardSnapshot"), false);
  assert.match(index, /active=\{header\.active\}/);
  assert.match(index, /newThisWeek=\{header\.newThisWeek\}/);
  assert.match(index, /companies=\{header\.companies\}/);
  assert.match(index, /variant="inline"/);
  const hold = index.indexOf("These are what the categories hold.");
  const counts = index.indexOf("<CategoryBoardCounts");
  const grid = index.indexOf("{CATEGORY_HUBS.map");
  assert.ok(hold > 0 && counts > hold && grid > counts);
  const loading = readFileSync(new URL("../app/categories/loading.tsx", import.meta.url), "utf8");
  assert.match(loading, /These are what the categories hold\./);
  assert.equal(loading.includes("The number is how many roles are on the board."), false);
  assert.equal(index.includes("after each search"), false);
  assert.equal(index.includes("72"), false);
  assert.equal(index.includes('tone="inverse"'), false);
  assert.equal(index.includes("PremiumFog"), false);
  assert.equal(index.includes("earlyCount"), false);
  assert.equal(index.includes("viewerTier"), false);
  assert.equal(index.includes("hidden total"), false);
  assert.equal(/before everyone else/i.test(index), false);
  const browse = index.indexOf("Browse jobs");
  const compass = index.indexOf('href="/onboard"');
  const remote = index.indexOf("Remote roles");
  assert.ok(browse > 0 && compass > browse && grid > compass && remote > grid);
  assert.match(hub, /JobsClient/);
  assert.match(hub, /lockedCategory=\{hub\.slug\}/);
  assert.match(hub, /hideCategory|lockedCategory/);
  assert.equal(hub.includes("CategoryRoleList"), false);
  assert.equal(hub.includes("Work type"), false);
  assert.equal(hub.includes("viewerTier"), false);
  assert.match(hub, /export const revalidate = 300/);
});

test("category and profession routes are prerendered from one board and prefetched", () => {
  const hub = readFileSync(new URL("../app/categories/[slug]/page.tsx", import.meta.url), "utf8");
  const index = readFileSync(new URL("../app/categories/page.tsx", import.meta.url), "utf8");
  const professions = readFileSync(new URL("../app/remote-jobs/[slug]/page.tsx", import.meta.url), "utf8");
  const warm = readFileSync(new URL("./warmPage.ts", import.meta.url), "utf8");
  const nav = readFileSync(new URL("../components/Navbar.tsx", import.meta.url), "utf8");
  const footer = readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
  assert.match(hub, /export function generateStaticParams/);
  assert.match(hub, /CATEGORY_SLUGS\.map/);
  assert.match(hub, /loadCachedBoardCatalog/);
  assert.match(hub, /min-h-\[100dvh\]/);
  assert.equal(hub.includes("force-dynamic"), false);
  assert.equal(hub.includes("searchParams"), false);
  assert.match(index, /loadCachedBoardCatalog/);
  assert.match(index, /prefetch/);
  assert.match(professions, /export function generateStaticParams/);
  assert.match(professions, /PROFESSION_PAGES\.map/);
  assert.match(professions, /export const revalidate = 300/);
  assert.match(professions, /dynamicParams = false/);
  assert.match(hub, /dynamicParams = false/);
  assert.equal(professions.includes("force-dynamic"), false);
  assert.equal(nav.includes("BOARD_PREFETCH_HREFS"), false);
  assert.equal(nav.includes("warmPages"), false);
  assert.match(footer, /href=\{`\/categories\/\$\{hub\.slug\}`\} prefetch/);
  assert.match(footer, /href=\{entry\.path\} prefetch/);
  for (const slug of CATEGORY_SLUGS) assert.match(warm, new RegExp(`"/categories/${slug}"`));
  for (const page of PROFESSION_PAGES) {
    if (page.path === "/remote-jobs/gtm-operations" || page.path === "/remote-jobs/partner-operations") {
      assert.equal(warm.includes(`"${page.path}"`), false);
      continue;
    }
    assert.match(warm, new RegExp(`"${page.path}"`));
  }
  assert.match(index, /indexableTitleHubPages/);
});
