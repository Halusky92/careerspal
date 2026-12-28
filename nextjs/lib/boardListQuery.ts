import type { Job } from "../types";
import type { BoardTier } from "./boardAccess";
import { PAID_JOBS_PAGE_MAX } from "./boardAccess";
import { categoryCountsForJobs, jobMatchesBoardCategory, normalizeBoardCategory } from "./categories";
import { boardToolsMentioned, canonicalBoardTool, KNOWN_TOOL_LABELS, roleMentionsBoardTool } from "./postingTools";
import { spreadCompanies } from "./companySpread";
import { relevanceLead, shownPostedAtMs } from "./listingWindow";
import { jobMatchesLocationQuery, locationFacet, preferUnitedStates, workModeFromPlaceLabel } from "./locationFilter";
import { isListedOnNicheJob } from "./nicheScope";
import { rolePreviewBullets } from "./sourcing/normalization/description";
import { canonicalApplyUrl } from "./jobDuplicate";
import { isLiveBoardJob } from "./liveBoard";
import { hoursPerWeekFromText, listingSalaryText } from "./formatSalary";
import { cardPlaceLabel, inferWorkMode, postingRequiresOccasionalOffice, publicLocationLabel, shownWorkMode } from "./workMode";
import {
  emptyExperienceCounts,
  experienceLevelOf,
  isExperienceLevel,
  type ExperienceCounts,
  type ExperienceFilter,
} from "./experienceLevel";

export const BOARD_PAGE_SIZE = PAID_JOBS_PAGE_MAX;
export const BOARD_INDEX_REVALIDATE_SECONDS = 300;
export const BOARD_CDN_SECONDS = 15;
export const SAVED_FILTER_MAX = 2000;

/** One mode, or both Remote and Hybrid. "All" leaves the mode open. */
export type BoardWorkMode = "All" | "Remote" | "Hybrid" | "Remote,Hybrid";

/**
 * floor: the published starting salary is at least salaryMin. A missing base does not pass.
 * reaches: the published range ceiling is at least salaryMin. Kept for older saved searches.
 */
export type SalaryMode = "floor" | "reaches";

/** Joins several places or role phrases. A single value has no separator. */
export const BOARD_OR_SPLIT = " || ";

/**
 * One query part that matches the selected categories, as well as the other phrases.
 * Career Compass uses it when the chosen role is a whole category, so other titles can sit beside it.
 */
export const BOARD_CATEGORY_OR = "cp-role";

export function visibleBoardQuery(query: string): string {
  return boardOrParts(query)
    .filter((part) => part.toLowerCase() !== BOARD_CATEGORY_OR)
    .join(BOARD_OR_SPLIT);
}

/** Keeps the category match when the search box edits the phrases around it. Clearing the box removes it. */
export function preserveBoardCategoryOr(previous: string, next: string): string {
  const had = boardOrParts(previous).some((part) => part.toLowerCase() === BOARD_CATEGORY_OR);
  if (!had) return next;
  if (!next.trim()) return "";
  const parts = boardOrParts(next).filter((part) => part.toLowerCase() !== BOARD_CATEGORY_OR);
  return [BOARD_CATEGORY_OR, ...parts].join(BOARD_OR_SPLIT);
}

/** The employment menu on /jobs. Unknown is not a choice. */
export const BOARD_EMPLOYMENT_TYPES = ["Full-time", "Contract", "Part-time", "Freelance", "Internship", "Temporary"] as const;

export type BoardEmploymentType = (typeof BOARD_EMPLOYMENT_TYPES)[number];

/** Tools on a Compass search match any selected name. The jobs menu stays an intersection. */
export type BoardToolsMatch = "any" | "all";

export type BoardListFilters = {
  query: string;
  location: string;
  category: string;
  workMode: BoardWorkMode;
  type: string;
  /** Several employment types. Empty leaves this axis off. A single menu choice stays in `type`. */
  employment: string[];
  sort: "newest" | "salary" | "relevant";
  salaryMin: number;
  salaryMax: number;
  salaryMode: SalaryMode;
  tools: string[];
  /** Missing or "all" keeps the jobs-menu intersection. "any" is not written when it is the default. */
  toolsMatch: BoardToolsMatch;
  tz: "any" | "eu" | "us";
  seniority: ExperienceFilter;
  posted: "any" | "1" | "3" | "7";
  verified: boolean;
  saved: boolean;
  savedIds: string[];
};

