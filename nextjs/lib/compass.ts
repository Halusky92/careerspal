/**
 * Career Compass. Answers stay on the device. Job counts use the public board
 * (the same guest list as /jobs).
 */

import type { Job } from "../types";
import {
  BOARD_OR_SPLIT,
  EMPTY_BOARD_FILTERS,
  boardQueryString,
  jobMatchesBoardListFilters,
  matchPublicBoard,
  salaryMeetsMinimum,
  type BoardListFilters,
  type BoardWorkMode,
} from "./boardListQuery";
import { boardCategorySlugs, resolveCategoryHub, type CategorySlug } from "./categories";
import { EXPERIENCE_LABEL, EXPERIENCE_LEVELS, experienceLevelOf, isExperienceLevel, type ExperienceLevel } from "./experienceLevel";
import { isOnNicheJob } from "./nicheScope";
import { COMPASS_AUTH_LANDING } from "./authHandoff";
import { publicBoardHeaderStats } from "./boardStrip";
import { listingsForViewer } from "./listingWindow";
import { jobMatchesLocationQuery, locationFilterOptions } from "./locationFilter";
import type { PlaceKind } from "./placeCatalog";
import { inferWorkMode } from "./workMode";
import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "./boardAccess";

export const COMPASS_STORAGE_KEY = "cp_career_compass";
/** Set when Apply starts before sign-in, so the same Compass step can open the $11.99 checkout. */
export const COMPASS_PAY_KEY = "cp_compass_pay";
/** Older visits stored a job URL here. Registration clears it and opens matches. */
export const COMPASS_OPEN_KEY = "cp_compass_open";
/** Google and email confirmation return here. The public board is a separate path. */
export const COMPASS_SIGNUP_HANDOFF = COMPASS_AUTH_LANDING;
export const COMPASS_VALUE_NOTE =
  "Browse every role free after you register, or upgrade to Premium later and get to the job first.";
export const COMPASS_FETCH_MAX = 50;
/** Role cards on the matches step. The rest stay on the filtered board. */
export const COMPASS_MATCH_CARDS = 3;

export const COMPASS_SALARY_BANDS = [60000, 80000, 100000, 120000] as const;

export type CompassSalary = (typeof COMPASS_SALARY_BANDS)[number];

export const COMPASS_WORK = [
  { id: "remote", label: "Remote", mark: "🏠" },
  { id: "hybrid", label: "Hybrid", mark: "🔁" },
] as const;

export type CompassWork = (typeof COMPASS_WORK)[number]["id"];

const SENIORITY_MARK: Record<ExperienceLevel, string> = {
  junior: "🌱",
  mid: "🌿",
  senior: "🌳",
  lead: "🧭",
  manager: "📌",
  director: "🏔️",
};

export const COMPASS_SENIORITY = EXPERIENCE_LEVELS.map((id) => ({
  id,
  label: EXPERIENCE_LABEL[id],
  mark: SENIORITY_MARK[id],
  levels: [id] as const,
}));

export type CompassSeniority = (typeof COMPASS_SENIORITY)[number]["id"];

/** First seniority row while no level is selected. Choosing it, or Skip, leaves every level in the search. A selected level hides this row until that level is cleared. */
export const COMPASS_ANY_SENIORITY = "Doesn't matter";

