import {
  compassNeighbor,
  compassPatchFromHomeFilters,
  compassRoleForCategory,
  emptyCompassAnswers,
  parseCompassAnswers,
  serializeCompassAnswers,
  type CompassAnswers,
  type CompassStepId,
} from "./compass";
import { readStoredCompassAnswers, writeStoredCompassAnswers } from "./compassStore";
import { CATEGORY_HUBS, CATEGORY_SLUGS, resolveCategoryHub } from "./categories";
import { jobListsUnitedStates } from "./locationFilter";
import { PROFESSION_PAGES } from "./professionPages";
import { remoteRolePageByPath } from "./remoteRolePages";
import { seoSliceBySlug } from "./seoSlicePages";
import { titleHubByPath, titleHubForRemotePath, titleHubForSalarySlug } from "./titleHubPages";
import { unitedStatesMarketPageByPath } from "./unitedStatesMarketPages";
import { shownWorkMode } from "./workMode";
import type { Job } from "../types";

export const SIGNUP_PROMPT_SKIP_KEY = "cp_signup_prompt_skip";
export const SIGNUP_PROMPT_RETURN_KEY = "cp_signup_prompt_return";

export type SignupPromptSource = "home" | "company" | "job" | "salary" | "seo" | "jobs";

export type SignupPromptSkip = {
  work?: boolean;
  seniority?: boolean;
  salary?: boolean;
  location?: boolean;
  role?: boolean;
};

export type SignupPromptEntry = {
  source: SignupPromptSource;
  title: string;
  body: string;
  button: string;
  category?: string;
  location?: string;
  workMode?: string;
  seniority?: string;
  salaryMin?: number;
  query?: string;
  returnTo?: string;
};

const COPY: Record<SignupPromptSource, { title: string; body: string; button: string }> = {
  home: {
    title: "Personalized job offers",
    body: "A short Compass search for Operations roles, with the pay the employer published.",
    button: "Find your dream job",
  },
  company: {
    title: "Similar jobs and companies",
    body: "Compass uses this company page to look for similar Operations roles and employers.",
    button: "Find your dream job",
  },
  job: {
    title: "Create an account to keep this role",
    body: "Register in Compass, then return to this job.",
    button: "Continue",
  },
  salary: {
    title: "Jobs that match this pay",
    body: "Compass starts from the pay on this page and looks for roles at that level.",
    button: "Find your dream job",
  },
  seo: {
    title: "Jobs that match this page",
    body: "Compass starts from the category and place already on this page.",
    button: "Find your dream job",
  },
  jobs: {
    title: "Jobs that match these filters",
    body: "Compass starts from the filters currently on the jobs board.",
    button: "Find your dream job",
  },
};

export function signupPromptCopy(source: SignupPromptSource) {
  return COPY[source];
}

export function signupPromptEntry(partial: Omit<SignupPromptEntry, "title" | "body" | "button"> & Partial<Pick<SignupPromptEntry, "title" | "body" | "button">>): SignupPromptEntry {
  const copy = COPY[partial.source];
  return {
    ...copy,
    ...partial,
    title: partial.title || copy.title,
    body: partial.body || copy.body,
    button: partial.button || copy.button,
  };
}

function categorySlugFromLabel(label: string): string {
  const want = (label || "").trim();
  if (!want) return "";
  const hub = CATEGORY_HUBS.find((item) => item.slug === want || item.label === want);
  return hub?.slug || "";
}

function countryFromJob(job: Pick<Job, "location" | "remotePolicy" | "title" | "description">): string {
  if (jobListsUnitedStates(job)) return "United States";
  const text = `${job.location || ""} ${job.remotePolicy || ""}`;
  if (/\bcanada\b/i.test(text)) return "Canada";
  if (/\bunited kingdom\b|\bUK\b/i.test(text)) return "United Kingdom";
  return "";
}

