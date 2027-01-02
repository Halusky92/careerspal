/**
 * Career Compass. Answers stay on this device until an account exists, then
 * the Compass tab on /jobs keeps them. Job counts use the public board.
 */

import type { Job } from "../types";
import {
  BOARD_CATEGORY_OR,
  BOARD_EMPLOYMENT_TYPES,
  BOARD_OR_SPLIT,
  EMPTY_BOARD_FILTERS,
  boardQueryString,
  jobListsAnySelectedTool,
  jobMatchesBoardListFilters,
  jobMatchesEmployment,
  matchPublicBoard,
  normalizeEmploymentList,
  type BoardListFilters,
  type BoardWorkMode,
} from "./boardListQuery";
import { BOARD_TOOL_NAMES, canonicalBoardTool } from "./postingTools";
import { boardCategorySlugs, normalizeBoardCategory, resolveCategoryHub, type CategorySlug } from "./categories";
import { PROFESSION_PAGES } from "./professionPages";
import { EXPERIENCE_LABEL, EXPERIENCE_LEVELS, experienceLevelOf, isExperienceLevel, type ExperienceLevel } from "./experienceLevel";
import { isOnNicheJob } from "./nicheScope";
import { COMPASS_AUTH_LANDING } from "./authHandoff";
import { publicBoardHeaderStats } from "./boardStrip";
import { listingsForViewer } from "./listingWindow";
import { locationFacet, onboardLocationFacet } from "./locationFilter";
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
  "Every live role is on the board. A free account saves one search.";
export const COMPASS_PAY_HEADING = "Know the salary before you apply.";
export const COMPASS_PAY_BODY =
  "Every role on CareersPal includes salary information, so you can focus on opportunities that meet your expectations.";
export const COMPASS_TITLES_HEADING = "Different titles. More opportunities.";
export const COMPASS_TITLES_BODY =
  "Companies use different titles for similar Operations roles. CareersPal helps you discover relevant opportunities beyond your usual search terms.";
export const COMPASS_VALUE_HEADING = "Let CareersPal search for you.";
export const COMPASS_VALUE_SUBTITLE = "Your job search doesn't have to be a full-time job.";
export const COMPASS_VALUE_PROCESS = [
  { id: "discover", label: "Discover" },
  { id: "verify", label: "Verify" },
  { id: "match", label: "Match" },
] as const;
export const COMPASS_VALUE_POINTS = [
  { title: "Company monitoring", text: "Discover new roles directly from company career pages." },
  { title: "Salary transparency", text: "Know what a role pays before you apply." },
  { title: "Matching job alerts", text: "Stay ahead of new openings with Premium." },
] as const;
export const COMPASS_FINDING_HEADING = "Finding opportunities that fit you...";
export const COMPASS_BOARD_HEADING = "What makes your job search frustrating?";
export const COMPASS_BOARD_HINT = "Select what applies to you.";
export const COMPASS_MATCHES_READY =
  "Your search is ready. Let CareersPal notify you when new matching roles become available.";
export const COMPASS_PREMIUM_HEADING = "Stop searching. Start discovering.";
export const COMPASS_PREMIUM_BODY = "Keep discovering opportunities that match your career goals.";
export const COMPASS_PREMIUM_BENEFITS = [
  "Instant matching job alerts",
  "Unlimited company tracking",
  "Instant company alerts",
  "Direct application links",
] as const;
export const COMPASS_FETCH_MAX = 50;
/** Role cards on the matches step. The rest stay on the filtered board. */
export const COMPASS_MATCH_CARDS = 4;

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

/**
 * Title families already on CareersPal. Profession pages supply the pattern
 * when the family has one. The rest use the same wording as the Compass roles.
 */
export type CompassTitle = {
  id: string;
  label: string;
  queries: readonly string[];
  pattern: RegExp;
  hub: CategorySlug;
};

function professionPattern(slug: string): RegExp {
  const pattern = PROFESSION_PAGES.find((item) => item.slug === slug)?.titlePattern;
  if (!pattern) throw new Error(`Missing profession page ${slug}`);
  return pattern;
}