export const EMPTY_BOARD_FILTERS: BoardListFilters = {
  query: "",
  location: "",
  category: "All Roles",
  workMode: "All",
  type: "All",
  employment: [],
  sort: "relevant",
  salaryMin: 0,
  salaryMax: 0,
  salaryMode: "floor",
  tools: [],
  toolsMatch: "all",
  tz: "any",
  seniority: "any",
  posted: "any",
  verified: false,
  saved: false,
  savedIds: [],
};

const read = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

export function normalizeBoardWorkMode(raw?: string | null): BoardWorkMode {
  const parts = (raw || "").split(",").map((item) => item.trim());
  const remote = parts.includes("Remote");
  const hybrid = parts.includes("Hybrid");
  if (remote && hybrid) return "Remote,Hybrid";
  if (remote) return "Remote";
  if (hybrid) return "Hybrid";
  return "All";
}

const EMPLOYMENT_TYPES = new Set<string>(BOARD_EMPLOYMENT_TYPES);

/** Known employment labels, in the order given. Anything else is dropped. */
export function normalizeEmploymentList(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  const out: string[] = [];
  for (const item of raw) {
    const label = String(item || "").trim();
    if (!EMPLOYMENT_TYPES.has(label) || out.includes(label)) continue;
    out.push(label);
  }
  return out;
}

export function boardWorkModeList(value: BoardWorkMode): Array<"Remote" | "Hybrid"> {
  if (value === "Remote,Hybrid") return ["Remote", "Hybrid"];
  if (value === "Remote" || value === "Hybrid") return [value];
  return [];
}

