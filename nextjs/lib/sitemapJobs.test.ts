import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { jobsForPublicSitemap, sitemapLastModified } from "./sitemapJobs";

const now = Date.parse("2026-12-17T12:00:00+01:00");

test("the sitemap lists every live role and leaves out a dead one", () => {
  const live = {
    id: "live",
    status: "published",
    origin: "ashby",
    timestamp: now - 2 * 24 * 60 * 60 * 1000,
  };
  const early = {
    id: "early",
    status: "published",
    origin: "greenhouse",
    timestamp: now - 2 * 60 * 60 * 1000,
    publishedAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
  };
  const noPosting = {
    id: "remote",
    status: "published",
    origin: "lever",
    timestamp: now - 24 * 60 * 60 * 1000,
    location: "Remote",
  };
  const draft = { id: "draft", status: "draft", origin: "ashby", timestamp: now };
  const employerOld = {
    id: "old-employer",
    status: "published",
    origin: "employer",
    timestamp: now - 40 * 24 * 60 * 60 * 1000,
  };
  const rejected = { id: "perk", status: "rejected", origin: "ashby", timestamp: now };
  const listed = jobsForPublicSitemap([live, early, noPosting, draft, employerOld, rejected], now);
  assert.deepEqual(listed.map((job) => job.id), ["live", "early", "remote"]);
});

test("lastmod stays the source date when the nightly sync touches a role", () => {
  const posted = Date.parse("2025-05-03T00:00:00.000Z");
  const stale = sitemapLastModified(
    {
      timestamp: posted,
      updatedAt: "2026-12-18T00:30:00.000Z",
      origin: "greenhouse",
    },
    now,
  );
  assert.equal(stale?.toISOString(), new Date(posted).toISOString());
  assert.notEqual(stale?.toISOString().slice(0, 10), "2026-12-18");

  const freshPosted = now - 5 * 24 * 60 * 60 * 1000;
  const touched = sitemapLastModified(
    {
      timestamp: freshPosted,
      updatedAt: new Date(now).toISOString(),
    },
    now,
  );
  assert.equal(touched?.toISOString(), new Date(freshPosted).toISOString());
  assert.notEqual(touched?.toISOString(), new Date(now).toISOString());

  const newToday = sitemapLastModified(
    {
      timestamp: now,
      updatedAt: new Date(now).toISOString(),
      publishedAt: new Date(now).toISOString(),
    },
    now,
  );
  assert.equal(newToday?.toISOString(), new Date(now).toISOString());
  assert.equal(sitemapLastModified({ updatedAt: new Date(now).toISOString() }, now), undefined);
});

test("roles past the first screen are still sitemap URLs", () => {
  const jobs = Array.from({ length: 80 }, (_, index) => ({
    id: `job-${index}`,
    status: "published" as const,
    origin: "ashby",
    timestamp: now - 2 * 24 * 60 * 60 * 1000,
  }));
  assert.equal(jobsForPublicSitemap(jobs, now).length, jobs.length);
  const sitemap = fs.readFileSync(new URL("../app/sitemap.ts", import.meta.url), "utf8");
  assert.equal(sitemap.includes("BOARD_FIRST_PAINT"), false);
  assert.equal(sitemap.includes(".slice("), false);
});

test("robots.txt points at the XML sitemap", () => {
  const source = fs.readFileSync(new URL("../app/robots.ts", import.meta.url), "utf8");
  assert.match(source, /sitemap\.xml/);
  const sitemap = fs.readFileSync(new URL("../app/sitemap.ts", import.meta.url), "utf8");
  assert.match(sitemap, /jobsForPublicSitemap/);
  assert.equal(sitemap.includes("offersGoogleJobPosting"), false);
  assert.equal(sitemap.includes("COMPASS_FLOW"), false);
  assert.equal(sitemap.includes("/onboard"), false);
  assert.match(sitemap, /salary-insights\/\$\{role\.slug\}/);
  assert.match(sitemap, /salary-insights\/united-states/);
  assert.match(sitemap, /companiesForViewer/);
  assert.match(sitemap, /indexableTitleHubPages/);
  assert.match(sitemap, /indexableUnitedStatesMarketPages/);
  assert.match(sitemap, /indexableSeoSlicePages/);
  assert.match(sitemap, /loadSitemapCatalog/);
  assert.match(sitemap, /publishedSeoSitemapPaths/);
  assert.match(sitemap, /unstable_noStore/);
});

test("onboard steps stay out of search and company cards link to role pages", () => {
  const layout = fs.readFileSync(new URL("../app/onboard/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /index: false/);
  assert.match(layout, /follow: true/);
  const companies = fs.readFileSync(new URL("../app/companies/CompaniesClient.tsx", import.meta.url), "utf8");
  assert.match(companies, /<Suspense fallback=\{null\}>\s*<AlertNewRoles kind="companies" \/>/);
  const page = fs.readFileSync(new URL("../app/companies/page.tsx", import.meta.url), "utf8");
  assert.match(page, /href=\{`\/companies\/\$\{company\.slug\}`\}/);
  const board = fs.readFileSync(new URL("../components/CompanyRoleBoard.tsx", import.meta.url), "utf8");
  assert.match(board, /href=\{`\/jobs\/\$\{createJobSlug/);
  const home = fs.readFileSync(new URL("../app/(home)/page.tsx", import.meta.url), "utf8");
  assert.match(home, /alternates: \{ canonical: getCanonicalSiteUrl\(\) \}/);
  const layoutSrc = fs.readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.equal(layoutSrc.includes("salary on every listing"), false);
  const notion = fs.readFileSync(new URL("../app/jobs/notion/page.tsx", import.meta.url), "utf8");
  assert.match(notion, /permanentRedirect\("\/companies\/notion"\)/);
  const nextConfig = fs.readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");
  assert.match(nextConfig, /source: "\/jobs\/notion", destination: "\/companies\/notion", permanent: true/);
  const salaryView = fs.readFileSync(new URL("../components/SalaryRoleView.tsx", import.meta.url), "utf8");
  assert.match(salaryView, /href=\{job\.href\}/);
  assert.equal(salaryView.includes("/jobs?jobId="), false);
});