export const COMPASS_TITLES: readonly CompassTitle[] = [
  { id: "revenue-operations", label: "Revenue Operations", queries: ["revenue operations", "revops"], pattern: professionPattern("revenue-operations"), hub: "revops" },
  { id: "sales-operations", label: "Sales Operations", queries: ["sales operations", "sales ops"], pattern: professionPattern("sales-operations"), hub: "revops" },
  { id: "marketing-operations", label: "Marketing Operations", queries: ["marketing operations", "marketing ops"], pattern: professionPattern("marketing-operations"), hub: "revops" },
  { id: "deal-desk", label: "Deal Desk", queries: ["deal desk"], pattern: professionPattern("deal-desk"), hub: "revops" },
  { id: "gtm-operations", label: "GTM Operations", queries: ["gtm operations", "gtm ops", "go-to-market operations"], pattern: professionPattern("gtm-operations"), hub: "revops" },
  { id: "customer-operations", label: "Customer Operations", queries: ["customer operations", "customer success operations", "cs ops"], pattern: professionPattern("customer-operations"), hub: "revops" },
  { id: "business-systems", label: "Business Systems", queries: ["business systems"], pattern: professionPattern("business-systems"), hub: "systems" },
  { id: "systems-analyst", label: "Systems Analyst", queries: ["systems analyst", "systems architect"], pattern: /\b(systems analyst|systems architect)\b/i, hub: "systems" },
  { id: "business-operations", label: "Business Operations", queries: ["business operations", "bizops", "biz ops", "business ops"], pattern: /\b(bizops|biz ops|business ops|business operations)\b/i, hub: "operations" },
  { id: "strategy-and-operations", label: "Strategy and Operations", queries: ["strategy and operations", "strategy & operations", "strategy operations"], pattern: professionPattern("strategy-and-operations"), hub: "operations" },
  { id: "partner-operations", label: "Partner Operations", queries: ["partner operations"], pattern: professionPattern("partner-operations"), hub: "operations" },
  { id: "product-operations", label: "Product Operations", queries: ["product operations", "product ops"], pattern: /\b(product ops|product operations)\b/i, hub: "product-ops" },
  { id: "workflow-automation", label: "Workflow Automation", queries: ["workflow automation", "internal tools"], pattern: /\b(workflow automation|internal tools)\b/i, hub: "automation" },
  { id: "chief-of-staff", label: "Chief of Staff", queries: ["chief of staff"], pattern: /\bchief of staff\b/i, hub: "chief-of-staff" },
];

/** Phrases for the role the person picked. Operations is the whole category, so it has none. */
const ROLE_PHRASES: Partial<Record<CompassRole, readonly string[]>> = {
  revops: ["revenue operations", "revops"],
  "sales-ops": ["sales operations", "sales ops"],
  "marketing-ops": ["marketing operations", "marketing ops"],
  "deal-desk": ["deal desk"],
  "product-ops": ["product operations", "product ops"],
  bizops: ["business operations", "bizops", "biz ops", "business ops"],
  "business-systems": ["business systems", "systems analyst", "systems architect"],
  automation: ["workflow automation", "internal tools", "automation engineer", "automation specialist", "automation manager", "automation lead", "automation ops"],
  "chief-of-staff": ["chief of staff"],
  "strategy-and-operations": ["strategy and operations", "strategy & operations", "strategy operations"],
};

/** Other names for the same work. Each list is a family already used on the board. */
const ROLE_ALSO: Record<CompassRole, readonly string[]> = {
  revops: ["deal-desk", "gtm-operations", "sales-operations", "business-systems", "marketing-operations", "customer-operations"],
  "sales-ops": ["revenue-operations", "deal-desk", "gtm-operations", "business-systems", "marketing-operations", "customer-operations"],
  "marketing-ops": ["revenue-operations", "gtm-operations", "sales-operations", "customer-operations", "deal-desk", "business-systems"],
  "deal-desk": ["revenue-operations", "sales-operations", "gtm-operations", "business-systems", "marketing-operations", "customer-operations"],
  "business-systems": ["workflow-automation", "revenue-operations", "gtm-operations", "sales-operations", "deal-desk", "product-operations"],
  operations: ["revenue-operations", "product-operations", "deal-desk", "gtm-operations", "business-systems", "workflow-automation"],
  bizops: ["strategy-and-operations", "partner-operations", "product-operations", "revenue-operations", "gtm-operations", "deal-desk"],
  "product-ops": ["business-operations", "revenue-operations", "gtm-operations", "strategy-and-operations", "workflow-automation", "business-systems"],
  "strategy-and-operations": ["business-operations", "partner-operations", "revenue-operations", "product-operations", "gtm-operations", "deal-desk"],
  automation: ["business-systems", "systems-analyst", "marketing-operations", "revenue-operations", "gtm-operations", "product-operations"],
  "chief-of-staff": ["strategy-and-operations", "business-operations", "revenue-operations", "product-operations", "partner-operations", "gtm-operations"],
  unsure: [],
};

