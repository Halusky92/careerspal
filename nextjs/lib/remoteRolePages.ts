/**
 * Public remote role pages. Listings come from the jobs board.
 * Country, seniority, and salary-stat pages are not generated.
 * A new page is indexable only when at least three matching roles are public.
 * A published page stays indexable until the keep floor fails.
 */

import type { Job } from "../types";
import type { CategorySlug } from "./categories";
import { getCategoryHub } from "./categories";
import { EMPTY_BOARD_FILTERS, filterAndSortBoard } from "./boardListQuery";
import { formatJobSalary } from "./formatSalary";
import { gtmFamilyTitleMatches, titleMatchesPage } from "./operationsFamilyTitles";
import { withoutHiddenStatuses } from "./publicListPreview";
import { seoCountKeepsLive } from "./seoAvailability";

export const REMOTE_ROLE_INDEX_MIN = 3;

export type RemoteRolePage = {
  path: string;
  hub: CategorySlug;
  title: string;
  description: string;
  h1: string;
  intro: string;
  /**
   * Narrows a hub to one profession. RevOps and other hubs still win title
   * matching first, so a revenue-operations title stays off this page.
   */
  titlePattern?: RegExp;
  titleMatch?: (title: string) => boolean;
  /** Board link label when the hub is wider than this page. */
  boardLabel?: string;
  /**
   * Match the title across hubs. Used when the family is not one category,
   * such as GTM titles that sit in RevOps, Systems, and Operations.
   */
  titleOnly?: boolean;
  /** Board link when the category filter would drop matching titles. */
  boardHref?: string;
};

export const REMOTE_ROLE_PAGES: RemoteRolePage[] = [
  {
    path: "/remote-revops-jobs",
    hub: "revops",
    title: "Remote RevOps jobs — CareersPal",
    description:
      "Remote revenue, sales, marketing, and GTM operations roles on CareersPal. Each listing links to the role, with the salary the employer published.",
    h1: "Remote RevOps jobs",
    intro:
      "Revenue operations, sales operations, marketing operations, and go-to-market operations roles that the jobs board marks as remote. The list is the live set, and the salary on a card is the one stored on that listing.",
  },
  {
    path: "/remote-operations-jobs",
    hub: "operations",
    title: "Remote operations jobs — CareersPal",
    description:
      "Remote business operations and operational leadership roles on CareersPal. Open a card for the full listing and its apply link.",
    h1: "Remote operations jobs",
    intro:
      "Business operations, strategy and operations, and operational leadership roles listed as remote. These cards use the same remote mark as the jobs board, and each title opens the existing role page.",
  },
  {
    path: "/remote-automation-jobs",
    hub: "automation",
    title: "Remote automation jobs — CareersPal",
    description: "Remote workflow automation and internal-tools roles on CareersPal, with salary when the listing includes it.",
    h1: "Remote automation jobs",
    intro:
      "Workflow automation, automation engineering, and internal-tools roles the board lists as remote. A short list means fewer live matches, and every card is a role already published on CareersPal.",
  },
  {
    path: "/remote-product-operations-jobs",
    hub: "product-ops",
    title: "Remote product operations jobs — CareersPal",
    description: "Remote product operations roles on CareersPal. Salary is shown when that listing publishes a range.",
    h1: "Remote product operations jobs",
    intro:
      "Product operations managers, leads, and directors in remote roles. This page stays on product operations, and links each role through to its CareersPal job page.",
  },
  {
    path: "/remote-business-operations-jobs",
    hub: "operations",
    title: "Remote business operations jobs — CareersPal",
    description:
      "Remote roles whose titles name business operations, BizOps, or business ops. Other operations leadership stays on the operations page. Salary is the figure on each listing.",
    h1: "Remote business operations jobs",
    intro:
      "Only titles that say business operations, BizOps, or business ops, and that the jobs board marks as remote. A director of operations, or a strategy-and-operations role without that wording, is left off. A revenue-operations title stays on the RevOps page even if it also mentions business operations. Open a card for the published listing and its apply link.",
    titlePattern: /\b(business operations|bizops|biz ops|business ops)\b/i,
    boardLabel: "All remote operations",
  },
  {
    path: "/remote-systems-jobs",
    hub: "systems",
    title: "Remote systems analyst and architect jobs — CareersPal",
    description:
      "Remote systems analyst and systems architect roles on CareersPal. Workflow automation and business operations are separate pages. Salary appears when that listing has one.",
    h1: "Remote systems analyst and architect jobs",
    intro:
      "Systems analyst and systems architect roles filed under Systems and marked remote. The work is the internal operating stack: the tools, records, and handoffs a team runs on. A title that says business systems stays on its own page, so the two lists do not answer the same search. Workflow automation is a different page, and so is business operations.",
  },
  {
    path: "/remote-chief-of-staff-jobs",
    hub: "chief-of-staff",
    title: "Remote Chief of Staff jobs — CareersPal",
    description:
      "Remote Chief of Staff roles on CareersPal. Titles may name a leader or a team, such as a CTO or GTM. Salary is shown in the currency that listing published.",
    h1: "Remote Chief of Staff jobs",
    intro:
      "Chief of Staff postings the board lists as remote. A title may be the company-wide role, or it may name the leader or group it sits with. The pay line is the one stored on that listing, in the currency the employer used.",
  },
  {
    path: "/remote-gtm-jobs",
    hub: "revops",
    title: "Remote GTM jobs — CareersPal",
    description:
      "Remote roles whose titles name GTM or go-to-market, including GTM Engineer, GTM Systems, and GTM operations. Salary is the figure stored on that listing.",
    h1: "Remote GTM jobs",
    intro:
      "Remote titles that say GTM or go-to-market together with operations, systems, strategy, program management, or Chief of Staff. The list includes GTM Engineer, GTM Systems, GTM Strategy and Operations, GTM Operations, and GTM Program Manager. Narrower GTM hubs stay separate. Each card opens the live CareersPal role.",
    titlePattern: /\b(gtm|go-to-market|go to market)\b/i,
    titleMatch: gtmFamilyTitleMatches,
    titleOnly: true,
    boardHref: "/gtm-jobs",
    boardLabel: "All GTM jobs",
  },
];