export function boardOrParts(value: string): string[] {
  return value
    .split(BOARD_OR_SPLIT)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function jobMatchesBoardPlaces(
  job: Parameters<typeof jobMatchesLocationQuery>[0],
  location: string,
): boolean {
  const parts = boardOrParts(location);
  if (parts.length === 0) return true;
  return parts.some((part) => jobMatchesLocationQuery(job, part));
}

export const URL_FILTER_KEYS = [
  "query",
  "q",
  "location",
  "category",
  "workMode",
  "type",
  "sort",
  "salaryMin",
  "salaryMax",
  "salaryMode",
  "tools",
  "toolsMatch",
  "employment",
  "tz",
  "seniority",
  "posted",
  "verified",
  "saved",
] as const;

/** Overlay the address onto the board the page already rendered. Missing params stay as they were. */
export function boardFiltersFromUrl(base: BoardListFilters, search: string, lockedCategory = ""): BoardListFilters | null {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (!URL_FILTER_KEYS.some((key) => (params.get(key) || "").trim())) return null;
  const fromUrl = filtersFromSearchParams(params);
  const next: BoardListFilters = {
    ...base,
    tools: [...base.tools],
    employment: [...(base.employment || [])],
    toolsMatch: base.toolsMatch === "any" ? "any" : "all",
    savedIds: [...base.savedIds],
  };
  if ((params.get("query") || params.get("q") || "").trim()) next.query = fromUrl.query;
  if ((params.get("location") || "").trim()) next.location = fromUrl.location;
  if ((params.get("workMode") || "").trim() || ((params.get("location") || "").trim() && fromUrl.workMode !== "All")) {
    next.workMode = fromUrl.workMode;
  }
  if (lockedCategory) next.category = lockedCategory;
  else if ((params.get("category") || "").trim()) next.category = fromUrl.category;
  if ((params.get("type") || "").trim()) next.type = fromUrl.type;
  if ((params.get("sort") || "").trim()) next.sort = fromUrl.sort;
  if ((params.get("salaryMin") || "").trim()) {
    next.salaryMin = fromUrl.salaryMin;
    next.salaryMode = fromUrl.salaryMode;
  }
  if ((params.get("salaryMode") || "").trim()) next.salaryMode = fromUrl.salaryMode;
  if ((params.get("salaryMax") || "").trim()) next.salaryMax = fromUrl.salaryMax;
  if ((params.get("tools") || "").trim()) next.tools = fromUrl.tools;
  if ((params.get("toolsMatch") || "").trim()) next.toolsMatch = fromUrl.toolsMatch;
  if ((params.get("employment") || "").trim()) next.employment = fromUrl.employment;
  if ((params.get("tz") || "").trim()) next.tz = fromUrl.tz;
  if ((params.get("seniority") || "").trim()) next.seniority = fromUrl.seniority;
  if ((params.get("posted") || "").trim()) next.posted = fromUrl.posted;
  if (params.has("verified")) next.verified = fromUrl.verified;
  if (params.has("saved")) next.saved = fromUrl.saved;
  return next;
}

export function filtersFromSearchParams(
  params: Record<string, string | string[] | undefined> | URLSearchParams,
): BoardListFilters {
  const get = (key: string) => {
    const firstOnly =
      key === "salaryMin" ||
      key === "salaryMax" ||
      key === "seniority" ||
      key === "salaryMode" ||
      key === "sort" ||
      key === "toolsMatch";
    if (params instanceof URLSearchParams) {
      const all = params.getAll(key).map((item) => item.trim()).filter(Boolean);
      if (firstOnly) return all[0] || "";
      if (all.length > 1) return all.join(",");
      return all[0] || "";
    }
    const value = params[key];
    if (Array.isArray(value)) {
      const all = value.map((item) => String(item || "").trim()).filter(Boolean);
      if (firstOnly) return all[0] || "";
      return all.join(",");
    }
    return read(value);
  };
  const locationRaw = get("location");
  const moved = workModeFromPlaceLabel(locationRaw);
  const workRaw = get("workMode");
  const parsedWork = normalizeBoardWorkMode(workRaw);
  const workMode =
    parsedWork !== "All"
      ? parsedWork
      : moved === "Remote" || moved === "Hybrid"
        ? moved
        : "All";
  const sortRaw = get("sort");
  const tzRaw = get("tz");
  const seniorityRaw = get("seniority");
  const postedRaw = get("posted");
  const salaryMin = Number(get("salaryMin"));
  const salaryMax = Number(get("salaryMax"));
  const salaryMode: SalaryMode = get("salaryMode") === "reaches" ? "reaches" : "floor";
  const savedIds = get("savedIds")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0 && id.length <= 80)
    .slice(0, SAVED_FILTER_MAX);
  return {
    query: get("query") || get("q"),
    location: moved ? "" : locationRaw,
    category: normalizeBoardCategory(get("category")),
    workMode,
    type: get("type") || "All",
    employment: normalizeEmploymentList(get("employment")),
    sort: sortRaw === "newest" || sortRaw === "salary" || sortRaw === "relevant" ? sortRaw : "relevant",
    salaryMin: Number.isFinite(salaryMin) && salaryMin > 0 ? salaryMin : 0,
    salaryMax: Number.isFinite(salaryMax) && salaryMax > 0 ? salaryMax : 0,
    salaryMode,
    tools: get("tools")
      .split(",")
      .map((tool) => tool.trim())
      .filter(Boolean)
      .slice(0, 8),
    toolsMatch: get("toolsMatch") === "any" ? "any" : "all",
    tz: tzRaw === "eu" || tzRaw === "us" ? tzRaw : "any",
    seniority: isExperienceLevel(seniorityRaw) ? seniorityRaw : "any",
    posted: postedRaw === "1" || postedRaw === "3" || postedRaw === "7" ? postedRaw : "any",
    verified: get("verified") === "1",
    saved: get("saved") === "1",
    savedIds,
  };
}

export function boardFilterKey(filters: BoardListFilters): string {
  return JSON.stringify({
    ...filters,
    query: filters.query.trim(),
    location: filters.location.trim(),
    tools: [...filters.tools].sort(),
    employment: [...(filters.employment || [])].sort(),
    toolsMatch: filters.toolsMatch === "any" ? "any" : "all",
    savedIds: filters.saved ? [...filters.savedIds].sort() : [],
  });
}

