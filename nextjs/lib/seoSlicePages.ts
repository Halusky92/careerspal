/**
 * Indexable Operations slices by location, seniority, and stored listing-pay range.
 * A new page ships only with enough live roles. Filter URLs stay noindex.
 * Salary bands use the USD listing midpoint already stored on the board.
 */

import type { Job } from "../types";
import { isLiveBoardJob } from "./liveBoard";
import { jobMatchesLocationQuery } from "./locationFilter";
import { withoutHiddenStatuses } from "./publicListPreview";
import { usdYearlyRange } from "./salaryBoardSummary";
import { seoCountKeepsLive } from "./seoAvailability";
import { inferWorkMode } from "./workMode";

export const SEO_SLICE_INDEX_MIN = 8;
export const SEO_SLICE_REMOTE_MIN = 5;

export type SeoSliceKind = "location" | "seniority" | "salary";

export type SeoSlicePage = {
  slug: string;
  path: string;
  heading: string;
  label: string;
  kind: SeoSliceKind;
  workMode: "remote-hybrid" | "remote";
  min: number;
  titlesLine: string;
  parentPath: string;
  parentLabel: string;
  placeQuery?: string;
  titlePattern?: RegExp;
  salaryMin?: number;
  salaryMax?: number | null;
};

function slice(page: Omit<SeoSlicePage, "path">): SeoSlicePage {
  return { ...page, path: `/${page.slug}` };
}

const SENIOR = /\b(?:senior|sr\.?)\b/i;
const MANAGER = /\bmanagers?\b/i;
const DIRECTOR = /\bdirectors?\b/i;
const LEAD = /\blead\b/i;
const HEAD = /\bhead of\b/i;

