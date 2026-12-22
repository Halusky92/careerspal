import { SALARY_ROLE_MIN } from "./salaryBoardSummary";
import { unitedStatesSalaryRoleKeepsLive } from "./seoAvailability";

/** US salary role pages approved only when the US list is materially smaller than the global page. */
export const UNITED_STATES_SALARY_ROLE_SLUGS = [
  "product-operations-manager",
  "revenue-operations-analyst",
] as const;

export type UnitedStatesSalaryRoleSlug = (typeof UNITED_STATES_SALARY_ROLE_SLUGS)[number];

export const UNITED_STATES_SALARY_UNIQUE_MIN = 3;

export function isUnitedStatesSalaryRoleSlug(slug: string): slug is UnitedStatesSalaryRoleSlug {
  return (UNITED_STATES_SALARY_ROLE_SLUGS as readonly string[]).includes(slug);
}

/** A US salary role ships only with three USD listings, and only when at least three sit outside the US list. */
export function unitedStatesSalaryRoleIsDistinct(globalCount: number, usCount: number): boolean {
  return usCount >= SALARY_ROLE_MIN && globalCount - usCount >= UNITED_STATES_SALARY_UNIQUE_MIN;
}

export function unitedStatesSalaryRoleStaysLive(slug: string, globalCount: number, usCount: number): boolean {
  return unitedStatesSalaryRoleKeepsLive(slug, globalCount, usCount, SALARY_ROLE_MIN, UNITED_STATES_SALARY_UNIQUE_MIN);
}
