/**
 * All-work-mode title hubs. Remote and hybrid public roles stay on the page.
 * A new hub ships only with at least eight live matches. A published hub stays
 * live until the keep floor fails. Salesforce Administrator stays unpublished
 * until the publish bar is met. Filter combinations are not pages.
 */

import type { Job } from "../types";
import type { CategorySlug } from "./categories";
import { CATEGORY_SLUGS } from "./categories";
import { isLiveBoardJob } from "./liveBoard";
import {
  gtmFamilyTitleMatches,
  gtmSystemsTitleMatches,
  operationsProgramManagerTitleMatches,
  titleMatchesPage,
} from "./operationsFamilyTitles";
import { PROFESSION_PAGES } from "./professionPages";
import { withoutHiddenStatuses } from "./publicListPreview";
import { REMOTE_ROLE_PAGES } from "./remoteRolePages";
import { seoCountKeepsLive } from "./seoAvailability";
import { inferWorkMode } from "./workMode";

export const TITLE_HUB_INDEX_MIN = 8;

export type TitleHubPage = {
  slug: string;
  path: string;
  label: string;
  heading: string;
  hub: CategorySlug;
  titlePattern: RegExp;
  titleMatch?: (title: string) => boolean;
  titlesLine: string;
  remotePath: string | null;
  salarySlug: string | null;
  /** Wider hub this page sits under, when the family is a slice of another hub. */
  parentPath?: string | null;
  parentLabel?: string | null;
};