export const COMPASS_ROLES = [
  { id: "revops", label: "RevOps", mark: "📈", hub: "revops", pattern: /\b(revops|revenue operations)\b/i },
  { id: "operations", label: "Operations", mark: "⚙️", hub: "operations", pattern: null },
  { id: "product-ops", label: "Product Ops", mark: "📦", hub: "product-ops", pattern: /\b(product ops|product operations)\b/i },
  { id: "bizops", label: "BizOps", mark: "📊", hub: "operations", pattern: /\b(bizops|biz ops|business ops|business operations)\b/i },
  { id: "sales-ops", label: "Sales Ops", mark: "🤝", hub: "revops", pattern: /\b(sales operations|sales ops)\b/i },
  { id: "marketing-ops", label: "Marketing Ops", mark: "📣", hub: "revops", pattern: /\b(marketing operations|marketing ops)\b/i },
  { id: "business-systems", label: "Systems", mark: "🖥️", hub: "systems", pattern: /\b(business systems|systems analyst|systems architect)\b/i },
  { id: "automation", label: "Automation", mark: "⚡", hub: "automation", pattern: /\b(workflow automation|automation (?:engineer|specialist|manager|lead|ops)|internal tools)\b/i },
  { id: "deal-desk", label: "Deal Desk", mark: "📝", hub: "revops", pattern: /\bdeal desk\b/i },
  { id: "chief-of-staff", label: "Chief of Staff", mark: "🗂️", hub: "chief-of-staff", pattern: /\bchief of staff\b/i },
  {
    id: "strategy-and-operations",
    label: "Strategy and Operations",
    mark: "🧭",
    hub: "operations",
    pattern: /\bstrategy\s*(?:and|&)\s*(?:operations|ops)\b/i,
  },
  { id: "unsure", label: "Not sure, show me a starting role", mark: "❓", hub: null, pattern: null },
] as const;

export type CompassRole = (typeof COMPASS_ROLES)[number]["id"];

export const COMPASS_LOOKING = [
  { id: "started", label: "Just started", mark: "🌱" },
  { id: "weeks", label: "A few weeks", mark: "📅" },
  { id: "months", label: "One to three months", mark: "🗓️" },
  { id: "longer", label: "More than three months", mark: "⏳" },
] as const;

export type CompassLooking = (typeof COMPASS_LOOKING)[number]["id"];

export const COMPASS_APPLIED = [
  { id: "none", label: "None yet", mark: "📭" },
  { id: "few", label: "1–5", mark: "✉️" },
  { id: "some", label: "6–20", mark: "📨" },
  { id: "many", label: "More than 20", mark: "📬" },
] as const;

export type CompassApplied = (typeof COMPASS_APPLIED)[number]["id"];

/** Answers only choose the value-screen sentence. They never narrow the search. */
export const COMPASS_BLOCKERS = [
  { id: "scope", label: "Finding roles that fit my experience" },
  { id: "pay", label: "Figuring out what jobs pay" },
  { id: "place", label: "Knowing where I can work remotely" },
  { id: "fresh", label: "Finding new openings early" },
] as const;

export type CompassBlocker = (typeof COMPASS_BLOCKERS)[number]["id"];

export const COMPASS_NAMED_PLACES = ["North America", "United States", "Canada", "United Kingdom"] as const;

/** Choosing this, skipping, or leaving location empty means every location. */
export const COMPASS_EVERYWHERE = "Everywhere";

export function compassSpecificLocations(locations: string[]): string[] {
  return locations.filter((label) => label !== COMPASS_EVERYWHERE);
}

export type CompassAnswers = {
  work: CompassWork[];
  seniority: CompassSeniority | null;
  salaryMin: CompassSalary | null;
  locations: string[];
  roles: CompassRole[];
  looking: CompassLooking | null;
  applied: CompassApplied | null;
  blockers: CompassBlocker[];
};

export type CompassStepId =
  | "open"
  | "start"
  | "work"
  | "seniority"
  | "salary"
  | "pay"
  | "location"
  | "role"
  | "ready"
  | "looking"
  | "applied"
  | "board"
  | "value"
  | "account"
  | "name"
  | "matches"
  | "benefits"
  | "premium"
  | "welcome";

export type CompassStep = {
  id: CompassStepId;
  path: string;
  /** 0 ideal role, 1 your search, 2 your matches. */
  phase: 0 | 1 | 2;
  /** Included in the small step dots for that phase. */
  dotted: boolean;
  title: string;
  description: string;
  next: "Continue" | "Next";
  skip: boolean;
};

