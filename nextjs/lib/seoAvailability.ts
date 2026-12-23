/**
 * SEO landing availability.
 *
 * New pages still need the publish minima:
 * title hub 8, remote profession 5, remote family hub 3, US title hub 8 US and
 * 3 outside, US remote page 5 US remote and 3 outside, salary page 3 USD
 * listing midpoints.
 *
 * An already published URL stays live, indexable, and in the sitemap until the
 * keep floor fails. One closed role does not 404, noindex, or drop that URL.
 * A URL that falls through the keep floor must meet the full publish minimum
 * before it can ship again.
 */

export const TITLE_HUB_KEEP_MIN = 6;
export const PROFESSION_KEEP_MIN = 3;
export const REMOTE_ROLE_KEEP_MIN = 2;
export const SALARY_ROLE_KEEP_MIN = 2;
export const UNITED_STATES_UNIQUE_KEEP_MIN = 1;

/**
 * Paths that were live on 22 Dec 2026 after PR 531, plus salary URLs then in the sitemap.
 * PR 543 paths that returned 200 on 23 Dec 2026 are included so a failed jobs read
 * still lists them in the sitemap fallback.
 */
export const PUBLISHED_SEO_PATHS = new Set<string>([
  "/remote-revops-jobs",
  "/remote-operations-jobs",
  "/remote-automation-jobs",
  "/remote-product-operations-jobs",
  "/remote-business-operations-jobs",
  "/remote-systems-jobs",
  "/remote-chief-of-staff-jobs",
  "/remote-gtm-jobs",
  "/remote-jobs/revenue-operations",
  "/remote-jobs/strategy-and-operations",
  "/remote-jobs/sales-operations",
  "/remote-jobs/marketing-operations",
  "/remote-jobs/deal-desk",
  "/remote-jobs/business-systems",
  "/remote-jobs/customer-operations",
  "/remote-jobs/gtm-engineer",
  "/remote-jobs/automation-engineer",
  "/remote-jobs/sales-operations-analyst",
  "/remote-jobs/revenue-operations-analyst",
  "/remote-jobs/salesforce-developer",
  "/remote-jobs/gtm-automation-engineer",
  "/remote-jobs/program-manager",
  "/remote-jobs/business-systems-analyst",
  "/remote-jobs/gtm-program-manager",
  "/remote-jobs/product-marketing-operations",
  "/sales-operations-manager-jobs",
  "/revenue-operations-jobs",
  "/strategy-and-operations-jobs",
  "/business-operations-jobs",
  "/deal-desk-jobs",
  "/product-operations-jobs",
  "/chief-of-staff-jobs",
  "/business-systems-jobs",
  "/gtm-systems-jobs",
  "/marketing-operations-jobs",
  "/sales-operations-jobs",
  "/gtm-engineer-jobs",
  "/automation-engineer-jobs",
  "/sales-operations-analyst-jobs",
  "/revenue-operations-analyst-jobs",
  "/customer-operations-jobs",
  "/salesforce-developer-jobs",
  "/gtm-strategy-and-operations-jobs",
  "/gtm-jobs",
  "/program-manager-jobs",
  "/united-states-jobs",
  "/remote-united-states-jobs",
  "/united-states-operations-jobs",
  "/united-states-revops-jobs",
  "/united-states-automation-jobs",
  "/united-states-chief-of-staff-jobs",
  "/united-states-sales-operations-manager-jobs",
  "/united-states-revenue-operations-jobs",
  "/united-states-strategy-and-operations-jobs",
  "/united-states-business-operations-jobs",
  "/united-states-deal-desk-jobs",
  "/united-states-product-operations-jobs",
  "/united-states-marketing-operations-jobs",
  "/united-states-sales-operations-jobs",
  "/united-states-gtm-engineer-jobs",
  "/united-states-automation-engineer-jobs",
  "/united-states-revenue-operations-analyst-jobs",
  "/remote-united-states-operations-jobs",
  "/remote-united-states-revops-jobs",
  "/remote-united-states-automation-jobs",
  "/remote-united-states-product-operations-jobs",
  "/remote-united-states-chief-of-staff-jobs",
  "/remote-united-states-business-operations-jobs",
  "/remote-united-states-revenue-operations-jobs",
  "/remote-united-states-strategy-and-operations-jobs",
  "/remote-united-states-sales-operations-jobs",
  "/remote-united-states-marketing-operations-jobs",
  "/remote-united-states-revenue-operations-analyst-jobs",
  "/united-states-gtm-jobs",
  "/united-states-program-manager-jobs",
  "/remote-united-states-gtm-jobs",
  "/remote-united-states-program-manager-jobs",
  "/salary-insights",
  "/salary-insights/automation-engineer",
  "/salary-insights/business-operations",
  "/salary-insights/business-operations-associate",
  "/salary-insights/business-operations-lead",
  "/salary-insights/business-operations-manager",
  "/salary-insights/business-systems-analyst",
  "/salary-insights/business-systems-engineer",
  "/salary-insights/chief-of-staff",
  "/salary-insights/chief-of-staff-to-the-ceo",
  "/salary-insights/deal-desk-analyst",
  "/salary-insights/deal-desk-lead",
  "/salary-insights/deal-desk-manager",
  "/salary-insights/director-revenue-operations",
  "/salary-insights/gtm-automation-engineer",
  "/salary-insights/gtm-engineer",
  "/salary-insights/gtm-strategy-operations",
  "/salary-insights/gtm-systems-engineer",
  "/salary-insights/head-of-revenue-operations",
  "/salary-insights/manager-sales-operations",
  "/salary-insights/manager-strategy-operations",
  "/salary-insights/marketing-operations-associate",
  "/salary-insights/marketing-operations-manager",
  "/salary-insights/partner-program-operations-manager",
  "/salary-insights/post-sales-operations-manager",
  "/salary-insights/product-operations-manager",
  "/salary-insights/program-manager",
  "/salary-insights/revenue-operations-analyst",
  "/salary-insights/revenue-operations-lead",
  "/salary-insights/revenue-operations-manager",
  "/salary-insights/revops-manager",
  "/salary-insights/revops-program-manager",
  "/salary-insights/sales-operations-analyst",
  "/salary-insights/sales-operations-manager",
  "/salary-insights/sales-operations-specialist",
  "/salary-insights/salesforce-developer",
  "/salary-insights/strategy-operations",
  "/salary-insights/strategy-operations-lead",
  "/salary-insights/strategy-operations-manager",
  "/salary-insights/strategy-ops-lead",
  "/salary-insights/united-states",
  "/salary-insights/united-states/product-operations-manager",
  "/salary-insights/united-states/revenue-operations-analyst",
  "/customer-success-operations-jobs",
  "/business-systems-analyst-jobs",
  "/deal-desk-analyst-jobs",
  "/united-states-customer-operations-jobs",
  "/canada-jobs",
  "/remote-austin-jobs",
  "/boston-jobs",
  "/seattle-jobs",
  "/remote-seattle-jobs",
  "/atlanta-jobs",
  "/remote-atlanta-jobs",
  "/palo-alto-jobs",
  "/apac-jobs",
  "/remote-apac-jobs",
  "/remote-singapore-jobs",
  "/senior-jobs",
]);