export function boardQueryString(filters: BoardListFilters, skip = 0, limit = BOARD_PAGE_SIZE): string {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (skip > 0) params.set("skip", String(skip));
  if (filters.query.trim()) params.set("query", filters.query.trim());
  if (filters.location.trim()) params.set("location", filters.location.trim());
  if (filters.category && filters.category !== "All Roles") params.set("category", filters.category);
  if (filters.workMode !== "All") params.set("workMode", filters.workMode);
  if (filters.type && filters.type !== "All") params.set("type", filters.type);
  if (filters.employment?.length) params.set("employment", filters.employment.join(","));
  if (filters.sort && filters.sort !== "relevant") params.set("sort", filters.sort);
  if (filters.salaryMin > 0) {
    params.set("salaryMin", String(filters.salaryMin));
    params.set("salaryMode", filters.salaryMode === "reaches" ? "reaches" : "floor");
  }
  if (filters.salaryMax > 0) params.set("salaryMax", String(filters.salaryMax));
  if (filters.tools.length) params.set("tools", filters.tools.join(","));
  if (filters.toolsMatch === "any") params.set("toolsMatch", "any");
  if (filters.tz !== "any") params.set("tz", filters.tz);
  if (filters.seniority !== "any") params.set("seniority", filters.seniority);
  if (filters.posted !== "any") params.set("posted", filters.posted);
  if (filters.verified) params.set("verified", "1");
  if (filters.saved) {
    params.set("saved", "1");
    if (filters.savedIds.length) params.set("savedIds", filters.savedIds.join(","));
  }
  return params.toString();
}

/** Annual base pay in USD. Hourly rates, other currencies, and OTE-only lines are not a starting salary. */
export function publishedBaseSalary(salary: string): { min: number; max: number } | null {
  const text = (salary || "").trim();
  if (!text) return null;
  if (/\b(?:sgd|hkd|inr|eur|gbp|cad|aud|nzd|chf|jpy|sek|nok|dkk|pln|czk)\b|€|£|ca\$|a\$/i.test(text) && !/\busd\b|us\$/i.test(text)) {
    return null;
  }
  if (/\/hr|per hour|\bhourly\b/i.test(text)) return null;
  const withoutOte = text.replace(/\b(?:ote|on-target(?: earnings)?|commission)\b[^.]{0,48}/gi, " ");
  const parsed = parseSalaryRange(withoutOte);
  if (!(parsed.min > 0)) return null;
  return parsed;
}

/** Filters use the stored dollars. A card may round those to thousands. */
export function exactPayBounds(job: { salary?: string | null; salaryMin?: number | null; salaryMax?: number | null; salaryCurrency?: string | null }) {
  const yearly = !/\b(?:month|hour|day)\b/i.test(job.salary || "");
  const currency = (job.salaryCurrency || "").toUpperCase();
  if (
    yearly &&
    (currency === "" || currency === "USD") &&
    typeof job.salaryMin === "number" &&
    typeof job.salaryMax === "number" &&
    job.salaryMin > 0 &&
    job.salaryMax > job.salaryMin
  ) {
    return { min: job.salaryMin, max: job.salaryMax };
  }
  return parseSalaryRange(job.salary || "");
}

export function salaryMeetsMinimum(salary: string, minimum: number, mode: SalaryMode): boolean {
  if (!(minimum > 0)) return true;
  if (mode === "reaches") return parseSalaryRange(salary || "").max >= minimum;
  const base = publishedBaseSalary(salary);
  return Boolean(base && base.min >= minimum);
}

export function salaryModeLabel(minimum: number, mode: SalaryMode): string {
  const amount = `$${Math.round(minimum / 1000)}k`;
  if (!(minimum > 0)) return "Salary";
  return mode === "reaches" ? `Range reaches ${amount}` : `Min ${amount}`;
}

export function parseSalaryRange(salary: string) {
  if (/\b(?:sgd|hkd|inr|eur|gbp|cad|aud|nzd|chf|jpy|sek|nok|dkk|pln|czk)\b|€|£|ca\$|a\$/i.test(salary) && !/\busd\b|us\$/i.test(salary)) {
    return { min: 0, max: 0 };
  }
  const normalized = salary.toLowerCase().replace(/,/g, "");
  const isHourly = normalized.includes("/hr") || normalized.includes("per hour") || normalized.includes("hour");
  const matches = [...normalized.matchAll(/\$?\s?(\d+(?:\.\d+)?)(k)?/g)];
  const values = matches
    .map((match) => {
      const raw = parseFloat(match[1]);
      if (Number.isNaN(raw)) return null;
      const isThousands = Boolean(match[2]) || normalized.includes("k");
      return isThousands ? raw * 1000 : raw;
    })
    .filter((value): value is number => value !== null);
  if (values.length === 0) return { min: 0, max: 0 };
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (isHourly) {
    min *= 2080;
    max *= 2080;
  }
  return { min, max };
}