export const COMPASS_FLOW: readonly CompassStep[] = [
  {
    id: "open",
    path: "/onboard",
    phase: 0,
    dotted: false,
    title: "Find your next role",
    description: "A short search for your next Operations role on CareersPal.",
    next: "Continue",
    skip: false,
  },
  {
    id: "start",
    path: "/onboard/start",
    phase: 0,
    dotted: false,
    title: "Let's find your dream job",
    description: "Ideal role, your search, then your matches. Takes about 2 minutes.",
    next: "Continue",
    skip: false,
  },
  {
    id: "work",
    path: "/onboard/work",
    phase: 0,
    dotted: true,
    title: "Where do you want to work?",
    description: "Remote or hybrid. Choose any that apply.",
    next: "Next",
    skip: true,
  },
  {
    id: "seniority",
    path: "/onboard/seniority",
    phase: 0,
    dotted: true,
    title: "What level are you looking for?",
    description: "Junior, mid, senior, lead, manager, or director. The same levels as the jobs board.",
    next: "Next",
    skip: true,
  },
  {
    id: "salary",
    path: "/onboard/salary",
    phase: 0,
    dotted: true,
    title: "What is the minimum salary?",
    description: "A role is included when its published starting salary is at least this amount.",
    next: "Next",
    skip: true,
  },
  {
    id: "pay",
    path: "/onboard/pay",
    phase: 0,
    dotted: true,
    title: "Roles at this pay",
    description: "How many public CareersPal roles list pay at or above the salary you chose.",
    next: "Continue",
    skip: false,
  },
  {
    id: "location",
    path: "/onboard/location",
    phase: 0,
    dotted: true,
    title: "Where should the role be based?",
    description: "United States, Canada, United Kingdom, North America, and cities on the board. Skip if you want.",
    next: "Next",
    skip: true,
  },
  {
    id: "role",
    path: "/onboard/role",
    phase: 0,
    dotted: true,
    title: "Which role are you looking for?",
    description: "Operations titles on CareersPal. Choose any, or ask for a starting role.",
    next: "Next",
    skip: true,
  },
  {
    id: "ready",
    path: "/onboard/ready",
    phase: 1,
    dotted: true,
    title: "Your search is set",
    description: "The role, pay, and place you chose are saved on this device.",
    next: "Continue",
    skip: false,
  },
  {
    id: "looking",
    path: "/onboard/looking",
    phase: 1,
    dotted: true,
    title: "How long have you been looking?",
    description: "This stays on your device. It does not change the roles you see.",
    next: "Next",
    skip: true,
  },
  {
    id: "applied",
    path: "/onboard/applied",
    phase: 1,
    dotted: true,
    title: "How many roles have you applied to?",
    description: "This stays on your device. It does not change the roles you see.",
    next: "Next",
    skip: true,
  },
  {
    id: "board",
    path: "/onboard/board",
    phase: 2,
    dotted: true,
    title: "What's slowing down your job search?",
    description: "Choose any that apply. This only picks the next sentence. It does not change the roles.",
    next: "Continue",
    skip: true,
  },
  {
    id: "value",
    path: "/onboard/value",
    phase: 2,
    dotted: true,
    title: "Preview your Ops search",
    description: COMPASS_VALUE_NOTE,
    next: "Continue",
    skip: false,
  },
  {
    id: "account",
    path: "/onboard/account",
    phase: 2,
    dotted: true,
    title: "Create a free account",
    description: "Personalized results require an account. The public board stays open.",
    next: "Continue",
    skip: false,
  },
  {
    id: "name",
    path: "/onboard/name",
    phase: 2,
    dotted: true,
    title: "What should we call you?",
    description: "Optional. Skip still opens your matches.",
    next: "Continue",
    skip: true,
  },
  {
    id: "matches",
    path: "/onboard/matches",
    phase: 2,
    dotted: true,
    title: "Your matches",
    description: "Public CareersPal roles that match the category, salary, place, work mode, and seniority you saved.",
    next: "Continue",
    skip: false,
  },
  {
    id: "benefits",
    path: "/onboard/benefits",
    phase: 2,
    dotted: true,
    title: "Ready to apply",
    description: `Browse every role for free. You buy Premium for ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month or ${formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year. Then the whole board and the functions you need are available. Apply stays the company link.`,
    next: "Continue",
    skip: false,
  },
  {
    id: "premium",
    path: "/onboard/premium",
    phase: 2,
    dotted: true,
    title: "Premium",
    description: `You buy Premium for ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month or ${formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year. Then the whole board and the functions you need are available. Apply stays the company link.`,
    next: "Continue",
    skip: false,
  },
  {
    id: "welcome",
    path: "/onboard/welcome",
    phase: 2,
    dotted: true,
    title: "Welcome aboard",
    description: "Premium is active. Your matches stay on the board with the filters you saved.",
    next: "Continue",
    skip: false,
  },
];