export const SEO_SLICE_PAGES: SeoSlicePage[] = [
  slice({
    slug: "canada-jobs",
    heading: "Canada jobs",
    label: "Canada",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live Canada roles on CareersPal.",
    parentPath: "/jobs",
    parentLabel: "All jobs",
    placeQuery: "Canada",
  }),
  slice({
    slug: "remote-canada-jobs",
    heading: "Remote Canada jobs",
    label: "remote Canada",
    kind: "location",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "This list is live remote Canada roles on CareersPal.",
    parentPath: "/canada-jobs",
    parentLabel: "Canada jobs",
    placeQuery: "Canada",
  }),
  slice({
    slug: "united-kingdom-jobs",
    heading: "United Kingdom jobs",
    label: "United Kingdom",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live United Kingdom roles on CareersPal.",
    parentPath: "/jobs",
    parentLabel: "All jobs",
    placeQuery: "United Kingdom",
  }),
  slice({
    slug: "remote-united-kingdom-jobs",
    heading: "Remote United Kingdom jobs",
    label: "remote United Kingdom",
    kind: "location",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "This list is live remote United Kingdom roles on CareersPal.",
    parentPath: "/united-kingdom-jobs",
    parentLabel: "United Kingdom jobs",
    placeQuery: "United Kingdom",
  }),
  slice({
    slug: "new-york-jobs",
    heading: "New York jobs",
    label: "New York",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live New York roles on CareersPal.",
    parentPath: "/united-states-jobs",
    parentLabel: "United States jobs",
    placeQuery: "New York",
  }),
  slice({
    slug: "remote-new-york-jobs",
    heading: "Remote New York jobs",
    label: "remote New York",
    kind: "location",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "This list is live remote New York roles on CareersPal.",
    parentPath: "/new-york-jobs",
    parentLabel: "New York jobs",
    placeQuery: "New York",
  }),
  slice({
    slug: "san-francisco-jobs",
    heading: "San Francisco jobs",
    label: "San Francisco",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live San Francisco roles on CareersPal.",
    parentPath: "/united-states-jobs",
    parentLabel: "United States jobs",
    placeQuery: "San Francisco",
  }),
  slice({
    slug: "remote-san-francisco-jobs",
    heading: "Remote San Francisco jobs",
    label: "remote San Francisco",
    kind: "location",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "This list is live remote San Francisco roles on CareersPal.",
    parentPath: "/san-francisco-jobs",
    parentLabel: "San Francisco jobs",
    placeQuery: "San Francisco",
  }),
  slice({
    slug: "chicago-jobs",
    heading: "Chicago jobs",
    label: "Chicago",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live Chicago roles on CareersPal.",
    parentPath: "/united-states-jobs",
    parentLabel: "United States jobs",
    placeQuery: "Chicago",
  }),
  slice({
    slug: "remote-chicago-jobs",
    heading: "Remote Chicago jobs",
    label: "remote Chicago",
    kind: "location",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "This list is live remote Chicago roles on CareersPal.",
    parentPath: "/chicago-jobs",
    parentLabel: "Chicago jobs",
    placeQuery: "Chicago",
  }),
  slice({
    slug: "toronto-jobs",
    heading: "Toronto jobs",
    label: "Toronto",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live Toronto roles on CareersPal.",
    parentPath: "/canada-jobs",
    parentLabel: "Canada jobs",
    placeQuery: "Toronto",
  }),
  slice({
    slug: "london-jobs",
    heading: "London jobs",
    label: "London",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live London roles on CareersPal.",
    parentPath: "/united-kingdom-jobs",
    parentLabel: "United Kingdom jobs",
    placeQuery: "London",
  }),
  slice({
    slug: "austin-jobs",
    heading: "Austin jobs",
    label: "Austin",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live Austin roles on CareersPal.",
    parentPath: "/united-states-jobs",
    parentLabel: "United States jobs",
    placeQuery: "Austin",
  }),
  slice({
    slug: "remote-austin-jobs",
    heading: "Remote Austin jobs",
    label: "remote Austin",
    kind: "location",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "This list is live remote Austin roles on CareersPal.",
    parentPath: "/austin-jobs",
    parentLabel: "Austin jobs",
    placeQuery: "Austin",
  }),
  slice({
    slug: "boston-jobs",
    heading: "Boston jobs",
    label: "Boston",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live Boston roles on CareersPal.",
    parentPath: "/united-states-jobs",
    parentLabel: "United States jobs",
    placeQuery: "Boston",
  }),
  slice({
    slug: "seattle-jobs",
    heading: "Seattle jobs",
    label: "Seattle",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live Seattle roles on CareersPal.",
    parentPath: "/united-states-jobs",
    parentLabel: "United States jobs",
    placeQuery: "Seattle",
  }),
  slice({
    slug: "remote-seattle-jobs",
    heading: "Remote Seattle jobs",
    label: "remote Seattle",
    kind: "location",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "This list is live remote Seattle roles on CareersPal.",
    parentPath: "/seattle-jobs",
    parentLabel: "Seattle jobs",
    placeQuery: "Seattle",
  }),
  slice({
    slug: "atlanta-jobs",
    heading: "Atlanta jobs",
    label: "Atlanta",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live Atlanta roles on CareersPal.",
    parentPath: "/united-states-jobs",
    parentLabel: "United States jobs",
    placeQuery: "Atlanta",
  }),
  slice({
    slug: "remote-atlanta-jobs",
    heading: "Remote Atlanta jobs",
    label: "remote Atlanta",
    kind: "location",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "This list is live remote Atlanta roles on CareersPal.",
    parentPath: "/atlanta-jobs",
    parentLabel: "Atlanta jobs",
    placeQuery: "Atlanta",
  }),
  slice({
    slug: "palo-alto-jobs",
    heading: "Palo Alto jobs",
    label: "Palo Alto",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live Palo Alto roles on CareersPal.",
    parentPath: "/united-states-jobs",
    parentLabel: "United States jobs",
    placeQuery: "Palo Alto",
  }),
  slice({
    slug: "apac-jobs",
    heading: "APAC jobs",
    label: "APAC",
    kind: "location",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "This list is live APAC roles on CareersPal.",
    parentPath: "/jobs",
    parentLabel: "All jobs",
    placeQuery: "APAC",
  }),
  slice({
    slug: "remote-apac-jobs",
    heading: "Remote APAC jobs",
    label: "remote APAC",
    kind: "location",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "This list is live remote APAC roles on CareersPal.",
    parentPath: "/apac-jobs",
    parentLabel: "APAC jobs",
    placeQuery: "APAC",
  }),
  slice({
    slug: "remote-singapore-jobs",
    heading: "Remote Singapore jobs",
    label: "remote Singapore",
    kind: "location",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "This list is live remote Singapore roles on CareersPal.",
    parentPath: "/jobs",
    parentLabel: "All jobs",
    placeQuery: "Singapore",
  }),
  slice({
    slug: "senior-jobs",
    heading: "Senior operations jobs",
    label: "senior operations",
    kind: "seniority",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "Titles that name Senior or Sr. Remote and hybrid roles stay on this list.",
    parentPath: "/jobs",
    parentLabel: "All jobs",
    titlePattern: SENIOR,
  }),
  slice({
    slug: "remote-senior-jobs",
    heading: "Remote senior operations jobs",
    label: "remote senior operations",
    kind: "seniority",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "Remote titles that name Senior or Sr.",
    parentPath: "/senior-jobs",
    parentLabel: "Senior operations jobs",
    titlePattern: SENIOR,
  }),
  slice({
    slug: "manager-jobs",
    heading: "Operations manager jobs",
    label: "operations manager",
    kind: "seniority",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "Titles that name a manager. Remote and hybrid roles stay on this list.",
    parentPath: "/jobs",
    parentLabel: "All jobs",
    titlePattern: MANAGER,
  }),
  slice({
    slug: "remote-manager-jobs",
    heading: "Remote operations manager jobs",
    label: "remote operations manager",
    kind: "seniority",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "Remote titles that name a manager.",
    parentPath: "/manager-jobs",
    parentLabel: "Operations manager jobs",
    titlePattern: MANAGER,
  }),
  slice({
    slug: "director-jobs",
    heading: "Director operations jobs",
    label: "director operations",
    kind: "seniority",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "Titles that name a director. Remote and hybrid roles stay on this list.",
    parentPath: "/jobs",
    parentLabel: "All jobs",
    titlePattern: DIRECTOR,
  }),
  slice({
    slug: "remote-director-jobs",
    heading: "Remote director operations jobs",
    label: "remote director operations",
    kind: "seniority",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "Remote titles that name a director.",
    parentPath: "/director-jobs",
    parentLabel: "Director operations jobs",
    titlePattern: DIRECTOR,
  }),
  slice({
    slug: "lead-jobs",
    heading: "Lead operations jobs",
    label: "lead operations",
    kind: "seniority",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "Titles that name a lead. Remote and hybrid roles stay on this list.",
    parentPath: "/jobs",
    parentLabel: "All jobs",
    titlePattern: LEAD,
  }),
  slice({
    slug: "remote-lead-jobs",
    heading: "Remote lead operations jobs",
    label: "remote lead operations",
    kind: "seniority",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "Remote titles that name a lead.",
    parentPath: "/lead-jobs",
    parentLabel: "Lead operations jobs",
    titlePattern: LEAD,
  }),
  slice({
    slug: "head-of-jobs",
    heading: "Head of operations jobs",
    label: "head of operations",
    kind: "seniority",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine: "Titles that name Head of. Remote and hybrid roles stay on this list.",
    parentPath: "/jobs",
    parentLabel: "All jobs",
    titlePattern: HEAD,
  }),
  slice({
    slug: "remote-head-of-jobs",
    heading: "Remote head of operations jobs",
    label: "remote head of operations",
    kind: "seniority",
    workMode: "remote",
    min: SEO_SLICE_REMOTE_MIN,
    titlesLine: "Remote titles that name Head of.",
    parentPath: "/head-of-jobs",
    parentLabel: "Head of operations jobs",
    titlePattern: HEAD,
  }),
  slice({
    slug: "under-100k-jobs",
    heading: "Operations jobs under $100k",
    label: "operations roles under $100k",
    kind: "salary",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine:
      "Roles whose stored USD listing midpoint is under $100,000. The midpoint is the figure stored on each listing. Not a market-wide survey.",
    parentPath: "/salary-insights",
    parentLabel: "Pay on the board",
    salaryMin: 0,
    salaryMax: 100000,
  }),
  slice({
    slug: "100k-150k-jobs",
    heading: "Operations jobs $100k–$150k",
    label: "operations roles from $100k to $150k",
    kind: "salary",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine:
      "Roles whose stored USD listing midpoint is at least $100,000 and under $150,000. The midpoint is the figure stored on each listing. Not a market-wide survey.",
    parentPath: "/salary-insights",
    parentLabel: "Pay on the board",
    salaryMin: 100000,
    salaryMax: 150000,
  }),
  slice({
    slug: "150k-200k-jobs",
    heading: "Operations jobs $150k–$200k",
    label: "operations roles from $150k to $200k",
    kind: "salary",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine:
      "Roles whose stored USD listing midpoint is at least $150,000 and under $200,000. The midpoint is the figure stored on each listing. Not a market-wide survey.",
    parentPath: "/salary-insights",
    parentLabel: "Pay on the board",
    salaryMin: 150000,
    salaryMax: 200000,
  }),
  slice({
    slug: "200k-plus-jobs",
    heading: "Operations jobs $200k+",
    label: "operations roles at $200k or more",
    kind: "salary",
    workMode: "remote-hybrid",
    min: SEO_SLICE_INDEX_MIN,
    titlesLine:
      "Roles whose stored USD listing midpoint is at least $200,000. The midpoint is the figure stored on each listing. Not a market-wide survey.",
    parentPath: "/salary-insights",
    parentLabel: "Pay on the board",
    salaryMin: 200000,
    salaryMax: null,
  }),
];