export const TITLE_HUB_PAGES: TitleHubPage[] = [
  {
    slug: "sales-operations-manager",
    path: "/sales-operations-manager-jobs",
    label: "Sales Operations Manager",
    heading: "Sales Operations Manager jobs",
    hub: "revops",
    titlePattern:
      /(?<!post[-\s])(?:\b(?:(?:senior|sr\.?|lead|staff|principal|associate)\s+)?(?:sales operations|sales ops)\s+manager\b|\b(?:(?:senior|sr\.?|associate)\s+)?manager,?\s+(?:of\s+)?(?:sales operations|sales ops)\b)/i,
    titlesLine: "Titles that name a Sales Operations Manager or Sales Ops Manager.",
    remotePath: "/remote-jobs/sales-operations",
    salarySlug: "sales-operations-manager",
  },
  {
    slug: "revenue-operations",
    path: "/revenue-operations-jobs",
    label: "revenue operations",
    heading: "Revenue operations jobs",
    hub: "revops",
    titlePattern: /\b(revenue operations|revops)\b/i,
    titlesLine: "Titles that name revenue operations or RevOps.",
    remotePath: "/remote-jobs/revenue-operations",
    salarySlug: "revenue-operations-manager",
  },
  {
    slug: "strategy-and-operations",
    path: "/strategy-and-operations-jobs",
    label: "strategy and operations",
    heading: "Strategy and operations jobs",
    hub: "operations",
    titlePattern: /\bstrategy\s*(?:(?:and|&)\s*)?(?:operations|ops)\b/i,
    titlesLine: "Titles that name strategy and operations, strategy operations, or strategy ops.",
    remotePath: "/remote-jobs/strategy-and-operations",
    salarySlug: "strategy-operations-manager",
  },
  {
    slug: "business-operations",
    path: "/business-operations-jobs",
    label: "business operations",
    heading: "Business operations jobs",
    hub: "operations",
    titlePattern: /\b(business operations|bizops|biz ops|business ops)\b/i,
    titlesLine: "Titles that name business operations, BizOps, or business ops.",
    remotePath: "/remote-business-operations-jobs",
    salarySlug: "business-operations-manager",
  },
  {
    slug: "deal-desk",
    path: "/deal-desk-jobs",
    label: "deal desk",
    heading: "Deal desk jobs",
    hub: "revops",
    titlePattern: /\bdeal desk\b/i,
    titlesLine: "Titles that name deal desk.",
    remotePath: "/remote-jobs/deal-desk",
    salarySlug: "deal-desk-manager",
  },
  {
    slug: "product-operations",
    path: "/product-operations-jobs",
    label: "product operations",
    heading: "Product operations jobs",
    hub: "product-ops",
    titlePattern: /\b(product operations|product ops)\b/i,
    titlesLine: "Titles that name product operations or product ops.",
    remotePath: "/remote-product-operations-jobs",
    salarySlug: "product-operations-manager",
  },
  {
    slug: "chief-of-staff",
    path: "/chief-of-staff-jobs",
    label: "Chief of Staff",
    heading: "Chief of Staff jobs",
    hub: "chief-of-staff",
    titlePattern: /\bchief of staff\b/i,
    titlesLine: "Titles that name Chief of Staff.",
    remotePath: "/remote-chief-of-staff-jobs",
    salarySlug: "chief-of-staff",
  },
  {
    slug: "business-systems",
    path: "/business-systems-jobs",
    label: "business systems",
    heading: "Business systems jobs",
    hub: "systems",
    titlePattern: /\bbusiness systems\b/i,
    titlesLine: "Titles that name business systems.",
    remotePath: "/remote-jobs/business-systems",
    salarySlug: "business-systems-analyst",
  },
  {
    slug: "gtm-systems",
    path: "/gtm-systems-jobs",
    label: "GTM systems",
    heading: "GTM systems jobs",
    hub: "systems",
    titlePattern: /\bgtm systems\b/i,
    titleMatch: gtmSystemsTitleMatches,
    titlesLine: "Titles that name GTM systems. Software engineering titles stay off this list.",
    remotePath: null,
    salarySlug: "gtm-systems-engineer",
  },
  {
    slug: "marketing-operations",
    path: "/marketing-operations-jobs",
    label: "marketing operations",
    heading: "Marketing operations jobs",
    hub: "revops",
    titlePattern: /\b(marketing operations|marketing ops)\b/i,
    titlesLine: "Titles that name marketing operations or marketing ops.",
    remotePath: "/remote-jobs/marketing-operations",
    salarySlug: "marketing-operations-manager",
  },
  {
    slug: "sales-operations",
    path: "/sales-operations-jobs",
    label: "sales operations",
    heading: "Sales operations jobs",
    hub: "revops",
    titlePattern: /\b(sales operations|sales ops)\b/i,
    titlesLine: "Titles that name sales operations or sales ops.",
    remotePath: "/remote-jobs/sales-operations",
    salarySlug: "sales-operations-manager",
  },
  {
    slug: "gtm-engineer",
    path: "/gtm-engineer-jobs",
    label: "GTM Engineer",
    heading: "GTM Engineer jobs",
    hub: "revops",
    titlePattern: /\bgtm engineer\b/i,
    titlesLine: "Titles that name a GTM Engineer.",
    remotePath: "/remote-jobs/gtm-engineer",
    salarySlug: "gtm-engineer",
  },
  {
    slug: "automation-engineer",
    path: "/automation-engineer-jobs",
    label: "automation engineer",
    heading: "Automation engineer jobs",
    hub: "automation",
    titlePattern: /\bautomation engineer\b/i,
    titlesLine: "Titles that name an automation engineer.",
    remotePath: "/remote-jobs/automation-engineer",
    salarySlug: "automation-engineer",
  },
  {
    slug: "sales-operations-analyst",
    path: "/sales-operations-analyst-jobs",
    label: "sales operations analyst",
    heading: "Sales operations analyst jobs",
    hub: "revops",
    titlePattern: /\b(?:sales operations|sales ops)\s+analyst\b/i,
    titlesLine: "Titles that name a sales operations analyst or sales ops analyst.",
    remotePath: "/remote-jobs/sales-operations-analyst",
    salarySlug: "sales-operations-analyst",
  },
  {
    slug: "revenue-operations-analyst",
    path: "/revenue-operations-analyst-jobs",
    label: "revenue operations analyst",
    heading: "Revenue operations analyst jobs",
    hub: "revops",
    titlePattern: /\b(?:revenue operations|revops)\s+analyst\b/i,
    titlesLine: "Titles that name a revenue operations analyst or RevOps analyst.",
    remotePath: "/remote-jobs/revenue-operations-analyst",
    salarySlug: "revenue-operations-analyst",
  },
  {
    slug: "customer-operations",
    path: "/customer-operations-jobs",
    label: "customer operations",
    heading: "Customer operations jobs",
    hub: "revops",
    titlePattern: /\b(customer operations|customer success operations|cs ops)\b/i,
    titlesLine: "Titles that name customer operations, customer success operations, or CS ops.",
    remotePath: "/remote-jobs/customer-operations",
    salarySlug: null,
  },
  {
    slug: "customer-success-operations",
    path: "/customer-success-operations-jobs",
    label: "customer success operations",
    heading: "Customer success operations jobs",
    hub: "revops",
    titlePattern: /\bcustomer success operations\b/i,
    titlesLine: "Titles that name customer success operations.",
    remotePath: "/remote-jobs/customer-operations",
    salarySlug: null,
    parentPath: "/customer-operations-jobs",
    parentLabel: "Customer operations jobs",
  },
  {
    slug: "business-systems-analyst",
    path: "/business-systems-analyst-jobs",
    label: "business systems analyst",
    heading: "Business systems analyst jobs",
    hub: "systems",
    titlePattern: /\bbusiness systems analyst\b/i,
    titlesLine: "Titles that name a business systems analyst.",
    remotePath: "/remote-jobs/business-systems-analyst",
    salarySlug: "business-systems-analyst",
    parentPath: "/business-systems-jobs",
    parentLabel: "Business systems jobs",
  },
  {
    slug: "deal-desk-analyst",
    path: "/deal-desk-analyst-jobs",
    label: "deal desk analyst",
    heading: "Deal desk analyst jobs",
    hub: "revops",
    titlePattern: /\bdeal desk analyst\b/i,
    titlesLine: "Titles that name a deal desk analyst.",
    remotePath: "/remote-jobs/deal-desk",
    salarySlug: "deal-desk-analyst",
    parentPath: "/deal-desk-jobs",
    parentLabel: "Deal desk jobs",
  },
  {
    slug: "salesforce-developer",
    path: "/salesforce-developer-jobs",
    label: "Salesforce developer",
    heading: "Salesforce developer jobs",
    hub: "systems",
    titlePattern: /\bsalesforce\s+developers?\b/i,
    titlesLine: "Titles that name a Salesforce developer.",
    remotePath: "/remote-jobs/salesforce-developer",
    salarySlug: "salesforce-developer",
  },
  {
    slug: "gtm-strategy-and-operations",
    path: "/gtm-strategy-and-operations-jobs",
    label: "GTM strategy and operations",
    heading: "GTM strategy and operations jobs",
    hub: "operations",
    titlePattern: /\bgtm strategy\s*(?:(?:and|&)\s*)?(?:operations|ops)\b/i,
    titlesLine: "Titles that name GTM strategy and operations, or GTM strategy ops.",
    remotePath: null,
    salarySlug: "gtm-strategy-operations",
    parentPath: "/strategy-and-operations-jobs",
    parentLabel: "Strategy and operations jobs",
  },
  {
    slug: "gtm",
    path: "/gtm-jobs",
    label: "GTM",
    heading: "GTM jobs",
    hub: "revops",
    titlePattern: /\b(gtm|go-to-market|go to market)\b/i,
    titleMatch: gtmFamilyTitleMatches,
    titlesLine:
      "Titles that name GTM or go-to-market together with operations, systems, strategy, program management, or Chief of Staff.",
    remotePath: "/remote-gtm-jobs",
    salarySlug: null,
  },
  {
    slug: "program-manager",
    path: "/program-manager-jobs",
    label: "Program Manager",
    heading: "Program Manager jobs",
    hub: "operations",
    titlePattern: /\bprogram manager\b/i,
    titleMatch: operationsProgramManagerTitleMatches,
    titlesLine: "Program Manager titles that name operations, strategy, RevOps, GTM, or Product Operations.",
    remotePath: "/remote-jobs/program-manager",
    salarySlug: "program-manager",
  },
];

