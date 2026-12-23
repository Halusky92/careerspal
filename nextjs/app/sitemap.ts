import type { MetadataRoute } from "next";
import { createCompanySlug, createJobSlug } from "../lib/jobs";
import { CATEGORY_SLUGS } from "../lib/categories";
import { indexableRemoteRolePages } from "../lib/remoteRolePages";
import { indexableProfessionPages } from "../lib/professionPages";
import { indexableTitleHubPages } from "../lib/titleHubPages";
import { indexableUnitedStatesMarketPages } from "../lib/unitedStatesMarketPages";
import { indexableSeoSlicePages } from "../lib/seoSlicePages";
import { getCanonicalSiteUrl } from "../lib/alerts/siteUrl";
import { isNonProductionDeployment } from "../lib/siteIndexing";
import { isFreshSourcePosting } from "../lib/jobPostingLd";
import { loadCachedBoardCatalog } from "../lib/publicBoardCatalog";
import { jobsForPublicSitemap, sitemapLastModified } from "../lib/sitemapJobs";
import { companiesForViewer } from "../lib/companiesBoard";
import { indexableUnitedStatesSalaryRoles, salaryIndexForBoard, salaryUnitedStatesIndexForBoard } from "../lib/salaryBoardCache";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (isNonProductionDeployment()) return [];
  const baseUrl = getCanonicalSiteUrl();

  const staticRoutes = [
    "",
    "/jobs",
    "/companies",
    "/categories",
    "/alerts",
    "/post-a-job",
    "/pricing",
    "/about",
    "/support",
    "/faq",
    "/scam-alert",
    "/hire-talent",
    "/salary-insights",
    "/privacy",
    "/terms",
    "/accessibility",
  ];

  const entries: MetadataRoute.Sitemap = staticRoutes.map((path) => ({
    url: `${baseUrl}${path}`,
  }));

  const catalog = await loadCachedBoardCatalog().catch(() => []);
  // Every live role is listed. The board only paints the first screen and keeps the rest behind Show more.
  // A crawler opens /jobs/[slug] from this file. lastmod is the source date, even after a nightly touch. Dead roles stay out.
  const live = jobsForPublicSitemap(catalog);

  for (const job of live) {
    const lastModified = sitemapLastModified(job);
    entries.push({
      url: `${baseUrl}/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`,
      ...(lastModified ? { lastModified } : {}),
    });
  }

  const companies = new Map<string, number>();
  for (const company of companiesForViewer(live, "guest")) {
    if ((company.liveRoles || 0) < 1) continue;
    const slug = (company.slug || "").trim() || createCompanySlug({ name: company.name });
    if (!slug) continue;
    companies.set(slug, 0);
  }
  for (const job of live) {
    const name = (job.company || "").trim();
    if (!name) continue;
    const slug = ((job.companySlug || "").trim() || createCompanySlug({ name })).trim();
    if (!slug || !companies.has(slug)) continue;
    const stamp = sitemapLastModified(job);
    const ts = stamp ? stamp.getTime() : 0;
    companies.set(slug, Math.max(companies.get(slug) || 0, ts));
  }
  for (const [slug, ts] of companies) {
    const lastModified = ts > 0 ? new Date(ts) : undefined;
    entries.push({
      url: `${baseUrl}/companies/${slug}`,
      ...(lastModified ? { lastModified } : {}),
    });
  }

  for (const slug of CATEGORY_SLUGS) {
    entries.push({ url: `${baseUrl}/categories/${slug}` });
  }

  for (const entry of indexableRemoteRolePages(live)) {
    let lastModified: Date | undefined;
    for (const job of entry.jobs) {
      const stamp = sitemapLastModified(job);
      if (stamp && (!lastModified || stamp.getTime() > lastModified.getTime())) lastModified = stamp;
    }
    entries.push({
      url: `${baseUrl}${entry.page.path}`,
      ...(lastModified ? { lastModified } : {}),
    });
  }

  for (const entry of indexableProfessionPages(live)) {
    let lastModified: Date | undefined;
    for (const job of entry.jobs) {
      if (!isFreshSourcePosting(job)) continue;
      const stamp = sitemapLastModified(job);
      if (stamp && (!lastModified || stamp.getTime() > lastModified.getTime())) lastModified = stamp;
    }
    entries.push({
      url: `${baseUrl}${entry.page.path}`,
      ...(lastModified ? { lastModified } : {}),
    });
  }

  for (const entry of indexableUnitedStatesMarketPages(live)) {
    let lastModified: Date | undefined;
    for (const job of entry.jobs) {
      if (!isFreshSourcePosting(job)) continue;
      const stamp = sitemapLastModified(job);
      if (stamp && (!lastModified || stamp.getTime() > lastModified.getTime())) lastModified = stamp;
    }
    entries.push({
      url: `${baseUrl}${entry.page.path}`,
      ...(lastModified ? { lastModified } : {}),
    });
  }

  for (const entry of indexableSeoSlicePages(live)) {
    let lastModified: Date | undefined;
    for (const job of entry.jobs) {
      if (!isFreshSourcePosting(job)) continue;
      const stamp = sitemapLastModified(job);
      if (stamp && (!lastModified || stamp.getTime() > lastModified.getTime())) lastModified = stamp;
    }
    entries.push({
      url: `${baseUrl}${entry.page.path}`,
      ...(lastModified ? { lastModified } : {}),
    });
  }

  for (const entry of indexableTitleHubPages(live)) {
    let lastModified: Date | undefined;
    for (const job of entry.jobs) {
      if (!isFreshSourcePosting(job)) continue;
      const stamp = sitemapLastModified(job);
      if (stamp && (!lastModified || stamp.getTime() > lastModified.getTime())) lastModified = stamp;
    }
    entries.push({
      url: `${baseUrl}${entry.page.path}`,
      ...(lastModified ? { lastModified } : {}),
    });
  }

  const salaryIndex = await salaryIndexForBoard().catch(() => null);
  if (salaryIndex) {
    for (const category of salaryIndex.categories) {
      for (const role of category.roles) {
        entries.push({ url: `${baseUrl}/salary-insights/${role.slug}` });
      }
    }
  }

  const usSalaryIndex = await salaryUnitedStatesIndexForBoard().catch(() => null);
  if (usSalaryIndex && usSalaryIndex.postings >= 3) {
    entries.push({ url: `${baseUrl}/salary-insights/united-states` });
    const usRoles = await indexableUnitedStatesSalaryRoles().catch(() => []);
    for (const role of usRoles) {
      entries.push({ url: `${baseUrl}/salary-insights/united-states/${role.slug}` });
    }
  }

  return entries;
}
