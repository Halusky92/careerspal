/**
 * Search tabs on /jobs. Guests have none. An account has All jobs and Compass.
 * All jobs is the board for this visit. Compass is the saved search.
 * Premium can add one more tab by hand.
 */

import type { BoardTier } from "./boardAccess";
import {
  EMPTY_BOARD_FILTERS,
  normalizeBoardWorkMode,
  normalizeEmploymentList,
  type BoardListFilters,
  type BoardToolsMatch,
  type BoardWorkMode,
  type SalaryMode,
} from "./boardListQuery";
import { normalizeBoardCategory } from "./categories";
import { compassBoardFilters, parseCompassAnswers } from "./compass";
import { isExperienceLevel, type ExperienceFilter } from "./experienceLevel";

export const COMPASS_ACCOUNT_KEY = "cp_compass_for_account";

export type SearchTabId = "blank" | "compass" | "extra";

export const SEARCH_TAB_LABEL: Record<SearchTabId, string> = {
  blank: "All jobs",
  compass: "Compass",
  extra: "Custom",
};

export type SearchTabFilters = {
  query: string;
  location: string;
  category: string;
  workMode: BoardWorkMode;
  seniority: ExperienceFilter;
  salaryMin: number;
  salaryMax: number;
  salaryMode?: SalaryMode;
  tools: string[];
  /** Employment types kept on the tab. One type is applied as the menu choice. */
  employment: string[];
  /** Compass tool searches stay "any" when the tool list is edited. Other tabs stay "all". */
  toolsMatch: BoardToolsMatch;
  posted: "any" | "1" | "3" | "7";
};

export type SearchTabsRecord = {
  blank: SearchTabFilters;
  compass: SearchTabFilters;
  extra: SearchTabFilters | null;
};

const POSTED = new Set(["any", "1", "3", "7"]);

export function emptySearchTabFilters(): SearchTabFilters {
  return {
    query: "",
    location: "",
    category: "All Roles",
    workMode: "All",
    seniority: "any",
    salaryMin: 0,
    salaryMax: 0,
    salaryMode: "floor",
    tools: [],
    employment: [],
    toolsMatch: "all",
    posted: "any",
  };
}

export function defaultSearchTabs(): SearchTabsRecord {
  return {
    blank: emptySearchTabFilters(),
    compass: emptySearchTabFilters(),
    extra: null,
  };
}

