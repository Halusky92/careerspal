/**
 * United States market pages. Each list is live United States roles on CareersPal.
 * A page ships only when it meets the family minimum and at least three matching
 * roles sit outside the United States. Held URLs stay unpublished.
 */

import type { Job } from "../types";
import type { CategorySlug } from "./categories";
import { getCategoryHub, jobMatchesHub } from "./categories";
import { isLiveBoardJob } from "./liveBoard";
import { titleMatchesPage } from "./operationsFamilyTitles";
import { PROFESSION_PAGES } from "./professionPages";
import { withoutHiddenStatuses } from "./publicListPreview";
import { jobsOnRemoteRolePage, REMOTE_ROLE_PAGES } from "./remoteRolePages";
import { unitedStatesMarketKeepsLive } from "./seoAvailability";
import { TITLE_HUB_PAGES } from "./titleHubPages";
import { jobIsUnitedStatesMarket } from "./unitedStatesMarket";
import { inferWorkMode } from "./workMode";

export const UNITED_STATES_UNIQUE_MIN = 3;

export type UnitedStatesMarketPage = {
  path: string;
  heading: string;
  label: string;
  hub: CategorySlug | null;
  globalPath: string;
  globalLabel: string;
  workMode: "remote-hybrid" | "remote";
  min: number;
  titlePattern?: RegExp;
  titleMatch?: (title: string) => boolean;
};

function titleHub(slug: string) {
  const page = TITLE_HUB_PAGES.find((item) => item.slug === slug);
  if (!page) throw new Error(`Missing title hub ${slug}`);
  return page;
}

function profession(slug: string) {
  const page = PROFESSION_PAGES.find((item) => item.slug === slug);
  if (!page) throw new Error(`Missing profession ${slug}`);
  return page;
}

function remoteRole(path: string) {
  const page = REMOTE_ROLE_PAGES.find((item) => item.path === path);
  if (!page) throw new Error(`Missing remote role ${path}`);
  return page;
}

const salesOpsManager = titleHub("sales-operations-manager");
const revenueOps = titleHub("revenue-operations");
const strategyOps = titleHub("strategy-and-operations");
const businessOps = titleHub("business-operations");
const dealDesk = titleHub("deal-desk");
const productOps = titleHub("product-operations");
const marketingOps = titleHub("marketing-operations");
const salesOps = titleHub("sales-operations");
const gtmEngineer = titleHub("gtm-engineer");
const automationEngineer = titleHub("automation-engineer");
const revOpsAnalyst = titleHub("revenue-operations-analyst");
const customerOps = titleHub("customer-operations");
const gtmFamily = titleHub("gtm");
const programManager = titleHub("program-manager");
const remoteBusinessOps = remoteRole("/remote-business-operations-jobs");
const remoteGtm = remoteRole("/remote-gtm-jobs");