export function seoSliceBySlug(slug: string): SeoSlicePage | null {
  const want = (slug || "").trim().toLowerCase();
  return SEO_SLICE_PAGES.find((page) => page.slug === want) || null;
}

export function seoSliceByPath(path: string): SeoSlicePage | null {
  return SEO_SLICE_PAGES.find((page) => page.path === path) || null;
}

function workModeMatches(job: Job, workMode: SeoSlicePage["workMode"]) {
  const mode = inferWorkMode(job);
  if (workMode === "remote") return mode === "Remote";
  return mode === "Remote" || mode === "Hybrid";
}

function salaryMatches(job: Job, page: SeoSlicePage) {
  if (page.kind !== "salary") return true;
  const range = usdYearlyRange(job);
  if (!range) return false;
  if (typeof page.salaryMin === "number" && range.mid < page.salaryMin) return false;
  if (typeof page.salaryMax === "number" && range.mid >= page.salaryMax) return false;
  return true;
}

export function jobsOnSeoSlicePage(jobs: Job[], page: SeoSlicePage, now = Date.now()): Job[] {
  return withoutHiddenStatuses(jobs)
    .filter((job) => isLiveBoardJob(job, now) && workModeMatches(job, page.workMode))
    .filter((job) => (page.placeQuery ? jobMatchesLocationQuery(job, page.placeQuery) : true))
    .filter((job) => (page.titlePattern ? page.titlePattern.test(job.title || "") : true))
    .filter((job) => salaryMatches(job, page))
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0) || a.id.localeCompare(b.id));
}

export function seoSlicePageIsIndexable(count: number, path?: string, min = SEO_SLICE_INDEX_MIN): boolean {
  if (path) return seoCountKeepsLive(path, count, min);
  return count >= min;
}

export function indexableSeoSlicePages(jobs: Job[], now = Date.now()) {
  return SEO_SLICE_PAGES.flatMap((page) => {
    const matched = jobsOnSeoSlicePage(jobs, page, now);
    if (!seoSlicePageIsIndexable(matched.length, page.path, page.min)) return [];
    return [{ page, jobs: matched, count: matched.length }];
  });
}