export const COMPASS_PHASES = [
  { id: "role", label: "Ideal role" },
  { id: "search", label: "Your search" },
  { id: "matches", label: "Your matches" },
] as const;

const WORK_IDS = new Set<string>(COMPASS_WORK.map((item) => item.id));
const SENIORITY_IDS = new Set<string>(COMPASS_SENIORITY.map((item) => item.id));
const LEGACY_SENIORITY: Record<string, CompassSeniority> = {
  "under-3": "junior",
  "3-5": "mid",
  "5-10": "senior",
  "10-15": "lead",
  "15-20": "manager",
  "20-plus": "director",
};
const ROLE_IDS = new Set<string>(COMPASS_ROLES.map((item) => item.id));
const LOOKING_IDS = new Set<string>(COMPASS_LOOKING.map((item) => item.id));
const APPLIED_IDS = new Set<string>(COMPASS_APPLIED.map((item) => item.id));
const BLOCKER_IDS = new Set<string>(COMPASS_BLOCKERS.map((item) => item.id));
const SALARY_IDS = new Set<number>(COMPASS_SALARY_BANDS);

const ROLE_QUERY: Partial<Record<CompassRole, string>> = {
  "deal-desk": "deal desk",
  "sales-ops": "sales op",
  "marketing-ops": "marketing op",
  "product-ops": "product op",
  "business-systems": "business systems",
  "chief-of-staff": "chief of staff",
};

export function emptyCompassAnswers(): CompassAnswers {
  return {
    work: [],
    seniority: null,
    salaryMin: null,
    locations: [],
    roles: [],
    looking: null,
    applied: null,
    blockers: [],
  };
}

export function compassStep(id: string): CompassStep | null {
  return COMPASS_FLOW.find((step) => step.id === id) || null;
}

export function compassStepByPath(path: string): CompassStep | null {
  return COMPASS_FLOW.find((step) => step.path === path) || null;
}

export function compassIndex(id: CompassStepId): number {
  return COMPASS_FLOW.findIndex((step) => step.id === id);
}

export function compassNeighbor(id: CompassStepId, direction: -1 | 1): CompassStep | null {
  const index = compassIndex(id);
  if (index < 0) return null;
  return COMPASS_FLOW[index + direction] || null;
}

export function compassPhaseDots(phase: 0 | 1 | 2): CompassStep[] {
  return COMPASS_FLOW.filter((step) => step.phase === phase && step.dotted);
}

function unique<T extends string>(values: T[], allowed: Set<string>): T[] {
  const out: T[] = [];
  for (const value of values) {
    if (!allowed.has(value) || out.includes(value)) continue;
    out.push(value);
  }
  return out;
}

function asIdList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item || "").trim()).filter(Boolean);
  if (typeof value === "string") return value.split(",").map((item) => item.trim()).filter(Boolean);
  return [];
}