const inferTimezoneBucket = (job: Job): "eu" | "us" | "unknown" => {
  if (job.boardTz === "eu" || job.boardTz === "us") return job.boardTz;
  const text = `${job.location || ""} ${job.remotePolicy || ""} ${(job.description || "").slice(0, 1200)}`.toLowerCase();
  const euHints = ["europe", "emea", "eu ", "uk", "gmt", "cet", "cest", "eet", "bst", "london", "berlin", "paris", "amsterdam", "dublin"];
  const usHints = ["united states", "usa", "us ", "america", "est", "edt", "pst", "pdt", "cst", "cdt", "mst", "mdt", " et", " pt", "nyc", "san francisco"];
  if (euHints.some((hint) => text.includes(hint))) return "eu";
  if (usHints.some((hint) => text.includes(hint))) return "us";
  return "unknown";
};

export function jobHasSelectedTools(job: Job, tools: string[]) {
  if (tools.length === 0) return true;
  return tools.every((tool) => roleMentionsBoardTool(tool, job));
}

/**
 * One selected tool, from the names already stored on the card.
 * Title and description are not read. Alerts use the same stored tokens.
 */
export function jobListsAnySelectedTool(
  job: { tools?: string[] | null; tags?: string[] | null; keywords?: string | null },
  tools: string[],
): boolean {
  if (tools.length === 0) return true;
  const tokens = new Set<string>();
  const add = (value: string) => {
    const token = value.trim().toLowerCase();
    if (token) tokens.add(token);
  };
  for (const value of job.tools || []) add(value);
  for (const value of job.tags || []) add(value);
  for (const part of String(job.keywords || "").split(/[,|]/)) add(part);
  return tools.some((tool) => tokens.has(tool.trim().toLowerCase()));
}

/**
 * Empty types leave the axis off.
 * Part-time also includes a listing whose stated hours are under 32 a week.
 * That line is the same threshold annotatePartTimePay uses. The word in the title is not read.
 */
export function jobMatchesEmployment(
  job: { type?: string | null; hoursPerWeek?: number | null },
  types: readonly string[],
): boolean {
  if (types.length === 0) return true;
  if (job.type && types.includes(job.type)) return true;
  if (types.includes("Part-time") && typeof job.hoursPerWeek === "number" && job.hoursPerWeek < 32) return true;
  return false;
}

/** Facet menus ignore their own dimension; everything else still applies. */
export type BoardFacetRelax = {
  category?: boolean;
  workMode?: boolean;
  location?: boolean;
  tools?: boolean;
  seniority?: boolean;
  salary?: boolean;
};

function jobHasQueryPhrase(job: Job, phrase: string): boolean {
  const q = phrase.toLowerCase();
  return (
    job.title.toLowerCase().includes(q) ||
    job.company.toLowerCase().includes(q) ||
    (job.keywords || "").toLowerCase().includes(q) ||
    (job.tags || []).some((tag) => tag.toLowerCase().includes(q)) ||
    (job.tools || []).some((tool) => tool.toLowerCase().includes(q))
  );
}