/** A title that is the role they picked, not another name for it. */
const ROLE_SELF: Partial<Record<CompassRole, readonly string[]>> = {
  revops: ["revenue-operations"],
  "sales-ops": ["sales-operations"],
  "marketing-ops": ["marketing-operations"],
  "deal-desk": ["deal-desk"],
  "product-ops": ["product-operations"],
  bizops: ["business-operations"],
  "business-systems": ["business-systems", "systems-analyst"],
  automation: ["workflow-automation"],
  "chief-of-staff": ["chief-of-staff"],
  "strategy-and-operations": ["strategy-and-operations"],
};

const TITLE_BY_ID = new Map(COMPASS_TITLES.map((item) => [item.id, item]));

/** Other titles for the roles they picked, in checkbox order. The picked name is left out. */
export function compassTitlesForRoles(roles: readonly CompassRole[]): CompassTitle[] {
  const self = new Set(roles.flatMap((role) => ROLE_SELF[role] || []));
  const ids: string[] = [];
  for (const role of roles) {
    if (role === "unsure") continue;
    for (const id of ROLE_ALSO[role] || []) {
      if (self.has(id) || ids.includes(id)) continue;
      ids.push(id);
    }
  }
  return ids.map((id) => TITLE_BY_ID.get(id)).filter((item): item is CompassTitle => Boolean(item));
}

/** Checked title ids. A missing list means every offered title, which is the default. */
export function compassCheckedTitleIds(answers: CompassAnswers): string[] {
  const offered = compassTitlesForRoles(answers.roles).map((item) => item.id);
  if (answers.titles == null) return offered;
  return offered.filter((id) => answers.titles!.includes(id));
}

/** Keep a title they turned off, and turn on titles that belong to a role they just added. */
export function compassTitlesAfterRoleChange(previous: CompassAnswers, roles: readonly CompassRole[]): string[] {
  const nextOffered = compassTitlesForRoles(roles).map((item) => item.id);
  const prevOffered = compassTitlesForRoles(previous.roles).map((item) => item.id);
  const prevChecked = previous.titles == null ? prevOffered : previous.titles.filter((id) => prevOffered.includes(id));
  const kept = prevChecked.filter((id) => nextOffered.includes(id));
  const added = nextOffered.filter((id) => !prevOffered.includes(id));
  return [...kept, ...added];
}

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
  { id: "irrelevant", label: "Too many irrelevant job listings", icon: "eye-off" },
  { id: "pay", label: "Salaries are rarely disclosed", icon: "wallet" },
  { id: "time", label: "Spending hours searching for jobs", icon: "clock" },
  { id: "ops", label: "Difficulty finding relevant Ops roles", icon: "search-x" },
  { id: "fresh", label: "Missing new opportunities", icon: "bell-off" },
] as const;

export type CompassBlocker = (typeof COMPASS_BLOCKERS)[number]["id"];

/** Choosing this, skipping, or leaving location empty means every location. */
export const COMPASS_EVERYWHERE = "Everywhere";

export function compassSpecificLocations(locations: string[]): string[] {
  return locations.filter((label) => label !== COMPASS_EVERYWHERE);
}

/** Same six employment labels as the jobs board. Unknown is not a choice. */
export const COMPASS_EMPLOYMENT = BOARD_EMPLOYMENT_TYPES;

/** Stored for a later phase. Phase one does not filter on these. */
export const COMPASS_DUTIES = [
  "forecast",
  "crm-hygiene",
  "enablement",
  "tooling",
  "process-design",
  "stakeholder-writing",
  "reporting",
] as const;

export const COMPASS_SKILLS = [
  "process-design",
  "stakeholder-spec",
  "forecast",
  "enablement",
  "data-hygiene",
  "sql",
] as const;

export const COMPASS_WORK_NATURE = ["strategic", "managerial", "technical", "operational"] as const;

export const COMPASS_OWNERSHIP = ["owns-function", "owns-process", "executes", "supports"] as const;