export function parseCompassAnswers(raw: unknown): CompassAnswers {
  const empty = emptyCompassAnswers();
  let record: Record<string, unknown> | null = null;
  if (typeof raw === "string") {
    const text = raw.trim();
    if (!text) return empty;
    try {
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === "object") record = parsed as Record<string, unknown>;
    } catch {
      return empty;
    }
  } else if (raw && typeof raw === "object") {
    record = raw as Record<string, unknown>;
  }
  if (!record) return empty;

  const work = unique(asIdList(record.work) as CompassWork[], WORK_IDS);
  const seniorityRaw = typeof record.seniority === "string" ? record.seniority : "";
  const seniority = SENIORITY_IDS.has(seniorityRaw)
    ? (seniorityRaw as CompassSeniority)
    : LEGACY_SENIORITY[seniorityRaw] || null;
  const salaryRaw = typeof record.salaryMin === "number" ? record.salaryMin : Number(record.salaryMin);
  const salaryMin = SALARY_IDS.has(salaryRaw) ? (salaryRaw as CompassSalary) : null;
  const locations = unique(
    asIdList(record.locations).map((label) => label.slice(0, 80)) as string[],
    new Set(asIdList(record.locations).map((label) => label.slice(0, 80))),
  ).slice(0, 12);
  let roles = unique(asIdList(record.roles) as CompassRole[], ROLE_IDS);
  if (roles.includes("unsure")) roles = ["unsure"];
  const lookingRaw = typeof record.looking === "string" ? record.looking : "";
  const looking = LOOKING_IDS.has(lookingRaw) ? (lookingRaw as CompassLooking) : null;
  const appliedRaw = typeof record.applied === "string" ? record.applied : "";
  const applied = APPLIED_IDS.has(appliedRaw) ? (appliedRaw as CompassApplied) : null;
  const blockers = unique(asIdList(record.blockers) as CompassBlocker[], BLOCKER_IDS);

  return { work, seniority, salaryMin, locations, roles, looking, applied, blockers };
}

export function serializeCompassAnswers(answers: CompassAnswers): string {
  const parsed = parseCompassAnswers(answers);
  return JSON.stringify({ v: 1, ...parsed });
}

export function compassAnswersFromParams(params: URLSearchParams): CompassAnswers {
  return parseCompassAnswers({
    work: params.get("work") || "",
    seniority: params.get("seniority") || "",
    salaryMin: params.get("salaryMin") || "",
    locations: params.get("locations") || "",
    roles: params.get("roles") || "",
    looking: params.get("looking") || "",
    applied: params.get("applied") || "",
  });
}

/** One Compass role for a homepage category chip. Automation has no matching title, so it starts the search unset. */
const CATEGORY_ROLE: Record<string, CompassRole> = {
  operations: "operations",
  systems: "business-systems",
  revops: "revops",
  "product-ops": "product-ops",
  "chief-of-staff": "chief-of-staff",
};

export function compassRoleForCategory(slug: string): CompassRole | null {
  return CATEGORY_ROLE[slug] ?? null;
}

export type HomeCompassFilters = {
  query: string;
  location: string;
  category: string;
  workMode: string;
  seniority: string;
  salaryMin: number;
};

/** Homepage search fields that Career Compass already asks for. Unmapped fields stay off the saved search. */
export function compassPatchFromHomeFilters(
  filters: HomeCompassFilters,
): Pick<CompassAnswers, "work" | "seniority" | "salaryMin" | "locations" | "roles"> {
  const work: CompassWork[] = filters.workMode === "Remote" ? ["remote"] : filters.workMode === "Hybrid" ? ["hybrid"] : [];
  const seniority = isExperienceLevel(filters.seniority) ? filters.seniority : null;
  const salaryMin = [...COMPASS_SALARY_BANDS].reverse().find((band) => filters.salaryMin >= band) ?? null;
  const location = filters.location.trim().slice(0, 80);
  const fromCategory = boardCategorySlugs(filters.category)
    .map((slug) => CATEGORY_ROLE[slug])
    .filter((role): role is CompassRole => Boolean(role));
  const query = filters.query.trim();
  const fromQuery = COMPASS_ROLES.filter((role) => role.pattern && query && role.pattern.test(query)).map((role) => role.id);
  return {
    work,
    seniority,
    salaryMin,
    locations: location ? [location] : [],
    roles: unique([...fromCategory, ...fromQuery], ROLE_IDS),
  };
}

