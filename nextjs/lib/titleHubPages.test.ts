import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import type { Job } from "../types";
import { CATEGORY_SLUGS } from "./categories";
import { PROFESSION_PAGES } from "./professionPages";
import { REMOTE_ROLE_PAGES } from "./remoteRolePages";
import {
  TITLE_HUB_INDEX_MIN,
  TITLE_HUB_PAGES,
  indexableTitleHubPages,
  jobsOnTitleHubPage,
  titleHubBySlug,
  titleHubForSalarySlug,
  titleHubPageIsIndexable,
  titleHubPathsCollide,
} from "./titleHubPages";

const now = Date.parse("2026-12-13T16:00:00.000Z");
const day = 24 * 60 * 60 * 1000;

function role(partial: Partial<Job> & { id: string; title: string }): Job {
  return {
    id: partial.id,
    title: partial.title,
    company: partial.company || "Northwind",
    location: partial.location ?? "Remote",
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
    companyVerified: partial.companyVerified,
  };
}

test("title hub paths stay off existing category, remote, and profession URLs", () => {
  assert.equal(TITLE_HUB_PAGES.length, 23);
  assert.equal(titleHubPathsCollide().length, 0);
  assert.equal(titleHubBySlug("salesforce-administrator"), null);
  assert.equal(
    TITLE_HUB_PAGES.some((page) => page.path === "/salesforce-administrator-jobs"),
    false,
  );
  assert.equal(titleHubBySlug("business-systems-analyst")?.path, "/business-systems-analyst-jobs");
  assert.equal(titleHubBySlug("gtm-program-manager"), null);
  assert.equal(titleHubBySlug("product-marketing-operations"), null);
  assert.equal(titleHubBySlug("deal-desk-analyst")?.path, "/deal-desk-analyst-jobs");
  assert.equal(titleHubBySlug("customer-success-operations")?.path, "/customer-success-operations-jobs");
  for (const page of TITLE_HUB_PAGES) {
    assert.equal(page.path, `/${page.slug}-jobs`);
    assert.equal(CATEGORY_SLUGS.some((slug) => `/categories/${slug}` === page.path), false);
    assert.equal(REMOTE_ROLE_PAGES.some((remote) => remote.path === page.path), false);
    assert.equal(PROFESSION_PAGES.some((profession) => profession.path === page.path), false);
    assert.equal(/united|salary|resume|interview|tool/.test(page.slug), false);
  }
});

test("a title hub lists remote and hybrid public roles and leaves onsite titles out", () => {
  const sales = titleHubBySlug("sales-operations-manager")!;
  const strategy = titleHubBySlug("strategy-and-operations")!;
  const jobs = [
    role({ id: "som", title: "Sales Operations Manager" }),
    role({ id: "senior", title: "Senior Sales Operations Manager" }),
    role({ id: "mgr", title: "Manager, Sales Operations" }),
    role({ id: "analyst", title: "Sales Operations Analyst" }),
    role({ id: "post", title: "Post-Sales Operations Manager" }),
    role({ id: "hybrid", title: "Sales Ops Manager", location: "Hybrid • Berlin", remotePolicy: "Hybrid" }),
    role({ id: "office", title: "Sales Operations Manager", location: "New York", remotePolicy: "Onsite" }),
    role({ id: "draft", title: "Sales Operations Manager", status: "draft" }),
    role({ id: "strategy", title: "Strategy Operations Manager" }),
    role({ id: "and", title: "Strategy and Operations Lead" }),
  ];
  assert.deepEqual(
    jobsOnTitleHubPage(jobs, sales, now)
      .map((job) => job.id)
      .sort(),
    ["hybrid", "mgr", "senior", "som"],
  );
  assert.deepEqual(
    jobsOnTitleHubPage(jobs, strategy, now)
      .map((job) => job.id)
      .sort(),
    ["and", "strategy"],
  );
});

test("fewer than eight live roles is not a title hub", () => {
  assert.equal(TITLE_HUB_INDEX_MIN, 8);
  assert.equal(titleHubPageIsIndexable(7), false);
  assert.equal(titleHubPageIsIndexable(8), true);
  assert.equal(titleHubPageIsIndexable(7, "/gtm-systems-jobs"), true);
  assert.equal(titleHubPageIsIndexable(5, "/gtm-systems-jobs"), false);
  const thin = Array.from({ length: 5 }, (_, index) => role({ id: `g${index}`, title: "GTM Systems Engineer" }));
  assert.deepEqual(indexableTitleHubPages(thin, now), []);
  const kept = Array.from({ length: 7 }, (_, index) => role({ id: `k${index}`, title: "GTM Systems Engineer" }));
  assert.deepEqual(
    indexableTitleHubPages(kept, now).map((entry) => entry.page.path),
    ["/gtm-systems-jobs", "/gtm-jobs"],
  );
  const ready = Array.from({ length: 8 }, (_, index) => role({ id: `d${index}`, title: "Deal Desk Analyst" }));
  const pages = indexableTitleHubPages(ready, now);
  assert.deepEqual(
    pages.map((entry) => entry.page.path),
    ["/deal-desk-jobs", "/deal-desk-analyst-jobs"],
  );
  assert.equal(pages[0].count, 8);
});

