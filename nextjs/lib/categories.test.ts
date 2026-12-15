import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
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

test("Strategy & Operations is Operations even if the DB says Systems Design", () => {
  const job = { title: "Startup Products Strategy & Operations, Insights", category: "Systems Design" };
  assert.equal(resolveCategoryHub(job)?.slug, "operations");
  assert.equal(publicCategoryLabel(job), "Operations");
});

test("Sales Operations is RevOps", () => {
  assert.equal(publicCategoryLabel({ title: "Sales Operations Manager", category: "Unknown" }), "RevOps");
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

test("category pages use the jobs board and the index offers Premium at the monthly price", () => {
  const index = readFileSync(new URL("../app/categories/page.tsx", import.meta.url), "utf8");
  const hub = readFileSync(new URL("../app/categories/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(index, /PremiumPlanChoices/);
  assert.match(index, /BOARD_PREMIUM_PRICE/);
  assert.match(index, /bg-\[#282241\]/);
  assert.match(index, /bg-\[#E9E5F0\]/);
  assert.match(index, /text-\[#0F766E\]/);
  assert.match(index, /cp-teal-halo/);
  assert.match(index, /BOARD_PREMIUM_YEARLY_PRICE/);
  assert.match(index, /Every live role is on the board\. Apply is /);
  assert.match(index, /A free account gets one email on Tuesday/);
  assert.match(index, /instant matches from saved filters/);
  assert.match(index, /Those stop when the membership ends/);
  assert.equal(index.includes("after each search"), false);
  assert.equal(index.includes("72"), false);
  assert.equal(index.includes('tone="inverse"'), false);
  assert.equal(index.includes("PremiumFog"), false);
  assert.equal(index.includes("earlyCount"), false);
  assert.equal(index.includes("viewerTier"), false);
  assert.equal(index.includes("hidden total"), false);
  assert.equal(/before everyone else/i.test(index), false);
  const grid = index.indexOf("CATEGORY_HUBS.map");
  const premium = index.indexOf("Every live role is on the board");
  const remote = index.indexOf("Remote roles");
  assert.ok(grid > 0 && premium > grid && remote > premium);
  assert.match(hub, /JobsClient/);
  assert.match(hub, /lockedCategory=\{hub\.slug\}/);
  assert.match(hub, /hideCategory|lockedCategory/);
  assert.equal(hub.includes("CategoryRoleList"), false);
  assert.equal(hub.includes("Work type"), false);
  assert.equal(hub.includes("viewerTier"), false);
  assert.match(hub, /export const revalidate = 300/);
});
