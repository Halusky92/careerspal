import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import type { Job } from "../types";
import {
  SEO_SLICE_PAGES,
  indexableSeoSlicePages,
  jobsOnSeoSlicePage,
  seoSliceBySlug,
  seoSlicePageIsIndexable,
} from "./seoSlicePages";
import { TITLE_HUB_PAGES } from "./titleHubPages";

const now = Date.parse("2026-12-23T08:00:00.000Z");
const day = 24 * 60 * 60 * 1000;

function role(partial: Partial<Job> & { id: string; title: string }): Job {
  return {
    id: partial.id,
    title: partial.title,
    company: partial.company || "Northwind",
    location: partial.location ?? "Remote",
    type: partial.type || "Full-time",
    salary: partial.salary ?? "USD 140000–160000 a year",
    salaryMin: partial.salaryMin ?? 140000,
    salaryMax: partial.salaryMax ?? 160000,
    salaryCurrency: partial.salaryCurrency ?? "USD",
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
  };
}

test("slice paths stay unique and off existing title hubs", () => {
  const paths = new Set(SEO_SLICE_PAGES.map((page) => page.path));
  assert.equal(paths.size, SEO_SLICE_PAGES.length);
  for (const page of SEO_SLICE_PAGES) {
    assert.equal(page.path, `/${page.slug}`);
    assert.equal(TITLE_HUB_PAGES.some((hub) => hub.path === page.path), false);
    assert.equal(/interview|resume|tool/.test(page.slug), false);
  }
  assert.equal(seoSliceBySlug("singapore-jobs"), null);
  assert.equal(seoSliceBySlug("junior-jobs"), null);
  assert.equal(seoSliceBySlug("europe-jobs"), null);
  assert.equal(seoSliceBySlug("asia-jobs"), null);
  assert.equal(seoSliceBySlug("atlanta-jobs")?.path, "/atlanta-jobs");
  assert.equal(seoSliceBySlug("apac-jobs")?.path, "/apac-jobs");
});

test("a new slice stays unpublished under the minimum and lists live matches", () => {
  const canada = seoSliceBySlug("canada-jobs")!;
  const senior = seoSliceBySlug("senior-jobs")!;
  const band = seoSliceBySlug("100k-150k-jobs")!;
  const jobs = [
    role({ id: "ca", title: "Revenue Operations Manager", location: "Toronto, Canada" }),
    role({ id: "senior", title: "Senior Business Operations Manager", location: "Remote • United States" }),
    role({
      id: "band",
      title: "Sales Operations Analyst",
      salary: "USD 110000–130000 a year",
      salaryMin: 110000,
      salaryMax: 130000,
    }),
    role({ id: "hybrid-uk", title: "Deal Desk Manager", location: "London", remotePolicy: "Hybrid" }),
  ];
  assert.deepEqual(
    jobsOnSeoSlicePage(jobs, canada, now).map((job) => job.id),
    ["ca"],
  );
  assert.deepEqual(
    jobsOnSeoSlicePage(jobs, senior, now).map((job) => job.id),
    ["senior"],
  );
  assert.deepEqual(
    jobsOnSeoSlicePage(jobs, band, now).map((job) => job.id),
    ["band"],
  );
  assert.equal(seoSlicePageIsIndexable(7, "/toronto-jobs", 8), false);
  assert.equal(seoSlicePageIsIndexable(8, "/toronto-jobs", 8), true);
  assert.equal(seoSlicePageIsIndexable(7, "/canada-jobs", 8), true);
  assert.equal(seoSlicePageIsIndexable(5, "/canada-jobs", 8), false);
  assert.equal(indexableSeoSlicePages(jobs, now).length, 0);
});

test("slice routes, sitemap, footer, and category links stay wired", () => {
  const screen = fs.readFileSync(new URL("../components/SeoSliceScreen.tsx", import.meta.url), "utf8");
  const route = fs.readFileSync(new URL("../app/[slug]/page.tsx", import.meta.url), "utf8");
  const sitemap = fs.readFileSync(new URL("../app/sitemap.ts", import.meta.url), "utf8");
  const footer = fs.readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
  const categories = fs.readFileSync(new URL("../app/categories/page.tsx", import.meta.url), "utf8");
  assert.match(screen, /Not a market-wide survey/);
  assert.match(screen, /freezeCatalog/);
  assert.match(route, /dynamicParams = false/);
  assert.match(route, /SEO_SLICE_PAGES/);
  assert.match(sitemap, /indexableSeoSlicePages/);
  assert.match(footer, /indexableSeoSlicePages/);
  assert.match(categories, /indexableSeoSlicePages/);
});