const RESERVED_PATHS = new Set<string>([
  ...CATEGORY_SLUGS.map((slug) => `/categories/${slug}`),
  ...REMOTE_ROLE_PAGES.map((page) => page.path),
  ...PROFESSION_PAGES.map((page) => page.path),
]);

export function titleHubBySlug(slug: string): TitleHubPage | null {
  const want = (slug || "").trim().toLowerCase();
  return TITLE_HUB_PAGES.find((page) => page.slug === want) || null;
}

export function titleHubByPath(path: string): TitleHubPage | null {
  return TITLE_HUB_PAGES.find((page) => page.path === path) || null;
}

export function titleHubForRemotePath(path: string): TitleHubPage | null {
  return TITLE_HUB_PAGES.find((page) => page.remotePath === path) || null;
}

const SALARY_HUB_ALIASES: Record<string, string> = {
  "revops-manager": "revenue-operations",
  "strategy-operations": "strategy-and-operations",
  "manager-strategy-operations": "strategy-and-operations",
  "strategy-operations-lead": "strategy-and-operations",
  "business-operations": "business-operations",
  "business-operations-associate": "business-operations",
  "business-operations-lead": "business-operations",
  "deal-desk-analyst": "deal-desk",
  "deal-desk-lead": "deal-desk",
  "chief-of-staff-to-the-ceo": "chief-of-staff",
  "business-systems-engineer": "business-systems",
  "marketing-operations-associate": "marketing-operations",
};

export function titleHubForSalarySlug(slug: string): TitleHubPage | null {
  const want = (slug || "").trim().toLowerCase();
  const direct = TITLE_HUB_PAGES.find((page) => page.salarySlug === want);
  if (direct) return direct;
  const alias = SALARY_HUB_ALIASES[want];
  return alias ? titleHubBySlug(alias) : null;
}

export function titleHubPathsCollide(): string[] {
  return TITLE_HUB_PAGES.filter((page) => RESERVED_PATHS.has(page.path)).map((page) => page.path);
}

function isRemoteOrHybrid(job: Job) {
  const mode = inferWorkMode(job);
  return mode === "Remote" || mode === "Hybrid";
}

/** Live public roles whose titles match this family, remote or hybrid. */
export function jobsOnTitleHubPage(jobs: Job[], page: TitleHubPage, now = Date.now()): Job[] {
  const published = withoutHiddenStatuses(jobs).filter((job) => isLiveBoardJob(job, now) && isRemoteOrHybrid(job));
  return published
    .filter((job) => titleMatchesPage(page, job.title))
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0) || a.id.localeCompare(b.id));
}

export function titleHubPageIsIndexable(count: number, path?: string): boolean {
  if (path) return seoCountKeepsLive(path, count, TITLE_HUB_INDEX_MIN);
  return count >= TITLE_HUB_INDEX_MIN;
}

export function indexableTitleHubPages(jobs: Job[], now = Date.now()) {
  return TITLE_HUB_PAGES.flatMap((page) => {
    const matched = jobsOnTitleHubPage(jobs, page, now);
    if (!titleHubPageIsIndexable(matched.length, page.path)) return [];
    return [{ page, jobs: matched, count: matched.length }];
  });
}