export const UNITED_STATES_MARKET_PAGES: UnitedStatesMarketPage[] = [
  {
    path: "/united-states-jobs",
    heading: "United States jobs",
    label: "United States",
    hub: null,
    globalPath: "/jobs",
    globalLabel: "All jobs",
    workMode: "remote-hybrid",
    min: 8,
  },
  {
    path: "/remote-united-states-jobs",
    heading: "Remote United States jobs",
    label: "remote United States",
    hub: null,
    globalPath: "/jobs?workMode=Remote",
    globalLabel: "Remote jobs",
    workMode: "remote",
    min: 5,
  },
  {
    path: "/united-states-operations-jobs",
    heading: "United States operations jobs",
    label: "United States operations",
    hub: "operations",
    globalPath: "/categories/operations",
    globalLabel: "All operations roles",
    workMode: "remote-hybrid",
    min: 8,
  },
  {
    path: "/united-states-revops-jobs",
    heading: "United States RevOps jobs",
    label: "United States RevOps",
    hub: "revops",
    globalPath: "/categories/revops",
    globalLabel: "All RevOps roles",
    workMode: "remote-hybrid",
    min: 8,
  },
  {
    path: "/united-states-automation-jobs",
    heading: "United States automation jobs",
    label: "United States automation",
    hub: "automation",
    globalPath: "/categories/automation",
    globalLabel: "All automation roles",
    workMode: "remote-hybrid",
    min: 8,
  },
  {
    path: "/united-states-chief-of-staff-jobs",
    heading: "United States Chief of Staff jobs",
    label: "United States Chief of Staff",
    hub: "chief-of-staff",
    globalPath: "/categories/chief-of-staff",
    globalLabel: "All Chief of Staff roles",
    workMode: "remote-hybrid",
    min: 8,
  },
  {
    path: "/united-states-sales-operations-manager-jobs",
    heading: "United States Sales Operations Manager jobs",
    label: "United States Sales Operations Manager",
    hub: "revops",
    globalPath: salesOpsManager.path,
    globalLabel: salesOpsManager.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: salesOpsManager.titlePattern,
  },
  {
    path: "/united-states-revenue-operations-jobs",
    heading: "United States revenue operations jobs",
    label: "United States revenue operations",
    hub: "revops",
    globalPath: revenueOps.path,
    globalLabel: revenueOps.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: revenueOps.titlePattern,
  },
  {
    path: "/united-states-strategy-and-operations-jobs",
    heading: "United States strategy and operations jobs",
    label: "United States strategy and operations",
    hub: "operations",
    globalPath: strategyOps.path,
    globalLabel: strategyOps.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: strategyOps.titlePattern,
  },
  {
    path: "/united-states-business-operations-jobs",
    heading: "United States business operations jobs",
    label: "United States business operations",
    hub: "operations",
    globalPath: businessOps.path,
    globalLabel: businessOps.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: businessOps.titlePattern,
  },
  {
    path: "/united-states-deal-desk-jobs",
    heading: "United States deal desk jobs",
    label: "United States deal desk",
    hub: "revops",
    globalPath: dealDesk.path,
    globalLabel: dealDesk.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: dealDesk.titlePattern,
  },
  {
    path: "/united-states-product-operations-jobs",
    heading: "United States product operations jobs",
    label: "United States product operations",
    hub: "product-ops",
    globalPath: productOps.path,
    globalLabel: productOps.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: productOps.titlePattern,
  },
  {
    path: "/united-states-marketing-operations-jobs",
    heading: "United States marketing operations jobs",
    label: "United States marketing operations",
    hub: "revops",
    globalPath: marketingOps.path,
    globalLabel: marketingOps.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: marketingOps.titlePattern,
  },
  {
    path: "/united-states-sales-operations-jobs",
    heading: "United States sales operations jobs",
    label: "United States sales operations",
    hub: "revops",
    globalPath: salesOps.path,
    globalLabel: salesOps.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: salesOps.titlePattern,
  },
  {
    path: "/united-states-gtm-engineer-jobs",
    heading: "United States GTM Engineer jobs",
    label: "United States GTM Engineer",
    hub: "revops",
    globalPath: gtmEngineer.path,
    globalLabel: gtmEngineer.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: gtmEngineer.titlePattern,
  },
  {
    path: "/united-states-automation-engineer-jobs",
    heading: "United States automation engineer jobs",
    label: "United States automation engineer",
    hub: "automation",
    globalPath: automationEngineer.path,
    globalLabel: automationEngineer.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: automationEngineer.titlePattern,
  },
  {
    path: "/united-states-revenue-operations-analyst-jobs",
    heading: "United States revenue operations analyst jobs",
    label: "United States revenue operations analyst",
    hub: "revops",
    globalPath: revOpsAnalyst.path,
    globalLabel: revOpsAnalyst.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: revOpsAnalyst.titlePattern,
  },
  {
    path: "/united-states-customer-operations-jobs",
    heading: "United States customer operations jobs",
    label: "United States customer operations",
    hub: "revops",
    globalPath: customerOps.path,
    globalLabel: customerOps.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: customerOps.titlePattern,
  },
  {
    path: "/remote-united-states-operations-jobs",
    heading: "Remote United States operations jobs",
    label: "remote United States operations",
    hub: "operations",
    globalPath: "/remote-operations-jobs",
    globalLabel: "Remote operations jobs",
    workMode: "remote",
    min: 3,
  },
  {
    path: "/remote-united-states-revops-jobs",
    heading: "Remote United States RevOps jobs",
    label: "remote United States RevOps",
    hub: "revops",
    globalPath: "/remote-revops-jobs",
    globalLabel: "Remote RevOps jobs",
    workMode: "remote",
    min: 3,
  },
  {
    path: "/remote-united-states-automation-jobs",
    heading: "Remote United States automation jobs",
    label: "remote United States automation",
    hub: "automation",
    globalPath: "/remote-automation-jobs",
    globalLabel: "Remote automation jobs",
    workMode: "remote",
    min: 3,
  },
  {
    path: "/remote-united-states-product-operations-jobs",
    heading: "Remote United States product operations jobs",
    label: "remote United States product operations",
    hub: "product-ops",
    globalPath: "/remote-product-operations-jobs",
    globalLabel: "Remote product operations jobs",
    workMode: "remote",
    min: 3,
  },
  {
    path: "/remote-united-states-chief-of-staff-jobs",
    heading: "Remote United States Chief of Staff jobs",
    label: "remote United States Chief of Staff",
    hub: "chief-of-staff",
    globalPath: "/remote-chief-of-staff-jobs",
    globalLabel: "Remote Chief of Staff jobs",
    workMode: "remote",
    min: 3,
  },
  {
    path: "/remote-united-states-business-operations-jobs",
    heading: "Remote United States business operations jobs",
    label: "remote United States business operations",
    hub: "operations",
    globalPath: remoteBusinessOps.path,
    globalLabel: remoteBusinessOps.h1,
    workMode: "remote",
    min: 5,
    titlePattern: remoteBusinessOps.titlePattern,
  },
  {
    path: "/remote-united-states-revenue-operations-jobs",
    heading: "Remote United States revenue operations jobs",
    label: "remote United States revenue operations",
    hub: "revops",
    globalPath: profession("revenue-operations").path,
    globalLabel: "Remote revenue operations jobs",
    workMode: "remote",
    min: 5,
    titlePattern: profession("revenue-operations").titlePattern,
  },
  {
    path: "/remote-united-states-strategy-and-operations-jobs",
    heading: "Remote United States strategy and operations jobs",
    label: "remote United States strategy and operations",
    hub: "operations",
    globalPath: profession("strategy-and-operations").path,
    globalLabel: "Remote strategy and operations jobs",
    workMode: "remote",
    min: 5,
    titlePattern: profession("strategy-and-operations").titlePattern,
  },
  {
    path: "/remote-united-states-sales-operations-jobs",
    heading: "Remote United States sales operations jobs",
    label: "remote United States sales operations",
    hub: "revops",
    globalPath: profession("sales-operations").path,
    globalLabel: "Remote sales operations jobs",
    workMode: "remote",
    min: 5,
    titlePattern: profession("sales-operations").titlePattern,
  },
  {
    path: "/remote-united-states-marketing-operations-jobs",
    heading: "Remote United States marketing operations jobs",
    label: "remote United States marketing operations",
    hub: "revops",
    globalPath: profession("marketing-operations").path,
    globalLabel: "Remote marketing operations jobs",
    workMode: "remote",
    min: 5,
    titlePattern: profession("marketing-operations").titlePattern,
  },
  {
    path: "/remote-united-states-revenue-operations-analyst-jobs",
    heading: "Remote United States revenue operations analyst jobs",
    label: "remote United States revenue operations analyst",
    hub: "revops",
    globalPath: profession("revenue-operations-analyst").path,
    globalLabel: "Remote revenue operations analyst jobs",
    workMode: "remote",
    min: 5,
    titlePattern: profession("revenue-operations-analyst").titlePattern,
  },
  {
    path: "/united-states-gtm-jobs",
    heading: "United States GTM jobs",
    label: "United States GTM",
    hub: "revops",
    globalPath: gtmFamily.path,
    globalLabel: gtmFamily.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: gtmFamily.titlePattern,
    titleMatch: gtmFamily.titleMatch,
  },
  {
    path: "/united-states-program-manager-jobs",
    heading: "United States Program Manager jobs",
    label: "United States Program Manager",
    hub: "operations",
    globalPath: programManager.path,
    globalLabel: programManager.heading,
    workMode: "remote-hybrid",
    min: 8,
    titlePattern: programManager.titlePattern,
    titleMatch: programManager.titleMatch,
  },
  {
    path: "/remote-united-states-gtm-jobs",
    heading: "Remote United States GTM jobs",
    label: "remote United States GTM",
    hub: "revops",
    globalPath: remoteGtm.path,
    globalLabel: remoteGtm.h1,
    workMode: "remote",
    min: 5,
    titlePattern: remoteGtm.titlePattern ?? gtmFamily.titlePattern,
    titleMatch: remoteGtm.titleMatch ?? gtmFamily.titleMatch,
  },
  {
    path: "/remote-united-states-program-manager-jobs",
    heading: "Remote United States Program Manager jobs",
    label: "remote United States Program Manager",
    hub: "operations",
    globalPath: profession("program-manager").path,
    globalLabel: "Remote Program Manager jobs",
    workMode: "remote",
    min: 5,
    titlePattern: profession("program-manager").titlePattern,
    titleMatch: profession("program-manager").titleMatch,
  },
];