export function signupPromptFromJob(job: Job, returnTo: string): SignupPromptEntry {
  const hub = resolveCategoryHub(job);
  const work = shownWorkMode(job);
  return signupPromptEntry({
    source: "job",
    category: hub?.slug || "",
    location: countryFromJob(job),
    workMode: work === "Remote" || work === "Hybrid" ? work : "",
    returnTo,
  });
}

export function signupPromptFromCompany(input: {
  jobs: Job[];
  category?: string;
  location?: string;
  workMode?: string;
}): SignupPromptEntry {
  const hubs = Array.from(new Set(input.jobs.map((job) => resolveCategoryHub(job)?.slug).filter(Boolean)));
  const places = Array.from(new Set(input.jobs.map((job) => countryFromJob(job)).filter(Boolean)));
  return signupPromptEntry({
    source: "company",
    category: categorySlugFromLabel(input.category || "") || (hubs.length === 1 ? hubs[0] || "" : ""),
    location: (input.location || (places.length === 1 ? places[0] : "") || "").trim(),
    workMode: input.workMode || "",
  });
}

export function signupPromptFromPath(pathname: string): SignupPromptEntry | null {
  const path = (pathname || "").split("?")[0] || "/";
  if (path === "/" || path === "") return signupPromptEntry({ source: "home" });
  if (path === "/jobs" || path.startsWith("/jobs?")) return signupPromptEntry({ source: "jobs" });
  if (path.startsWith("/jobs/")) return signupPromptEntry({ source: "job", returnTo: path });
  if (path.startsWith("/companies/") && path !== "/companies/") return signupPromptEntry({ source: "company" });
  if (path === "/salary-insights" || path.startsWith("/salary-insights/")) {
    const us = path === "/salary-insights/united-states" || path.startsWith("/salary-insights/united-states/");
    const slug = path.split("/").filter(Boolean).at(-1) || "";
    const hub = slug && slug !== "salary-insights" && slug !== "united-states" ? titleHubForSalarySlug(slug) : null;
    return signupPromptEntry({
      source: "salary",
      category: hub?.hub || "",
      location: us ? "United States" : "",
    });
  }
  const market = unitedStatesMarketPageByPath(path);
  if (market) {
    return signupPromptEntry({
      source: "seo",
      category: market.hub || "",
      location: "United States",
      workMode: market.workMode === "remote" ? "Remote" : "",
    });
  }
  const slug = path.replace(/^\//, "");
  const slice = seoSliceBySlug(slug);
  if (slice) {
    return signupPromptEntry({
      source: "seo",
      location: slice.placeQuery || "",
      workMode: slice.workMode === "remote" ? "Remote" : "",
      salaryMin: slice.salaryMin || 0,
    });
  }
  const hub = titleHubByPath(path) || titleHubForRemotePath(path);
  if (hub) {
    return signupPromptEntry({
      source: "seo",
      category: hub.hub,
      workMode: titleHubForRemotePath(path) ? "Remote" : "",
    });
  }
  const remote = remoteRolePageByPath(path);
  if (remote) {
    return signupPromptEntry({
      source: "seo",
      category: remote.hub,
      workMode: "Remote",
    });
  }
  const profession = PROFESSION_PAGES.find((page) => page.path === path);
  if (profession) {
    return signupPromptEntry({
      source: "seo",
      category: profession.hub,
      workMode: "Remote",
    });
  }
  if (path.startsWith("/categories/")) {
    const category = path.slice("/categories/".length);
    if ((CATEGORY_SLUGS as string[]).includes(category)) {
      return signupPromptEntry({ source: "seo", category });
    }
  }
  if (path.startsWith("/remote-") && path.endsWith("-jobs")) {
    return signupPromptEntry({ source: "seo", workMode: "Remote" });
  }
  return null;
}

export function signupPromptWithFilters(
  base: SignupPromptEntry,
  filters: {
    query?: string;
    location?: string;
    category?: string;
    workMode?: string;
    seniority?: string;
    salaryMin?: number;
  },
): SignupPromptEntry {
  const category = (filters.category || "").trim();
  const workMode = (filters.workMode || "").trim();
  return {
    ...base,
    query: (filters.query || "").trim() || base.query,
    location: (filters.location || "").trim() || base.location,
    category: category && category !== "All Roles" ? categorySlugFromLabel(category) || category : base.category,
    workMode: workMode && workMode !== "All" ? workMode : base.workMode,
    seniority: (filters.seniority || "").trim() && filters.seniority !== "any" ? filters.seniority : base.seniority,
    salaryMin: filters.salaryMin && filters.salaryMin > 0 ? filters.salaryMin : base.salaryMin,
  };
}

export function signupPromptSkip(entry: SignupPromptEntry): SignupPromptSkip {
  return {
    work: Boolean(entry.workMode === "Remote" || entry.workMode === "Hybrid"),
    seniority: Boolean(entry.seniority && entry.seniority !== "any"),
    salary: Boolean(entry.salaryMin && entry.salaryMin > 0),
    location: Boolean((entry.location || "").trim()),
    role: Boolean(entry.category && compassRoleForCategory(entry.category)),
  };
}

export function applySignupPromptPrefill(entry: SignupPromptEntry) {
  if (typeof window === "undefined") return;
  const current = parseCompassAnswers(readStoredCompassAnswers());
  const patch = compassPatchFromHomeFilters({
    query: entry.query || "",
    location: entry.location || "",
    category: entry.category || "",
    workMode: entry.workMode || "",
    seniority: entry.seniority || "",
    salaryMin: entry.salaryMin || 0,
  });
  const next: CompassAnswers = {
    ...emptyCompassAnswers(),
    ...current,
    work: patch.work.length ? patch.work : current.work,
    seniority: patch.seniority ?? current.seniority,
    salaryMin: patch.salaryMin ?? current.salaryMin,
    locations: patch.locations.length ? patch.locations : current.locations,
    roles: patch.roles.length ? patch.roles : current.roles,
  };
  writeStoredCompassAnswers(serializeCompassAnswers(next));
  sessionStorage.setItem(SIGNUP_PROMPT_SKIP_KEY, JSON.stringify(signupPromptSkip(entry)));
  if (entry.returnTo && entry.returnTo.startsWith("/") && !entry.returnTo.startsWith("//")) {
    sessionStorage.setItem(SIGNUP_PROMPT_RETURN_KEY, entry.returnTo);
  } else {
    sessionStorage.removeItem(SIGNUP_PROMPT_RETURN_KEY);
  }
}

export function readSignupPromptSkip(): SignupPromptSkip {
  if (typeof window === "undefined") return {};
  try {
    const raw = sessionStorage.getItem(SIGNUP_PROMPT_SKIP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SignupPromptSkip;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function readSignupPromptReturn(): string {
  if (typeof window === "undefined") return "";
  try {
    const value = sessionStorage.getItem(SIGNUP_PROMPT_RETURN_KEY) || "";
    return value.startsWith("/") && !value.startsWith("//") ? value : "";
  } catch {
    return "";
  }
}

export function clearSignupPromptReturn() {
  try {
    sessionStorage.removeItem(SIGNUP_PROMPT_RETURN_KEY);
  } catch {
    // The next visit can still open matches.
  }
}

export function compassStepIsPrefillSkipped(stepId: CompassStepId, answers: CompassAnswers, skip: SignupPromptSkip): boolean {
  if (stepId === "work") return Boolean(skip.work && answers.work.length);
  if (stepId === "seniority") return Boolean(skip.seniority && answers.seniority);
  if (stepId === "salary" || stepId === "pay") return Boolean(skip.salary && answers.salaryMin);
  if (stepId === "location") return Boolean(skip.location && answers.locations.length);
  if (stepId === "role") return Boolean(skip.role && answers.roles.length);
  return false;
}

export function compassNeighborSkipping(
  id: CompassStepId,
  direction: -1 | 1,
  answers: CompassAnswers,
  skip: SignupPromptSkip,
) {
  let next = compassNeighbor(id, direction);
  while (next && compassStepIsPrefillSkipped(next.id, answers, skip)) {
    next = compassNeighbor(next.id, direction);
  }
  return next;
}