export function jobMatchesBoardListFilters(
  job: Job,
  filters: BoardListFilters,
  _now = Date.now(),
  relax: BoardFacetRelax = {},
  descriptionIds?: ReadonlySet<string>,
): boolean {
  if (job.status && job.status !== "published") return false;
  if (!isListedOnNicheJob(job)) return false;
  const queries = boardOrParts(filters.query).map((item) => item.toLowerCase());
  const categoryOr = queries.includes(BOARD_CATEGORY_OR);
  const phrases = queries.filter((item) => item !== BOARD_CATEGORY_OR);
  const phraseHit = Boolean(descriptionIds?.has(job.id)) || phrases.some((phrase) => jobHasQueryPhrase(job, phrase));
  if (categoryOr) {
    const inCategory = relax.category || jobMatchesBoardCategory(job, filters.category);
    if (!inCategory && !phraseHit) return false;
  } else if (!(queries.length === 0 || phraseHit)) {
    return false;
  }
  if (!relax.location && !jobMatchesBoardPlaces(job, filters.location)) return false;
  if (!categoryOr && !relax.category && !jobMatchesBoardCategory(job, filters.category)) return false;
  const workModes = boardWorkModeList(filters.workMode);
  if (!relax.workMode && workModes.length && !workModes.includes(inferWorkMode(job) as "Remote" | "Hybrid")) return false;
  if (filters.type !== "All" && !jobMatchesEmployment(job, [filters.type])) return false;
  if ((filters.employment || []).length > 0 && !jobMatchesEmployment(job, filters.employment)) return false;
  const salary = exactPayBounds(job);
  if (!relax.salary) {
    if (filters.salaryMin > 0) {
      const meets = (filters.salaryMode || "floor") === "reaches" ? salary.max >= filters.salaryMin : salary.min >= filters.salaryMin;
      if (!meets) return false;
    }
    if (filters.salaryMax > 0 && salary.min > filters.salaryMax) return false;
  }
  const saved = new Set(filters.savedIds);
  if (filters.saved && !saved.has(job.id)) return false;
  if (!relax.tools) {
    const selected = filters.tools || [];
    const listed =
      (filters.toolsMatch || "all") === "any"
        ? jobListsAnySelectedTool(job, selected)
        : jobHasSelectedTools(job, selected);
    if (!listed) return false;
  }
  const bucket = inferTimezoneBucket(job);
  if (filters.tz !== "any" && bucket !== filters.tz && bucket !== "unknown") return false;
  const seniority = experienceLevelOf(job);
  if (!relax.seniority && filters.seniority !== "any" && seniority !== filters.seniority) return false;
  if (filters.posted !== "any") {
    const seen = shownPostedAtMs(job);
    const days = Number(filters.posted);
    if (seen == null) return false;
    const age = _now - seen;
    if (age < 0 || age >= days * 24 * 60 * 60 * 1000) return false;
  }
  if (filters.verified && !job.companyVerified) return false;
  return true;
}

/**
 * Active public listings, then the board filters, then one row per apply link.
 * Count, preview, and /jobs all go through this so a later page cannot hide a match.
 */
export function matchPublicBoard(
  jobs: Job[],
  filters: BoardListFilters,
  now = Date.now(),
  descriptionIds?: ReadonlySet<string>,
): Job[] {
  const active = jobs.filter((job) => isLiveBoardJob(job, now));
  return dedupeBoardJobs(filterAndSortBoard(active, filters, now, descriptionIds));
}

/** Same rules as the board filters. Runs on the full catalog, then the caller pages the result. */
export function filterAndSortBoard(
  jobs: Job[],
  filters: BoardListFilters,
  now = Date.now(),
  descriptionIds?: ReadonlySet<string>,
): Job[] {
  const q = filters.query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const matched = jobs.filter((job) => jobMatchesBoardListFilters(job, filters, now, {}, descriptionIds));

  matched.sort((a, b) => {
    if (filters.sort === "salary") return exactPayBounds(b).max - exactPayBounds(a).max;
    if (filters.sort === "relevant") {
      const lead = relevanceLead(a, b, now);
      if (lead != null) return lead;
      const score = (job: Job) => {
        const base = job.matchScore ?? 0;
        if (tokens.length === 0) return base;
        const hay = `${job.title} ${job.company} ${(job.tags || []).join(" ")} ${(job.tools || []).join(" ")} ${job.keywords || ""}`.toLowerCase();
        const hit = tokens.reduce((acc, token) => (hay.includes(token) ? acc + 10 : acc), 0);
        const toolBonus = filters.tools.reduce((acc, tool) => acc + (roleMentionsBoardTool(tool, job) ? 6 : 0), 0);
        const seniorityBonus = filters.seniority !== "any" && experienceLevelOf(job) === filters.seniority ? 6 : 0;
        return base + hit + toolBonus + seniorityBonus;
      };
      const scored = score(b) - score(a);
      if (scored !== 0) return scored;
    }
    return (b.timestamp ?? 0) - (a.timestamp ?? 0);
  });
  const ordered = !filters.location.trim() && filters.sort === "relevant" ? preferUnitedStates(matched) : matched;
  if (filters.sort === "relevant") return spreadCompanies(ordered);
  return ordered;
}