export const HELD_UNITED_STATES_PATHS = [
  "/united-states-sales-operations-analyst-jobs",
  "/united-states-salesforce-developer-jobs",
  "/remote-united-states-salesforce-developer-jobs",
  "/remote-united-states-sales-operations-manager-jobs",
] as const;

export function unitedStatesMarketPageByPath(path: string): UnitedStatesMarketPage | null {
  return UNITED_STATES_MARKET_PAGES.find((page) => page.path === path) || null;
}

export function jobIsListedUnitedStatesMarket(job: Job): boolean {
  if (typeof job.unitedStatesMarket === "boolean") return job.unitedStatesMarket;
  return jobIsUnitedStatesMarket(job);
}

function workModeMatches(job: Job, workMode: UnitedStatesMarketPage["workMode"]) {
  const mode = inferWorkMode(job);
  if (workMode === "remote") return mode === "Remote";
  return mode === "Remote" || mode === "Hybrid";
}

function familyMatches(job: Job, page: UnitedStatesMarketPage) {
  if (page.titleMatch || page.titlePattern) return titleMatchesPage(page, job.title);
  if (!page.hub) return true;
  const hub = getCategoryHub(page.hub);
  return hub ? jobMatchesHub(job, hub) : false;
}

/** Live family matches, before the United States filter. */
export function jobsOnUnitedStatesFamily(jobs: Job[], page: UnitedStatesMarketPage, now = Date.now()): Job[] {
  if (page.workMode === "remote" && page.hub && !page.titlePattern) {
    const remote = REMOTE_ROLE_PAGES.find((item) => item.path === page.globalPath);
    if (remote) return jobsOnRemoteRolePage(jobs, remote, now);
  }
  return withoutHiddenStatuses(jobs)
    .filter((job) => isLiveBoardJob(job, now) && workModeMatches(job, page.workMode) && familyMatches(job, page))
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0) || a.id.localeCompare(b.id));
}

