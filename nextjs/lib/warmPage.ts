import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";

type Prefetcher = {
  prefetch: (href: string, options?: { kind: PrefetchKind }) => void;
};

/** Header links warmed as soon as the bar mounts, including the ones hidden on a phone. */
export const HEADER_PREFETCH_HREFS = [
  "/alerts",
  "/salary-insights",
  "/salary-insights/united-states",
  "/jobs",
  "/categories",
  "/companies",
  "/pricing",
] as const;

/** Category hubs and profession pages. Warmed with the header so a click does not wait on a shell. */
export const BOARD_PREFETCH_HREFS = [
  "/categories/operations",
  "/categories/systems",
  "/categories/automation",
  "/categories/revops",
  "/categories/product-ops",
  "/categories/chief-of-staff",
  "/remote-jobs/revenue-operations",
  "/remote-jobs/sales-operations",
  "/remote-jobs/marketing-operations",
  "/remote-jobs/deal-desk",
  "/remote-jobs/strategy-and-operations",
  "/remote-jobs/partner-operations",
  "/remote-jobs/business-systems",
  "/remote-jobs/customer-operations",
  "/remote-jobs/gtm-operations",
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
  "/remote-gtm-jobs",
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
] as const;

const warmed = new Set<string>();

/** Load the full next page now, so a click does not stop on a shell. */
export function warmPage(router: Prefetcher, href: string) {
  if (!href.startsWith("/")) return;
  if (warmed.has(href)) return;
  warmed.add(href);
  router.prefetch(href, { kind: PrefetchKind.FULL });
}

export function warmPages(router: Prefetcher, hrefs: readonly string[]) {
  for (const href of hrefs) warmPage(router, href);
}