export type BoardFacets = {
  categories: Record<string, number>;
  work: { Remote: number; Hybrid: number };
  locations: string[];
  locationDepth: Record<string, number>;
  locationCounts: Record<string, number>;
  /** Roles in this menu. Same set the board lists when no place is selected. */
  locationTotal: number;
  tools: string[];
  toolCounts: Record<string, number>;
  seniority: ExperienceCounts;
  salaryInRange: number;
};

const canonicalFacetTool = (label: string) => {
  const named = canonicalBoardTool(label);
  const key = named.toLowerCase();
  return KNOWN_TOOL_LABELS.find((tool) => tool.toLowerCase() === key) || named;
};

/** Counts for the whole filtered catalog. Each menu ignores its own selection so the other options stay visible. */
export function boardFacets(jobs: Job[], filters: BoardListFilters, now = Date.now()): BoardFacets {
  const catJobs: Job[] = [];
  const workJobs: Job[] = [];
  const locJobs: Job[] = [];
  const toolJobs: Job[] = [];
  const seniorJobs: Job[] = [];
  const salaryJobs: Job[] = [];

  for (const job of jobs) {
    if (jobMatchesBoardListFilters(job, filters, now, { category: true })) catJobs.push(job);
    if (jobMatchesBoardListFilters(job, filters, now, { workMode: true })) workJobs.push(job);
    if (jobMatchesBoardListFilters(job, filters, now, { location: true })) locJobs.push(job);
    if (jobMatchesBoardListFilters(job, filters, now, { tools: true })) toolJobs.push(job);
    if (jobMatchesBoardListFilters(job, filters, now, { seniority: true })) seniorJobs.push(job);
    if (jobMatchesBoardListFilters(job, filters, now, { salary: true })) salaryJobs.push(job);
  }

  const categories = categoryCountsForJobs(catJobs);
  const places = locationFacet(locJobs);
  const locations = places.options.map((item) => item.label);
  const locationDepth = Object.fromEntries(places.options.map((item) => [item.label, item.depth]));
  const locationCounts = places.counts;
  const seen = new Set<string>();
  const tools: string[] = [];
  const known = new Set(KNOWN_TOOL_LABELS.map((tool) => tool.toLowerCase()));
  const add = (label: string) => {
    const trimmed = label.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || trimmed.length > 28 || seen.has(key) || workModeFromPlaceLabel(trimmed)) return;
    seen.add(key);
    tools.push(trimmed);
  };
  for (const job of toolJobs) {
    for (const raw of job.tools || []) add(canonicalFacetTool(raw));
    for (const raw of job.tags || []) {
      const label = canonicalFacetTool(raw);
      if (known.has(label.toLowerCase())) add(label);
    }
  }
  tools.sort((a, b) => a.localeCompare(b));
  const toolCounts: Record<string, number> = {};
  for (const tool of tools) toolCounts[tool] = toolJobs.filter((job) => jobHasSelectedTools(job, [tool])).length;
  const seniority = emptyExperienceCounts();
  for (const job of seniorJobs) {
    const level = experienceLevelOf(job);
    if (level !== "unknown") seniority[level] += 1;
  }
  const salaryInRange = salaryJobs.filter((job) => {
    if (!salaryMeetsMinimum(job.salary || "", filters.salaryMin, filters.salaryMode || "floor")) return false;
    const salary = parseSalaryRange(job.salary || "");
    if (filters.salaryMode === "reaches" ? salary.max <= 0 : !(publishedBaseSalary(job.salary || "")?.min)) return false;
    if (filters.salaryMax > 0 && salary.min > filters.salaryMax) return false;
    return true;
  }).length;
  let remote = 0;
  let hybrid = 0;
  for (const job of workJobs) {
    const mode = inferWorkMode(job);
    if (mode === "Remote") remote += 1;
    else if (mode === "Hybrid") hybrid += 1;
  }
  return {
    categories,
    work: { Remote: remote, Hybrid: hybrid },
    locations,
    locationDepth,
    locationCounts,
    locationTotal: locJobs.length,
    tools,
    toolCounts,
    seniority,
    salaryInRange,
  };
}