test("new title hubs match the live profession phrases and keep analyst lists narrower", () => {
  const sales = titleHubBySlug("sales-operations")!;
  const analyst = titleHubBySlug("sales-operations-analyst")!;
  const gtm = titleHubBySlug("gtm-engineer")!;
  const strategy = titleHubBySlug("gtm-strategy-and-operations")!;
  const jobs = [
    role({ id: "som", title: "Sales Operations Manager" }),
    role({ id: "analyst", title: "Senior Sales Operations Analyst" }),
    role({ id: "ops-analyst", title: "Sr. Sales Ops Analyst, West Coast" }),
    role({ id: "gtm", title: "GTM Engineer" }),
    role({ id: "growth", title: "Growth GTM Engineer, Revenue Operations" }),
    role({ id: "systems", title: "GTM Systems Engineer" }),
    role({ id: "strategy", title: "GTM Strategy & Operations Manager" }),
    role({ id: "plain", title: "Strategy and Operations Manager" }),
    role({ id: "product", title: "Product Operations Manager II, GTM Strategy" }),
  ];
  assert.deepEqual(
    jobsOnTitleHubPage(jobs, sales, now)
      .map((job) => job.id)
      .sort(),
    ["analyst", "ops-analyst", "som"],
  );
  assert.deepEqual(
    jobsOnTitleHubPage(jobs, analyst, now)
      .map((job) => job.id)
      .sort(),
    ["analyst", "ops-analyst"],
  );
  assert.deepEqual(
    jobsOnTitleHubPage(jobs, gtm, now)
      .map((job) => job.id)
      .sort(),
    ["growth", "gtm"],
  );
  assert.deepEqual(
    jobsOnTitleHubPage(jobs, strategy, now).map((job) => job.id),
    ["strategy"],
  );
});

test("salary aliases point at the matching title hub", () => {
  assert.equal(titleHubForSalarySlug("sales-operations-manager")?.path, "/sales-operations-manager-jobs");
  assert.equal(titleHubForSalarySlug("revops-manager")?.path, "/revenue-operations-jobs");
  assert.equal(titleHubForSalarySlug("gtm-systems-engineer")?.path, "/gtm-systems-jobs");
  assert.equal(titleHubForSalarySlug("salesforce-developer")?.path, "/salesforce-developer-jobs");
  assert.equal(titleHubForSalarySlug("gtm-engineer")?.path, "/gtm-engineer-jobs");
  assert.equal(titleHubForSalarySlug("gtm-strategy-operations")?.path, "/gtm-strategy-and-operations-jobs");
  assert.equal(titleHubForSalarySlug("program-manager")?.path, "/program-manager-jobs");
});

test("the GTM family hub lists GTM titles and leaves narrower hubs intact", () => {
  const family = titleHubBySlug("gtm")!;
  const engineer = titleHubBySlug("gtm-engineer")!;
  const manager = titleHubBySlug("program-manager")!;
  const jobs = [
    role({ id: "eng", title: "GTM Engineer" }),
    role({ id: "systems", title: "GTM Systems Engineer" }),
    role({ id: "strategy", title: "GTM Strategy and Operations Manager" }),
    role({ id: "ops", title: "GTM Operations Specialist" }),
    role({ id: "pm", title: "GTM Program Manager" }),
    role({ id: "plain", title: "Program Manager, Strategy & Operations (Remote)" }),
    role({ id: "sales", title: "Sales Operations Manager" }),
    role({ id: "stack", title: "Full Stack Engineer, GTM Systems" }),
    role({ id: "tpm", title: "Principal Technical Program Manager, GTM Integration & Launch" }),
    role({ id: "carrier", title: "Program Manager, Carrier Operations & Governance" }),
  ];
  assert.deepEqual(
    jobsOnTitleHubPage(jobs, family, now)
      .map((job) => job.id)
      .sort(),
    ["eng", "ops", "pm", "strategy", "systems"],
  );
  assert.deepEqual(
    jobsOnTitleHubPage(jobs, engineer, now).map((job) => job.id),
    ["eng"],
  );
  assert.deepEqual(
    jobsOnTitleHubPage(jobs, manager, now)
      .map((job) => job.id)
      .sort(),
    ["plain", "pm"],
  );
});

test("title hub routes, sitemap, and directory links stay wired", () => {
  const screen = fs.readFileSync(new URL("../components/TitleHubScreen.tsx", import.meta.url), "utf8");
  const sitemap = fs.readFileSync(new URL("../app/sitemap.ts", import.meta.url), "utf8");
  const categories = fs.readFileSync(new URL("../app/categories/page.tsx", import.meta.url), "utf8");
  const footer = fs.readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
  assert.match(screen, /freezeCatalog/);
  assert.match(screen, /href="\/jobs"/);
  assert.match(screen, /JobsClient/);
  assert.equal(screen.includes("salesforce-administrator"), false);
  assert.match(sitemap, /indexableTitleHubPages/);
  assert.match(categories, /indexableTitleHubPages/);
  assert.match(footer, /indexableTitleHubPages/);
  for (const page of TITLE_HUB_PAGES) {
    const route = fs.readFileSync(new URL(`../app/${page.slug}-jobs/page.tsx`, import.meta.url), "utf8");
    assert.match(route, new RegExp(`slug="${page.slug}"|SLUG = "${page.slug}"`));
    assert.match(route, /titleHubMetadata/);
    assert.equal(route.includes("force-dynamic"), false);
  }
});