export type CompassDuty = (typeof COMPASS_DUTIES)[number];
export type CompassSkill = (typeof COMPASS_SKILLS)[number];
export type CompassWorkNature = (typeof COMPASS_WORK_NATURE)[number];
export type CompassOwnership = (typeof COMPASS_OWNERSHIP)[number];

export type CompassAnswers = {
  work: CompassWork[];
  seniority: CompassSeniority | null;
  salaryMin: CompassSalary | null;
  locations: string[];
  roles: CompassRole[];
  /** Other titles left on. Absent means they have not been saved, so every offered title stays on. */
  titles?: string[];
  looking: CompassLooking | null;
  applied: CompassApplied | null;
  blockers: CompassBlocker[];
  /** Canonical tool names. Empty leaves today's results unchanged. At most eight. */
  tools: string[];
  /** Employment types from the listing. Empty leaves today's results unchanged. */
  employment: string[];
  /** Reserved. Stored and ignored by the filter until a later phase. */
  duties: CompassDuty[];
  skills: CompassSkill[];
  workNature: CompassWorkNature[];
  ownership: CompassOwnership[];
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
  | "finding"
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
    description: "We search company career pages daily and carefully filter opportunities, so you can focus on the roles that matter.",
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
    title: COMPASS_PAY_HEADING,
    description: COMPASS_PAY_BODY,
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
    title: COMPASS_BOARD_HEADING,
    description: COMPASS_BOARD_HINT,
    next: "Continue",
    skip: true,
  },
  {
    id: "value",
    path: "/onboard/value",
    phase: 2,
    dotted: true,
    title: COMPASS_VALUE_HEADING,
    description: COMPASS_VALUE_SUBTITLE,
    next: "Continue",
    skip: false,
  },
  {
    id: "finding",
    path: "/onboard/finding",
    phase: 2,
    dotted: true,
    title: COMPASS_FINDING_HEADING,
    description: "CareersPal is matching the preferences saved on this device.",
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
    title: "Let CareersPal search for you.",
    description: `Every live role is on the board. You buy Premium for ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month or ${formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year. Instant alerts from saved filters go out until the membership ends. Apply is on the company site. With an upgrade, Apply opens.`,
    next: "Continue",
    skip: false,
  },
  {
    id: "premium",
    path: "/onboard/premium",
    phase: 2,
    dotted: true,
    title: COMPASS_PREMIUM_HEADING,
    description: COMPASS_PREMIUM_BODY,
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
const TITLE_IDS = new Set<string>(COMPASS_TITLES.map((item) => item.id));
const LOOKING_IDS = new Set<string>(COMPASS_LOOKING.map((item) => item.id));
const APPLIED_IDS = new Set<string>(COMPASS_APPLIED.map((item) => item.id));
const BLOCKER_IDS = new Set<string>(COMPASS_BLOCKERS.map((item) => item.id));
const SALARY_IDS = new Set<number>(COMPASS_SALARY_BANDS);
const DUTY_IDS = new Set<string>(COMPASS_DUTIES);
const SKILL_IDS = new Set<string>(COMPASS_SKILLS);
const WORK_NATURE_IDS = new Set<string>(COMPASS_WORK_NATURE);
const OWNERSHIP_IDS = new Set<string>(COMPASS_OWNERSHIP);
const TOOL_NAMES = new Set<string>(BOARD_TOOL_NAMES);
const TOOL_CAP = 8;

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
    tools: [],
    employment: [],
    duties: [],
    skills: [],
    workNature: [],
    ownership: [],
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
  const tools = parseCompassTools(record.tools);
  const employment = normalizeEmploymentList(asIdList(record.employment));
  const duties = unique(asIdList(record.duties) as CompassDuty[], DUTY_IDS);
  const skills = unique(asIdList(record.skills) as CompassSkill[], SKILL_IDS);
  const workNature = unique(asIdList(record.workNature) as CompassWorkNature[], WORK_NATURE_IDS);
  const ownership = unique(asIdList(record.ownership) as CompassOwnership[], OWNERSHIP_IDS);
  const parsed: CompassAnswers = {
    work,
    seniority,
    salaryMin,
    locations,
    roles,
    looking,
    applied,
    blockers,
    tools,
    employment,
    duties,
    skills,
    workNature,
    ownership,
  };
  if ("titles" in record && record.titles != null) parsed.titles = unique(asIdList(record.titles), TITLE_IDS).slice(0, 24);
  return parsed;
}