export function remoteRolePageByPath(path: string): RemoteRolePage | null {
  return REMOTE_ROLE_PAGES.find((page) => page.path === path) || null;
}

export function remoteRolePageIsIndexable(count: number, path?: string): boolean {
  if (path) return seoCountKeepsLive(path, count, REMOTE_ROLE_INDEX_MIN);
  return count >= REMOTE_ROLE_INDEX_MIN;
}

/** Salary text already on the listing. An empty salary stays blank. */
export function remoteRoleSalaryLabel(job: { salary?: string | null; description?: string | null; location?: string | null; remotePolicy?: string | null }): string {
  if (!(job.salary || "").trim()) return "";
  return formatJobSalary(job);
}

/**
 * Published roles the jobs board would show for this family with the Remote filter.
 */
export function jobsOnRemoteRolePage(jobs: Job[], page: RemoteRolePage, now = Date.now()): Job[] {
  const hub = getCategoryHub(page.hub);
  if (!hub) return [];
  const published = withoutHiddenStatuses(jobs);
  const matched = filterAndSortBoard(
    published,
    {
      ...EMPTY_BOARD_FILTERS,
      category: page.titleOnly ? "All Roles" : page.hub,
      workMode: "Remote",
      sort: "relevant",
    },
    now,
  );
  if (!page.titlePattern && !page.titleMatch) return matched;
  return matched.filter((job) => titleMatchesPage(page, job.title));
}

export function indexableRemoteRolePages(jobs: Job[], now = Date.now()) {
  return REMOTE_ROLE_PAGES.flatMap((page) => {
    const matched = jobsOnRemoteRolePage(jobs, page, now);
    if (!remoteRolePageIsIndexable(matched.length, page.path)) return [];
    return [{ page, jobs: matched, count: matched.length }];
  });
}
