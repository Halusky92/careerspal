/**
 * Profession pages under /remote-jobs. The list is the live public board.
 * A new page exists only when at least five matching remote roles are public.
 * A published page stays live until the keep floor fails.
 * Chief of Staff, product operations, and business operations already have
 * category or remote URLs, so they are not given a second path.
 * Seniority, country, and tool pages are not generated.
 */

import type { Job } from "../types";
import type { CategorySlug } from "./categories";
import { CATEGORY_SLUGS } from "./categories";
import { isFreshSourcePosting } from "./jobPostingLd";
import { isLiveBoardJob } from "./liveBoard";
import {
  gtmProgramManagerTitleMatches,
  operationsProgramManagerTitleMatches,
  titleMatchesPage,
} from "./operationsFamilyTitles";
import { withoutHiddenStatuses } from "./publicListPreview";
import { REMOTE_ROLE_PAGES } from "./remoteRolePages";
import { SALARY_ROLE_MIN, usdYearlyRange } from "./salaryBoardSummary";
import { seoCountKeepsLive } from "./seoAvailability";
import { inferWorkMode } from "./workMode";

export const PROFESSION_INDEX_MIN = 5;
export const PROFESSION_PAGE_CAP = 20;

export type ProfessionPage = {
  slug: string;
  path: string;
  /** Phrase used in the heading, such as "revenue operations". */
  label: string;
  hub: CategorySlug;
  titlePattern: RegExp;
  titleMatch?: (title: string) => boolean;
};

export const PROFESSION_PAGES: ProfessionPage[] = [
  {
    slug: "revenue-operations",
    path: "/remote-jobs/revenue-operations",
    label: "revenue operations",
    hub: "revops",
    titlePattern: /\b(revenue operations|revops)\b/i,
  },
  {
    slug: "sales-operations",
    path: "/remote-jobs/sales-operations",
    label: "sales operations",
    hub: "revops",
    titlePattern: /\b(sales operations|sales ops)\b/i,
  },
  {
    slug: "marketing-operations",
    path: "/remote-jobs/marketing-operations",
    label: "marketing operations",
    hub: "revops",
    titlePattern: /\b(marketing operations|marketing ops)\b/i,
  },
  {
    slug: "deal-desk",
    path: "/remote-jobs/deal-desk",
    label: "deal desk",
    hub: "revops",
    titlePattern: /\bdeal desk\b/i,
  },
  {
    slug: "strategy-and-operations",
    path: "/remote-jobs/strategy-and-operations",
    label: "strategy and operations",
    hub: "operations",
    titlePattern: /\bstrategy\s*(?:and|&)\s*(?:operations|ops)\b/i,
  },
  {
    slug: "partner-operations",
    path: "/remote-jobs/partner-operations",
    label: "partner operations",
    hub: "operations",
    titlePattern: /\bpartner operations\b/i,
  },
  {
    slug: "business-systems",
    path: "/remote-jobs/business-systems",
    label: "business systems",
    hub: "systems",
    titlePattern: /\bbusiness systems\b/i,
  },
  {
    slug: "customer-operations",
    path: "/remote-jobs/customer-operations",
    label: "customer operations",
    hub: "revops",
    titlePattern: /\b(customer operations|customer success operations|cs ops)\b/i,
  },
  {
    slug: "gtm-operations",
    path: "/remote-jobs/gtm-operations",
    label: "GTM operations",
    hub: "revops",
    titlePattern: /\b(gtm operations|gtm ops|go-to-market operations)\b/i,
  },
  {
    slug: "gtm-engineer",
    path: "/remote-jobs/gtm-engineer",
    label: "GTM Engineer",
    hub: "revops",
    titlePattern: /\bgtm engineer\b/i,
  },
  {
    slug: "automation-engineer",
    path: "/remote-jobs/automation-engineer",
    label: "automation engineer",
    hub: "automation",
    titlePattern: /\bautomation engineer\b/i,
  },
  {
    slug: "sales-operations-analyst",
    path: "/remote-jobs/sales-operations-analyst",
    label: "sales operations analyst",
    hub: "revops",
    titlePattern: /\b(?:sales operations|sales ops)\s+analyst\b/i,
  },
  {
    slug: "revenue-operations-analyst",
    path: "/remote-jobs/revenue-operations-analyst",
    label: "revenue operations analyst",
    hub: "revops",
    titlePattern: /\b(?:revenue operations|revops)\s+analyst\b/i,
  },
  {
    slug: "salesforce-developer",
    path: "/remote-jobs/salesforce-developer",
    label: "Salesforce developer",
    hub: "systems",
    titlePattern: /\bsalesforce\s+developers?\b/i,
  },
  {
    slug: "gtm-automation-engineer",
    path: "/remote-jobs/gtm-automation-engineer",
    label: "GTM automation engineer",
    hub: "automation",
    titlePattern: /\bgtm automation engineer\b/i,
  },
  {
    slug: "program-manager",
    path: "/remote-jobs/program-manager",
    label: "Program Manager",
    hub: "operations",
    titlePattern: /\bprogram manager\b/i,
    titleMatch: operationsProgramManagerTitleMatches,
  },
  {
    slug: "business-systems-analyst",
    path: "/remote-jobs/business-systems-analyst",
    label: "business systems analyst",
    hub: "systems",
    titlePattern: /\bbusiness systems analyst\b/i,
  },
  {
    slug: "gtm-program-manager",
    path: "/remote-jobs/gtm-program-manager",
    label: "GTM Program Manager",
    hub: "revops",
    titlePattern:
      /\bprogram manager\b.{0,80}\b(?:gtm|go-to-market)\b|\b(?:gtm|go-to-market)\b.{0,80}\bprogram manager\b/i,
    titleMatch: gtmProgramManagerTitleMatches,
  },
  {
    slug: "product-marketing-operations",
    path: "/remote-jobs/product-marketing-operations",
    label: "product marketing operations",
    hub: "revops",
    titlePattern: /\bproduct marketing operations\b/i,
  },
];