export function compassSearchParams(answers: CompassAnswers): URLSearchParams {
  const parsed = parseCompassAnswers(answers);
  const params = new URLSearchParams();
  if (parsed.work.length) params.set("work", parsed.work.join(","));
  if (parsed.seniority) params.set("seniority", parsed.seniority);
  if (parsed.salaryMin) params.set("salaryMin", String(parsed.salaryMin));
  if (parsed.locations.length) params.set("locations", parsed.locations.join(","));
  if (parsed.roles.length) params.set("roles", parsed.roles.join(","));
  return params;
}

export function salaryBandLabel(amount: number): string {
  return `$${Math.round(amount / 1000)}k+`;
}

export function compassPayLine(count: number, salaryMin: number | null): string {
  const safe = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  const listed = safe.toLocaleString("en-US");
  const noun = safe === 1 ? "role" : "roles";
  if (!salaryMin || salaryMin <= 0) {
    if (safe === 0) return "No public roles are on the board.";
    return `${listed} public ${noun} are on the board.`;
  }
  const floor = `$${Math.round(salaryMin / 1000)}k`;
  if (safe === 0) return `No public roles list a starting salary of ${floor} or more.`;
  const verb = safe === 1 ? "lists" : "list";
  return `${listed} public ${noun} ${verb} a starting salary of ${floor} or more.`;
}

export function compassMatchCountLine(count: number): string {
  const safe = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  if (safe === 0) return "No public roles match this search.";
  if (safe === 1) return "1 public role matches.";
  return `${safe.toLocaleString("en-US")} public roles match.`;
}

export function compassMoreLabel(total: number, shown: number): string | null {
  const rest = Math.max(0, Math.floor(total) - Math.max(0, Math.floor(shown)));
  if (rest < 1) return null;
  return `+ ${rest.toLocaleString("en-US")} more`;
}

function seniorityLevels(id: CompassSeniority): readonly ExperienceLevel[] {
  return COMPASS_SENIORITY.find((item) => item.id === id)?.levels || [];
}

function specificRolePattern(id: CompassRole): RegExp | null {
  const role = COMPASS_ROLES.find((item) => item.id === id);
  return role?.pattern || null;
}

export function jobMatchesCompassRole(job: { title?: string | null; category?: string | null }, roleId: CompassRole): boolean {
  if (roleId === "unsure") return true;
  const title = job.title || "";
  if (roleId === "operations") {
    if (resolveCategoryHub(job)?.slug !== "operations") return false;
    return !COMPASS_ROLES.some((role) => role.id !== "operations" && role.id !== "unsure" && role.pattern?.test(title));
  }
  return Boolean(specificRolePattern(roleId)?.test(title));
}

export function compassValueHeadline(blockers: CompassBlocker[]): string {
  const first = blockers[0];
  if (first === "pay") return "See the salary before you apply";
  if (first === "place") return "See where remote roles are open";
  if (first === "scope") return "See what the role involves";
  if (first === "fresh") return "See when a role was added";
  return "Preview your Ops search";
}

/** Live open roles. Same active total as the homepage header. */
export function compassOpenRoleCount(jobs: Parameters<typeof publicBoardHeaderStats>[0]): number {
  return publicBoardHeaderStats(jobs).active;
}

export function compassOpenRoleLine(jobs: Parameters<typeof publicBoardHeaderStats>[0]): string {
  const open = compassOpenRoleCount(jobs);
  return open === 1 ? "from 1 open role" : `from ${open.toLocaleString("en-US")} open roles`;
}

function compassName(name: string): string {
  const who = name.trim();
  if (!who || who.includes("@")) return "";
  return who;
}

/** Given name for a greeting. An email address is never used as a name. */
export function compassGivenName(name: string): string {
  return compassName(name).split(/\s+/)[0] || "";
}

export function compassApplyHeadline(name: string): string {
  const who = compassGivenName(name);
  if (!who) return "Ready to apply?";
  return `Ready to apply, ${who}?`;
}

export function compassWelcomeHeadline(name: string): string {
  const who = compassGivenName(name);
  if (!who) return "Congratulations!";
  return `Congratulations, ${who}!`;
}