function clampMoney(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(1_000_000, Math.round(num));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function parseSearchTabFilters(raw: unknown): SearchTabFilters {
  const empty = emptySearchTabFilters();
  const record = asRecord(raw);
  if (!record) return empty;
  const seniority = typeof record.seniority === "string" ? record.seniority : "any";
  const posted = typeof record.posted === "string" ? record.posted : "any";
  const tools = Array.isArray(record.tools) ? record.tools : [];
  const seen = new Set<string>();
  const nextTools: string[] = [];
  for (const tool of tools) {
    const label = String(tool || "").trim().slice(0, 40);
    const key = label.toLowerCase();
    if (!label || seen.has(key) || nextTools.length >= 8) continue;
    seen.add(key);
    nextTools.push(label);
  }
  return {
    query: String(record.query || "").trim().slice(0, 2000),
    location: String(record.location || "").trim().slice(0, 200),
    category: normalizeBoardCategory(typeof record.category === "string" ? record.category : "All Roles"),
    workMode: normalizeBoardWorkMode(typeof record.workMode === "string" ? record.workMode : "All"),
    seniority: seniority === "any" || isExperienceLevel(seniority) ? seniority : "any",
    salaryMin: clampMoney(record.salaryMin),
    salaryMax: clampMoney(record.salaryMax),
    salaryMode: record.salaryMode === "reaches" ? "reaches" : "floor",
    tools: nextTools,
    employment: normalizeEmploymentList(record.employment),
    toolsMatch: record.toolsMatch === "any" ? "any" : "all",
    posted: POSTED.has(posted) ? (posted as SearchTabFilters["posted"]) : "any",
  };
}

export function searchFiltersFromBoard(filters: BoardListFilters): SearchTabFilters {
  const listed = filters.employment?.length
    ? filters.employment
    : filters.type && filters.type !== "All"
      ? [filters.type]
      : [];
  return parseSearchTabFilters({
    query: filters.query,
    location: filters.location,
    category: filters.category,
    workMode: filters.workMode,
    seniority: filters.seniority,
    salaryMin: filters.salaryMin,
    salaryMax: filters.salaryMax,
    salaryMode: filters.salaryMode,
    tools: filters.tools,
    employment: listed,
    toolsMatch: filters.toolsMatch === "any" ? "any" : "all",
    posted: filters.posted,
  });
}

/** The Compass tab stores every chosen employment type. The board uses `type` for exactly one. */
export function boardFiltersFromSearchTab(filters: SearchTabFilters): BoardListFilters {
  const parsed = parseSearchTabFilters(filters);
  const one = parsed.employment.length === 1;
  return {
    ...EMPTY_BOARD_FILTERS,
    query: parsed.query,
    location: parsed.location,
    category: parsed.category,
    workMode: parsed.workMode,
    seniority: parsed.seniority,
    salaryMin: parsed.salaryMin,
    salaryMax: parsed.salaryMax,
    salaryMode: parsed.salaryMode || "floor",
    tools: parsed.tools,
    toolsMatch: parsed.toolsMatch,
    posted: parsed.posted,
    type: one ? parsed.employment[0] : "All",
    employment: one ? [] : parsed.employment,
  };
}

export function searchFiltersFromParams(params: URLSearchParams): SearchTabFilters {
  return parseSearchTabFilters({
    query: params.get("query") || "",
    location: params.get("location") || "",
    category: params.get("category") || "All Roles",
    workMode: params.get("workMode") || "All",
    seniority: params.get("seniority") || "any",
    salaryMin: params.get("salaryMin") || 0,
    salaryMax: params.get("salaryMax") || 0,
    salaryMode: params.get("salaryMode") || "floor",
    tools: (params.get("tools") || "").split(",").map((item) => item.trim()).filter(Boolean),
    employment: params.get("employment") || (params.get("type") && params.get("type") !== "All" ? params.get("type") : ""),
    toolsMatch: params.get("toolsMatch") || "all",
    posted: params.get("posted") || "any",
  });
}

export function sameSearchFilters(a: SearchTabFilters, b: SearchTabFilters): boolean {
  const tools = (list: string[]) => list.map((item) => item.toLowerCase()).sort().join("\0");
  const employment = (list: string[]) => [...list].sort().join("\0");
  return (
    a.query.trim() === b.query.trim() &&
    a.location.trim() === b.location.trim() &&
    a.category === b.category &&
    a.workMode === b.workMode &&
    a.seniority === b.seniority &&
    a.salaryMin === b.salaryMin &&
    a.salaryMax === b.salaryMax &&
    (a.salaryMode || "floor") === (b.salaryMode || "floor") &&
    a.posted === b.posted &&
    tools(a.tools) === tools(b.tools) &&
    employment(a.employment || []) === employment(b.employment || []) &&
    (a.toolsMatch || "all") === (b.toolsMatch || "all")
  );
}

export function searchTabsFromRow(row: unknown): SearchTabsRecord {
  const record = asRecord(row);
  if (!record) return defaultSearchTabs();
  return {
    blank: parseSearchTabFilters(record.blank),
    compass: parseSearchTabFilters(record.compass),
    extra: record.extra == null ? null : parseSearchTabFilters(record.extra),
  };
}

export function visibleSearchTabs(record: SearchTabsRecord, tier: BoardTier): SearchTabId[] {
  if (tier === "guest") return [];
  const tabs: SearchTabId[] = ["blank", "compass"];
  if (tier === "paid" && record.extra) tabs.push("extra");
  return tabs;
}

export function canAddSearchTab(record: SearchTabsRecord, tier: BoardTier): boolean {
  return tier === "paid" && record.extra == null;
}

/** Premium's + adds one tab. A second click does nothing. */
export function addExtraTab(record: SearchTabsRecord, tier: BoardTier): SearchTabsRecord | null {
  if (tier !== "paid") return null;
  if (record.extra) return record;
  return { ...record, extra: emptySearchTabFilters() };
}

/** The save at the bottom writes the open tab and leaves the others alone. */
export function saveSearchTab(
  record: SearchTabsRecord,
  id: SearchTabId,
  filters: SearchTabFilters,
  tier: BoardTier,
): SearchTabsRecord | null {
  const parsed = parseSearchTabFilters(filters);
  if (id === "blank") return { ...record, blank: parsed };
  if (id === "compass") return { ...record, compass: parsed };
  if (id === "extra") {
    if (tier !== "paid" || !record.extra) return null;
    return { ...record, extra: parsed };
  }
  return null;
}

/** A Compass run replaces the Compass tab only. */
export function writeCompassTab(record: SearchTabsRecord, answers: unknown): SearchTabsRecord {
  return {
    ...record,
    compass: searchFiltersFromBoard(compassBoardFilters(parseCompassAnswers(answers))),
  };
}

export type JobsTabOpen = {
  active: SearchTabId | null;
  /** Stored filters to put on screen. Null keeps the filters already in the URL. */
  apply: SearchTabFilters | null;
};

export function openJobsSearch(input: {
  tier: BoardTier;
  record: SearchTabsRecord;
  urlTab: string | null;
  urlFilters: SearchTabFilters;
}): JobsTabOpen {
  if (input.tier === "guest") return { active: null, apply: null };
  const visible = new Set(visibleSearchTabs(input.record, input.tier));
  const requested =
    input.urlTab === "blank" || input.urlTab === "compass" || input.urlTab === "extra" ? input.urlTab : null;
  const active: SearchTabId = requested && visible.has(requested) ? requested : "blank";
  const filled = !sameSearchFilters(input.urlFilters, emptySearchTabFilters());
  if (filled) return { active, apply: null };
  // All jobs is not a saved search. A stored blank row is left unused.
  if (active === "blank") return { active, apply: emptySearchTabFilters() };
  const stored = active === "extra" ? input.record.extra || emptySearchTabFilters() : input.record[active];
  return { active, apply: stored };
}

/** A Compass onboard save fills the Compass tab with that search. Other opens stay as they were. */
export function filtersToApplyOnOpen(open: JobsTabOpen, committedCompass: SearchTabFilters | null): SearchTabFilters | null {
  if (committedCompass && open.active === "compass") return committedCompass;
  return open.apply;
}