export function seoPathIsPublished(path: string): boolean {
  return PUBLISHED_SEO_PATHS.has(path);
}

export function seoKeepMin(publishMin: number): number {
  if (publishMin >= 8) return TITLE_HUB_KEEP_MIN;
  if (publishMin >= 5) return PROFESSION_KEEP_MIN;
  if (publishMin >= 3) return REMOTE_ROLE_KEEP_MIN;
  return 1;
}

export function seoCountKeepsLive(path: string, count: number, publishMin: number): boolean {
  if (seoPathIsPublished(path)) return count >= seoKeepMin(publishMin);
  return count >= publishMin;
}

export function salaryRoleMinForSlug(slug: string, unitedStates = false): number {
  const path = unitedStates ? `/salary-insights/united-states/${slug}` : `/salary-insights/${slug}`;
  return seoPathIsPublished(path) ? SALARY_ROLE_KEEP_MIN : 3;
}

export function unitedStatesSalaryRoleKeepsLive(
  slug: string,
  globalCount: number,
  usCount: number,
  publishMin = 3,
  uniqueMin = 3,
): boolean {
  const path = `/salary-insights/united-states/${slug}`;
  if (seoPathIsPublished(path)) {
    return usCount >= SALARY_ROLE_KEEP_MIN && globalCount - usCount >= UNITED_STATES_UNIQUE_KEEP_MIN;
  }
  return usCount >= publishMin && globalCount - usCount >= uniqueMin;
}

export function unitedStatesMarketKeepsLive(
  path: string,
  usCount: number,
  globalCount: number,
  publishMin: number,
  uniqueMin: number,
): boolean {
  if (seoPathIsPublished(path)) {
    return usCount >= seoKeepMin(publishMin) && globalCount - usCount >= UNITED_STATES_UNIQUE_KEEP_MIN;
  }
  return usCount >= publishMin && globalCount - usCount >= uniqueMin;
}