const RESERVED_PATHS = new Set<string>([
  ...CATEGORY_SLUGS.map((slug) => `/categories/${slug}`),
  ...REMOTE_ROLE_PAGES.map((page) => page.path),
]);

export function professionHeading(page: ProfessionPage) {
  return `Remote ${page.label} jobs`;
}

export function professionLinkLabel(page: ProfessionPage) {
  return page.label.charAt(0).toUpperCase() + page.label.slice(1);
}

export function professionBySlug(slug: string): ProfessionPage | null {
  const want = (slug || "").trim().toLowerCase();
  return PROFESSION_PAGES.find((page) => page.slug === want) || null;
}

export function professionPathsCollide(): string[] {
  return PROFESSION_PAGES.filter((page) => RESERVED_PATHS.has(page.path)).map((page) => page.path);
}

/**
 * Remote roles on the public board.
 * Hybrid and onsite roles stay off, because the URL is a remote jobs page.
 */
export function jobsOnProfessionPage(jobs: Job[], page: ProfessionPage, now = Date.now()): Job[] {
  const published = withoutHiddenStatuses(jobs).filter(
    (job) => isLiveBoardJob(job, now) && inferWorkMode(job) === "Remote",
  );
  return published
    .filter((job) => titleMatchesPage(page, job.title))
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0) || a.id.localeCompare(b.id));
}

export function selectProfessionPages<T extends { count: number; slug: string }>(rows: T[]): T[] {
  return [...rows]
    .filter((row) => seoCountKeepsLive(`/remote-jobs/${row.slug}`, row.count, PROFESSION_INDEX_MIN))
    .sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug))
    .slice(0, PROFESSION_PAGE_CAP);
}

export function indexableProfessionPages(jobs: Job[], now = Date.now()) {
  const rows = PROFESSION_PAGES.map((page) => {
    const matched = jobsOnProfessionPage(jobs, page, now);
    return { page, jobs: matched, count: matched.length, slug: page.slug };
  });
  return selectProfessionPages(rows).map(({ page, jobs, count }) => ({ page, jobs, count }));
}

/** Roles still inside the source-date window Google is offered. Older public roles stay on the page. */
export function professionJobsForGoogle<T extends { timestamp?: number | null }>(jobs: T[], now = Date.now()): T[] {
  return jobs.filter((job) => isFreshSourcePosting(job, now));
}

export type ProfessionSalaryStat = {
  count: number;
  median: number;
  low: number;
  high: number;
};

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  return sorted[mid];
}

/** Same USD bar as the salary pages. Below that, the page shows no salary stat. */
export function professionSalaryStat(
  jobs: Array<{ salary?: string | null; description?: string | null; location?: string | null; remotePolicy?: string | null }>,
): ProfessionSalaryStat | null {
  const ranges = jobs.map((job) => usdYearlyRange(job)).filter((range): range is NonNullable<typeof range> => range != null);
  if (ranges.length < SALARY_ROLE_MIN) return null;
  const mids = ranges.map((range) => range.mid);
  const stat = {
    count: ranges.length,
    median: median(mids),
    low: Math.round(Math.min(...ranges.map((range) => range.low))),
    high: Math.round(Math.max(...ranges.map((range) => range.high))),
  };
  if (!Number.isFinite(stat.median) || stat.median <= 0) return null;
  return stat;
}