/** The person's filtered matches. This is not the live board total. */
export function compassPersonMatchLine(name: string, count: number): string {
  const found = Math.max(0, Math.floor(count));
  const shown = found.toLocaleString("en-US");
  const matches = found === 1 ? "1 match" : `${shown} matches`;
  const who = compassGivenName(name);
  if (!who) return `We found ${matches}`;
  return `${who}, we found ${matches}`;
}

/** The whole public board, using the same live counts as the homepage header. */
export function compassBoardOpenLine(jobs: Parameters<typeof publicBoardHeaderStats>[0]): string {
  const stats = publicBoardHeaderStats(jobs);
  const roles = stats.active === 1 ? "1 role" : `${stats.active.toLocaleString("en-US")} roles`;
  const companies = stats.companies === 1 ? "1 company" : `${stats.companies.toLocaleString("en-US")} companies`;
  return `The whole board is open: ${roles} and ${companies} to browse.`;
}

export function jobMatchesCompassFilters(job: Job, answers: CompassAnswers): boolean {
  return jobMatchesBoardListFilters(job, compassBoardFilters(answers));
}

function startingRank(job: Job): number {
  const level = experienceLevelOf(job);
  if (level === "junior") return 0;
  if (level === "mid") return 1;
  return 2;
}

/** Same active public rows, filters, and order as /jobs. */
export function compassMatchJobs(jobs: Job[], answers: CompassAnswers, now = Date.now()): Job[] {
  const parsed = parseCompassAnswers(answers);
  const matched = matchPublicBoard(listingsForViewer(jobs, "guest", now), compassBoardFilters(parsed), now);
  if (!parsed.roles.includes("unsure")) return matched;
  return [...matched].sort((a, b) => startingRank(a) - startingRank(b));
}

export function compassPayCount(jobs: Job[], salaryMin: number | null, now = Date.now()): number {
  const visible = listingsForViewer(jobs, "guest", now).filter((job) => isOnNicheJob(job));
  if (!salaryMin || salaryMin <= 0) return visible.length;
  return visible.filter((job) => salaryMeetsMinimum(job.salary || "", salaryMin, "floor")).length;
}

export type CompassPlace = { label: string; kind: PlaceKind };

/** Named regions and countries, plus cities the board already lists. Other countries stay off this step. */
export function compassPlaces(options: CompassPlace[]): CompassPlace[] {
  const byLabel = new Map(options.map((item) => [item.label.toLowerCase(), item]));
  const named = COMPASS_NAMED_PLACES.map((label) => byLabel.get(label.toLowerCase())).filter((item): item is CompassPlace => Boolean(item));
  const cities = options.filter((item) => item.kind === "city");
  const seen = new Set<string>();
  const out: CompassPlace[] = [];
  for (const item of [...named, ...cities]) {
    const key = item.label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ label: item.label, kind: item.kind });
  }
  return out;
}

export function compassPlacesFromJobs(jobs: Job[], now = Date.now()): CompassPlace[] {
  const visible = listingsForViewer(jobs, "guest", now).filter((job) => isOnNicheJob(job));
  return compassPlaces(locationFilterOptions(visible));
}

/** A choice with only a few live roles shows its count. Empty choices are not offered. */
export const COMPASS_THIN_MAX = 5;

const guestNicheJobs = (jobs: Job[], now: number) =>
  listingsForViewer(jobs, "guest", now).filter((job) => isOnNicheJob(job));

export function compassThinCount(count: number): string {
  const safe = Number.isFinite(count) ? Math.floor(count) : 0;
  return safe > 0 && safe <= COMPASS_THIN_MAX ? String(safe) : "";
}

export function compassWorkCounts(jobs: Job[], now = Date.now()): Record<CompassWork, number> {
  const visible = guestNicheJobs(jobs, now);
  return {
    remote: visible.filter((job) => inferWorkMode(job) === "Remote").length,
    hybrid: visible.filter((job) => inferWorkMode(job) === "Hybrid").length,
  };
}

