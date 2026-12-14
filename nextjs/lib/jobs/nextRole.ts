import type { BoardTier } from "../boardAccess";
import { resolveCategoryHub, type CategorySlug } from "../categories";
import { listedAtMs, viewerCanSeeListing } from "../listingWindow";
import { isOnNicheJob } from "../nicheScope";

/**
 * Other roles to open from a job page.
 * Same category first, then a nearby category, then any other public niche role.
 * Guests and free accounts only receive roles that are already public.
 */

/** A job page shows a few similar roles, not a single next card. */
export const SIMILAR_ROLE_LIMIT = 4;

export type NextRoleCandidate = {
  id: string;
  title?: string | null;
  category?: string | null;
  company?: string | null;
  companyId?: string | null;
  status?: string | null;
  origin?: string | null;
  publishedAt?: string | null;
  published_at?: string | null;
  createdAt?: string | null;
  created_at?: string | null;
  timestamp?: number | null;
  description?: string | null;
};

const CLOSE_HUBS: Record<CategorySlug, readonly CategorySlug[]> = {
  operations: ["revops", "product-ops", "chief-of-staff"],
  revops: ["operations", "product-ops"],
  "product-ops": ["operations", "revops"],
  "chief-of-staff": ["operations"],
  systems: ["automation", "operations"],
  automation: ["systems", "operations"],
};

function hubDistance(current: NextRoleCandidate, candidate: NextRoleCandidate): number {
  const from = resolveCategoryHub(current)?.slug;
  const to = resolveCategoryHub(candidate)?.slug;
  if (from && to && from === to) return 0;
  if (from && to && CLOSE_HUBS[from].includes(to)) return 1;
  return 2;
}

function sameEmployer(current: NextRoleCandidate, candidate: NextRoleCandidate): boolean {
  const left = (current.company || "").trim().toLowerCase();
  const right = (candidate.company || "").trim().toLowerCase();
  if (left && right && left === right) return true;
  return Boolean(current.companyId && candidate.companyId && current.companyId === candidate.companyId);
}

function isPublishedNicheRole(job: NextRoleCandidate): boolean {
  if (!job.id) return false;
  if ((job.status || "").trim() !== "published") return false;
  return isOnNicheJob(job);
}

function rankVisibleRoles<T extends NextRoleCandidate>(
  current: T,
  candidates: readonly T[],
  tier: BoardTier | null | undefined,
  now: number,
): T[] {
  const eligible = candidates.filter((job) => {
    if (job.id === current.id) return false;
    if (!isPublishedNicheRole(job)) return false;
    return viewerCanSeeListing(job, tier, now);
  });
  eligible.sort((a, b) => {
    const distance = hubDistance(current, a) - hubDistance(current, b);
    if (distance !== 0) return distance;
    const employer = Number(sameEmployer(current, a)) - Number(sameEmployer(current, b));
    if (employer !== 0) return employer;
    const recent = (listedAtMs(b) ?? 0) - (listedAtMs(a) ?? 0);
    if (recent !== 0) return recent;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return eligible;
}

/** Similar public roles for this viewer. Premium-window roles stay off the guest list. */
export function pickSimilarRoles<T extends NextRoleCandidate>(
  current: T,
  candidates: readonly T[],
  tier: BoardTier | null | undefined,
  limit = SIMILAR_ROLE_LIMIT,
  now = Date.now(),
): T[] {
  const count = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : SIMILAR_ROLE_LIMIT;
  return rankVisibleRoles(current, candidates, tier, now).slice(0, count);
}

/** The single next role for this viewer. Null when no other visible role exists. */
export function pickNextRole<T extends NextRoleCandidate>(
  current: T,
  candidates: readonly T[],
  tier: BoardTier | null | undefined,
  now = Date.now(),
): T | null {
  return pickSimilarRoles(current, candidates, tier, 1, now)[0] ?? null;
}