function parseCompassTools(value: unknown): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of asIdList(value)) {
    const name = canonicalBoardTool(raw);
    if (!TOOL_NAMES.has(name) || seen.has(name.toLowerCase()) || out.length >= TOOL_CAP) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out;
}

export function serializeCompassAnswers(answers: unknown): string {
  const parsed = parseCompassAnswers(answers);
  return JSON.stringify({ v: 2, ...parsed });
}

export function compassAnswersFromParams(params: URLSearchParams): CompassAnswers {
  const raw: Record<string, unknown> = {
    work: params.get("work") || "",
    seniority: params.get("seniority") || "",
    salaryMin: params.get("salaryMin") || "",
    locations: params.get("locations") || "",
    roles: params.get("roles") || "",
    looking: params.get("looking") || "",
    applied: params.get("applied") || "",
    tools: params.get("tools") || "",
    employment: params.get("employment") || "",
  };
  if (params.has("titles")) raw.titles = params.get("titles") || "";
  return parseCompassAnswers(raw);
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

export function compassSearchParams(answers: unknown): URLSearchParams {
  const parsed = parseCompassAnswers(answers);
  const params = new URLSearchParams();
  if (parsed.work.length) params.set("work", parsed.work.join(","));
  if (parsed.seniority) params.set("seniority", parsed.seniority);
  if (parsed.salaryMin) params.set("salaryMin", String(parsed.salaryMin));
  if (parsed.locations.length) params.set("locations", parsed.locations.join(","));
  if (parsed.roles.length) params.set("roles", parsed.roles.join(","));
  if (parsed.titles) params.set("titles", parsed.titles.join(","));
  if (parsed.tools.length) params.set("tools", parsed.tools.join(","));
  if (parsed.employment.length) params.set("employment", parsed.employment.join(","));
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

/** Matches preview remainder. Hidden when every match is already on screen. */
export function compassMatchesMoreLine(total: number, shown: number): string | null {
  const rest = Math.max(0, Math.floor(total) - Math.max(0, Math.floor(shown)));
  if (rest < 1) return null;
  if (rest === 1) return "+ 1 more matching role";
  return `+ ${rest.toLocaleString("en-US")} more matching roles`;
}

export function compassMatchesHeading(name: string): string {
  const who = compassGivenName(name);
  if (!who) return "Your next opportunity is closer.";
  return `${who}, your next opportunity is closer.`;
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

export function compassValueHeadline(blockers: CompassBlocker[] = []): string {
  void blockers;
  return COMPASS_VALUE_HEADING;
}

/** Benefit lines stay truthful. Frustration answers only swap a fitting line. */
export function compassValueBenefits(blockers: CompassBlocker[] = []): Array<{ title: string; text: string }> {
  const monitoring =
    blockers.includes("ops") || blockers.includes("irrelevant")
      ? "Focus on relevant Operations roles."
      : blockers.includes("time")
        ? "Spend less time searching company career pages."
        : COMPASS_VALUE_POINTS[0].text;
  const salary = COMPASS_VALUE_POINTS[1].text;
  const alerts =
    blockers.includes("fresh") && !blockers.includes("pay")
      ? "See new openings without checking every career page."
      : COMPASS_VALUE_POINTS[2].text;
  return [
    { title: COMPASS_VALUE_POINTS[0].title, text: monitoring },
    { title: COMPASS_VALUE_POINTS[1].title, text: salary },
    { title: COMPASS_VALUE_POINTS[2].title, text: alerts },
  ];
}

/** One line from the frustration answers. Empty when nothing was selected. */
export function compassValuePersonalLine(blockers: CompassBlocker[] = []): string | null {
  if (blockers.includes("pay")) return "Know what a role pays before you apply.";
  if (blockers.includes("fresh")) return "See new openings without checking every career page.";
  if (blockers.includes("ops") || blockers.includes("irrelevant")) return "Focus on relevant Operations roles.";
  if (blockers.includes("time")) return "Spend less time searching company career pages.";
  return null;
}

export function compassAccountCatalogLine(activeRoles: number): string {
  const count = Math.max(0, Math.floor(activeRoles));
  if (count === 1) return "Matching your preferences from 1 active role.";
  return `Matching your preferences from ${count.toLocaleString("en-US")} active roles.`;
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

export function compassApplyHeadline(): string {
  return "Let CareersPal search for you.";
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
  if (!who) return `We found ${matches}.`;
  return `${who}, we found ${matches}.`;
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
export function compassMatchJobs(jobs: Job[], answers: unknown, now = Date.now()): Job[] {
  const parsed = parseCompassAnswers(answers);
  const matched = matchPublicBoard(listingsForViewer(jobs, "guest", now), compassBoardFilters(parsed), now);
  if (!parsed.roles.includes("unsure")) return matched;
  return [...matched].sort((a, b) => startingRank(a) - startingRank(b));
}

export function compassRefineLine(count: number): string {
  const safe = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (safe === 1) return "1 role still matches.";
  return `${safe.toLocaleString("en-US")} roles still match.`;
}

/** Tool rows ignore the tool axis and keep employment and the earlier filters. */
export function compassToolRowCounts(jobs: Job[], answers: CompassAnswers, now = Date.now()): Record<string, number> {
  const relaxed = compassMatchJobs(jobs, { ...parseCompassAnswers(answers), tools: [] }, now);
  const counts: Record<string, number> = {};
  for (const name of BOARD_TOOL_NAMES) {
    counts[name] = relaxed.filter((job) => jobListsAnySelectedTool(job, [name])).length;
  }
  return counts;
}

/** Employment rows ignore the employment axis and keep tools and the earlier filters. */
export function compassEmploymentRowCounts(jobs: Job[], answers: CompassAnswers, now = Date.now()): Record<string, number> {
  const relaxed = compassMatchJobs(jobs, { ...parseCompassAnswers(answers), employment: [] }, now);
  const counts: Record<string, number> = {};
  for (const type of COMPASS_EMPLOYMENT) {
    counts[type] = relaxed.filter((job) => jobMatchesEmployment(job, [type])).length;
  }
  return counts;
}

/** Same salary floor as Compass results: published starting pay at or above the chosen minimum. */
export function compassPayCount(jobs: Job[], salaryMin: number | null, now = Date.now()): number {
  const answers = emptyCompassAnswers();
  const parsed = parseCompassAnswers({ salaryMin });
  if (parsed.salaryMin) answers.salaryMin = parsed.salaryMin;
  return compassMatchJobs(jobs, answers, now).length;
}

export type CompassPlace = {
  label: string;
  kind: PlaceKind;
  id?: string;
  country?: string;
  state?: string;
};

/** Keep the Jobs location-filter order. Duplicate labels collapse to the first row. */
export function compassPlaces(options: CompassPlace[]): CompassPlace[] {
  const seen = new Set<string>();
  const out: CompassPlace[] = [];
  for (const item of options) {
    const key = item.label.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ label: item.label, kind: item.kind });
  }
  return out;
}

/** Visible onboard name. A shared city name adds the state, or the country when the state is missing. */
export function compassPlaceChoiceLabel(place: CompassPlace, places: CompassPlace[]): string {
  if (place.kind !== "city") return place.label;
  const twins = places.filter((item) => item.kind === "city" && item.label.toLowerCase() === place.label.toLowerCase());
  if (twins.length < 2) return place.label;
  const states = new Set(twins.map((item) => (item.state || "").trim()).filter(Boolean));
  if (place.state && states.size === twins.length) return `${place.label}, ${place.state}`;
  if (place.country) return `${place.label}, ${place.country}`;
  if (place.state) return `${place.label}, ${place.state}`;
  return place.label;
}

/** Stored onboard value. Unique names stay unchanged so existing matches keep working. */
export function compassPlaceChoiceValue(place: CompassPlace, places: CompassPlace[]): string {
  return compassPlaceChoiceLabel(place, places);
}

/** Guest jobs that feed the Jobs location menu when no other filter is set. */
function jobsForLocationMenu(jobs: Job[], now: number): Job[] {
  return listingsForViewer(jobs, "guest", now).filter((job) => jobMatchesBoardListFilters(job, EMPTY_BOARD_FILTERS, now));
}

/** Same labels and order as the Jobs location filter. */
export function compassPlacesFromJobs(jobs: Job[], now = Date.now()): CompassPlace[] {
  return compassPlaces(locationFacet(jobsForLocationMenu(jobs, now)).options);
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
  const counts: Record<number, number> = {};
  for (const band of COMPASS_SALARY_BANDS) {
    counts[band] = compassPayCount(jobs, band, now);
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

type CompassPlaceChoice = CompassPlace & { count: number; value: string };

let cachedPlaceChoices: { jobs: Job[]; places: CompassPlaceChoice[] } | null = null;

/** Place choices already built for this catalog, if Continue can reuse them. */
export function peekCompassPlaceChoices(jobs: Job[]): CompassPlaceChoice[] | null {
  if (cachedPlaceChoices && cachedPlaceChoices.jobs === jobs) return cachedPlaceChoices.places;
  return null;
}

export function compassPlaceChoices(jobs: Job[], now = Date.now()): CompassPlaceChoice[] {
  const cached = peekCompassPlaceChoices(jobs);
  if (cached) return cached;
  const options = onboardLocationFacet(jobsForLocationMenu(jobs, now));
  const places: Array<CompassPlace & { count: number }> = options.map((place) => ({
    id: place.id,
    label: place.label,
    kind: place.kind,
    country: place.country,
    state: place.state,
    count: place.count,
  }));
  const choices = places.map((place) => ({
    ...place,
    label: compassPlaceChoiceLabel(place, places),
    value: compassPlaceChoiceValue(place, places),
  }));
  cachedPlaceChoices = { jobs, places: choices };
  return choices;
}

export function compassBoardFilters(answers: unknown): BoardListFilters {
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
  if (parsed.tools.length) {
    filters.tools = parsed.tools;
    filters.toolsMatch = "any";
  }
  if (parsed.employment.length === 1) {
    filters.type = parsed.employment[0];
    filters.employment = [];
  } else if (parsed.employment.length >= 2) {
    filters.type = "All";
    filters.employment = parsed.employment;
  }
  const roles = parsed.roles.filter((role) => role !== "unsure");
  if (roles.length && !parsed.roles.includes("unsure")) {
    if (parsed.titles == null) {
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
    } else {
      const chosen = new Set(parsed.titles);
      const phrases: string[] = [];
      const hubs = new Set<CategorySlug>();
      const roleWide = roles.includes("operations");
      const pushPhrase = (phrase: string) => {
        if (!phrases.some((item) => item.toLowerCase() === phrase.toLowerCase())) phrases.push(phrase);
      };
      for (const role of roles) {
        const hub = COMPASS_ROLES.find((item) => item.id === role)?.hub;
        if (hub && (roleWide ? role === "operations" : true)) hubs.add(hub);
        for (const phrase of ROLE_PHRASES[role] || []) pushPhrase(phrase);
      }
      for (const title of compassTitlesForRoles(roles)) {
        if (!chosen.has(title.id)) continue;
        for (const phrase of title.queries) pushPhrase(phrase);
        if (!roleWide) hubs.add(title.hub);
      }
      if (roleWide) phrases.unshift(BOARD_CATEGORY_OR);
      if (hubs.size) filters.category = normalizeBoardCategory([...hubs].join(","));
      if (phrases.length) filters.query = phrases.join(BOARD_OR_SPLIT);
    }
  }
  return filters;
}

/** One line when the company uses another saved name. The role they picked stays unlabeled. */
export function compassCompanyCallsLine(
  job: { title?: string | null; category?: string | null },
  answers: CompassAnswers,
): string {
  const roles = answers.roles.filter((role) => role !== "unsure");
  if (roles.length === 0) return "";
  if (roles.some((role) => jobMatchesCompassRole(job, role))) return "";
  const checked = new Set(compassCheckedTitleIds(answers));
  for (const title of compassTitlesForRoles(roles)) {
    if (!checked.has(title.id)) continue;
    if (title.pattern.test(job.title || "")) return `The company calls this ${title.label}.`;
  }
  return "";
}

export function compassJobsHref(answers: unknown): string {
  const params = new URLSearchParams(boardQueryString(compassBoardFilters(answers)));
  params.delete("limit");
  params.delete("skip");
  params.set("tab", "compass");
  const qs = params.toString();
  return `/jobs?${qs}`;
}

/** The filtered board, with this role open the same way a board card opens it. */
export function compassRoleHref(answers: unknown, jobId: string): string {
  const href = compassJobsHref(answers);
  const id = jobId.trim();
  if (!id) return href;
  const joiner = href.includes("?") ? "&" : "?";
  return `${href}${joiner}jobId=${encodeURIComponent(id)}`;
}