export function jobsOnUnitedStatesMarketPage(jobs: Job[], page: UnitedStatesMarketPage, now = Date.now()): Job[] {
  return jobsOnUnitedStatesFamily(jobs, page, now).filter((job) => jobIsListedUnitedStatesMarket(job));
}

export function unitedStatesMarketPageIsIndexable(
  usCount: number,
  globalCount: number,
  min: number,
  path?: string,
): boolean {
  if (path) return unitedStatesMarketKeepsLive(path, usCount, globalCount, min, UNITED_STATES_UNIQUE_MIN);
  return usCount >= min && globalCount - usCount >= UNITED_STATES_UNIQUE_MIN;
}

export function indexableUnitedStatesMarketPages(jobs: Job[], now = Date.now()) {
  return UNITED_STATES_MARKET_PAGES.flatMap((page) => {
    const family = jobsOnUnitedStatesFamily(jobs, page, now);
    const matched = family.filter((job) => jobIsListedUnitedStatesMarket(job));
    if (!unitedStatesMarketPageIsIndexable(matched.length, family.length, page.min, page.path)) return [];
    return [{ page, jobs: matched, count: matched.length }];
  });
}

export function unitedStatesMarketPageForGlobalPath(path: string): UnitedStatesMarketPage | null {
  return UNITED_STATES_MARKET_PAGES.find((page) => page.globalPath === path) || null;
}
