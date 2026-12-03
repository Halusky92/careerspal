/**
 * Public remote role pages. Listings come from the jobs board.
 * Country and seniority combinations are not generated.
 */

import type { Job } from "../types";
import type { CategorySlug } from "./categories";
import { getCategoryHub } from "./categories";
import { EMPTY_BOARD_FILTERS, filterAndSortBoard } from "./boardListQuery";
import { formatJobSalary } from "./formatSalary";
import { isEarlyAccessListing } from "./listingWindow";
import { withoutHiddenStatuses } from "./publicListPreview";

export const REMOTE_ROLE_INDEX_MIN = 3;

export type RemoteRolePage = {
  path: string;
  hub: CategorySlug;
  title: string;
  description: string;
  h1: string;
  intro: string;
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
];

export function remoteRolePageByPath(path: string): RemoteRolePage | null {
  return REMOTE_ROLE_PAGES.find((page) => page.path === path) || null;
}

export function remoteRolePageIsIndexable(count: number): boolean {
  return count >= REMOTE_ROLE_INDEX_MIN;
}

/** Salary text already on the listing. An empty salary stays blank. */
export function remoteRoleSalaryLabel(job: { salary?: string | null; description?: string | null; location?: string | null; remotePolicy?: string | null }): string {
  if (!(job.salary || "").trim()) return "";
  return formatJobSalary(job);
}

/**
 * Published roles a guest can open that the jobs board would show for this
 * family with the Remote filter. The first 24 hours stay off the page.
 */
export function jobsOnRemoteRolePage(jobs: Job[], page: RemoteRolePage, now = Date.now()): Job[] {
  const hub = getCategoryHub(page.hub);
  if (!hub) return [];
  const published = withoutHiddenStatuses(jobs).filter((job) => !isEarlyAccessListing(job, now));
  return filterAndSortBoard(
    published,
    { ...EMPTY_BOARD_FILTERS, category: page.hub, workMode: "Remote", sort: "relevant" },
    now,
  );
}

export function indexableRemoteRolePages(jobs: Job[], now = Date.now()) {
  return REMOTE_ROLE_PAGES.flatMap((page) => {
    const matched = jobsOnRemoteRolePage(jobs, page, now);
    if (!remoteRolePageIsIndexable(matched.length)) return [];
    return [{ page, jobs: matched, count: matched.length }];
  });
}