export function compassSeniorityCounts(jobs: Job[], now = Date.now()): Record<CompassSeniority, number> {
  const visible = guestNicheJobs(jobs, now);
  const counts = {} as Record<CompassSeniority, number>;
  for (const level of COMPASS_SENIORITY) {
    counts[level.id] = visible.filter((job) => experienceLevelOf(job) === level.id).length;
  }
  return counts;
}

export function compassSalaryCounts(jobs: Job[], now = Date.now()): Record<number, number> {
  const visible = guestNicheJobs(jobs, now);
  const counts: Record<number, number> = {};
  for (const band of COMPASS_SALARY_BANDS) {
    counts[band] = visible.filter((job) => salaryMeetsMinimum(job.salary || "", band, "floor")).length;
  }
  return counts;
}

export function compassRoleCounts(jobs: Job[], now = Date.now()): Partial<Record<CompassRole, number>> {
  const visible = guestNicheJobs(jobs, now);
  const counts: Partial<Record<CompassRole, number>> = {};
  for (const role of COMPASS_ROLES) {
    if (role.id === "unsure") continue;
    counts[role.id] = visible.filter((job) => jobMatchesCompassRole(job, role.id)).length;
  }
  return counts;
}

export function compassPlaceChoices(jobs: Job[], now = Date.now()): Array<CompassPlace & { count: number }> {
  const visible = guestNicheJobs(jobs, now);
  return compassPlacesFromJobs(jobs, now)
    .map((place) => ({
      ...place,
      count: visible.filter((job) => jobMatchesLocationQuery(job, place.label)).length,
    }))
    .filter((place) => place.count > 0);
}

export function compassBoardFilters(answers: CompassAnswers): BoardListFilters {
  const parsed = parseCompassAnswers(answers);
  const filters: BoardListFilters = { ...EMPTY_BOARD_FILTERS, tools: [], savedIds: [], salaryMode: "floor" };
  if (parsed.salaryMin) filters.salaryMin = parsed.salaryMin;
  if (parsed.seniority) {
    const levels = seniorityLevels(parsed.seniority);
    if (levels.length === 1) filters.seniority = levels[0];
  }
  if (parsed.work.length) {
    const remote = parsed.work.includes("remote");
    const hybrid = parsed.work.includes("hybrid");
    const workMode: BoardWorkMode = remote && hybrid ? "Remote,Hybrid" : remote ? "Remote" : hybrid ? "Hybrid" : "All";
    if (workMode !== "All") filters.workMode = workMode;
  }
  const places = compassSpecificLocations(parsed.locations);
  if (places.length) filters.location = places.join(BOARD_OR_SPLIT);
  const roles = parsed.roles.filter((role) => role !== "unsure");
  if (roles.length && !parsed.roles.includes("unsure")) {
    const hubs = new Set<CategorySlug>();
    const queries: string[] = [];
    for (const role of roles) {
      const hub = COMPASS_ROLES.find((item) => item.id === role)?.hub;
      if (hub) hubs.add(hub);
      const query = ROLE_QUERY[role];
      if (query) queries.push(query);
    }
    if (hubs.size) filters.category = [...hubs].join(",");
    if (queries.length === roles.length && queries.length) filters.query = queries.join(BOARD_OR_SPLIT);
  }
  return filters;
}

export function compassJobsHref(answers: CompassAnswers): string {
  const params = new URLSearchParams(boardQueryString(compassBoardFilters(answers)));
  params.delete("limit");
  params.delete("skip");
  const qs = params.toString();
  return qs ? `/jobs?${qs}` : "/jobs";
}

/** The filtered board, with this role open the same way a board card opens it. */
export function compassRoleHref(answers: CompassAnswers, jobId: string): string {
  const href = compassJobsHref(answers);
  const id = jobId.trim();
  if (!id) return href;
  const joiner = href.includes("?") ? "&" : "?";
  return `${href}${joiner}jobId=${encodeURIComponent(id)}`;
}

export function fallbackCompassPlaces(): CompassPlace[] {
  return [
    { label: "North America", kind: "region" },
    { label: "United States", kind: "country" },
    { label: "Canada", kind: "country" },
    { label: "United Kingdom", kind: "country" },
  ];
}