const timezoneBucket = (job: Job): "eu" | "us" | undefined => {
  const text = `${job.location || ""} ${job.remotePolicy || ""} ${(job.description || "").slice(0, 1200)}`.toLowerCase();
  const eu = ["europe", "emea", "eu ", "uk", "gmt", "cet", "cest", "eet", "bst", "london", "berlin", "paris", "amsterdam", "dublin"];
  const us = ["united states", "usa", "us ", "america", "est", "edt", "pst", "pdt", "cst", "cdt", "mst", "mdt", " et", " pt", "nyc", "san francisco"];
  if (eu.some((hint) => text.includes(hint))) return "eu";
  if (us.some((hint) => text.includes(hint))) return "us";
  return undefined;
};

export function dedupeBoardJobs<T extends Job>(jobs: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const job of jobs) {
    const apply = canonicalApplyUrl(job.applyUrl);
    const key = apply || `id:${job.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(job);
  }
  return out;
}

/** The place, stored tools, and short duties the card needs, without the posting body. */
export function toBoardCard(job: Job): Job {
  const rawLocation = (job.location || "").trim();
  const shown = cardPlaceLabel(job) || (!rawLocation || /^(remote|hybrid)$/i.test(rawLocation) ? publicLocationLabel(job) : rawLocation);
  const mode = shownWorkMode(job) || inferWorkMode(job);
  const stored = (job.tools || []).map((tool) => tool.trim()).filter(Boolean).slice(0, 12);
  const seen = new Set<string>();
  const tools: string[] = [];
  for (const raw of [...stored, ...boardToolsMentioned(job)]) {
    const name = canonicalFacetTool(raw);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    tools.push(name);
    if (tools.length >= 32) break;
  }
  const card = { ...job };
  delete card.stripePaymentStatus;
  delete card.stripeSessionId;
  delete (card as { applyUrl?: string }).applyUrl;
  const storedPolicy = (job.remotePolicy || "").trim();
  const occasionalOffice = postingRequiresOccasionalOffice(`${job.title || ""}\n${job.description || ""}`);
  return {
    ...card,
    location: shown || job.location,
    remotePolicy: occasionalOffice
      ? "Hybrid"
      : storedPolicy || (mode === "Remote" || mode === "Hybrid" ? mode : ""),
    salary: listingSalaryText(job) || job.salary,
    hoursPerWeek: hoursPerWeekFromText(`${job.title || ""}\n${job.type || ""}\n${job.description || ""}`),
    tools,
    preview: rolePreviewBullets(job.description || ""),
    boardTz: timezoneBucket(job),
    description: "",
    benefits: [],
  };
}

export function pageBoard<T>(jobs: T[], skip = 0, limit = BOARD_PAGE_SIZE) {
  const safeSkip = Number.isFinite(skip) && skip > 0 ? Math.floor(skip) : 0;
  const requested = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : BOARD_PAGE_SIZE;
  const safeLimit = Math.min(BOARD_PAGE_SIZE, Math.max(1, requested));
  const page = jobs.slice(safeSkip, safeSkip + safeLimit);
  return { jobs: page, total: jobs.length, visible: page.length, skip: safeSkip, limit: safeLimit };
}

/** Anonymous responses can be shared for a short edge window. A cookie, Premium, or a saved-job filter stays on this user. */
export function publicBoardCacheControl(input: { tier: BoardTier; hasCookie: boolean; personalized: boolean }) {
  if (input.tier === "paid" || input.hasCookie || input.personalized) return "private, no-store";
  return `public, max-age=0, s-maxage=${BOARD_CDN_SECONDS}, stale-while-revalidate=${BOARD_CDN_SECONDS}`;
}

export function requestHasCookie(request: Request) {
  return Boolean(request.headers.get("cookie") || request.headers.get("authorization"));
}
