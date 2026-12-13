import { resolveCategoryHub, type CategorySlug } from "./categories";

/** A company already on the public board. Callers pass real rows; this does not invent any. */
export type HiringCompany = {
  id: string;
  name: string;
  slug: string;
  liveRoles: number;
  hubs: readonly CategorySlug[];
};

const DEFAULT_LIMIT = 3;

/**
 * Other companies hiring in this company's main segment.
 * The segment is the category hub with the most of this company's public roles.
 * A company with no public role, or in a different segment, is left out.
 */
export function pickRelatedCompanies<T extends HiringCompany>(
  current: { slug?: string | null; name?: string | null },
  jobs: Array<{ title?: string | null; category?: string | null }>,
  companies: readonly T[],
  limit = DEFAULT_LIMIT,
): { hub: CategorySlug | null; companies: T[] } {
  const counts = new Map<CategorySlug, number>();
  for (const job of jobs) {
    const hub = resolveCategoryHub(job)?.slug;
    if (!hub) continue;
    counts.set(hub, (counts.get(hub) || 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const hub = ranked[0]?.[0] ?? null;
  if (!hub) return { hub: null, companies: [] };

  const take = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : DEFAULT_LIMIT;
  const slug = (current.slug || "").trim().toLowerCase();
  const name = (current.name || "").trim().toLowerCase();
  const rankedCompanies = companies
    .filter((company) => {
      if (company.liveRoles < 1) return false;
      if (!company.hubs.includes(hub)) return false;
      const companySlug = company.slug.trim().toLowerCase();
      if (!companySlug) return false;
      if (slug && companySlug === slug) return false;
      const companyName = company.name.trim().toLowerCase();
      if (name && companyName === name) return false;
      return true;
    })
    .sort((a, b) => b.liveRoles - a.liveRoles || a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug));

  const seen = new Set<string>();
  const unique: T[] = [];
  for (const company of rankedCompanies) {
    const key = company.slug.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(company);
    if (unique.length >= take) break;
  }
  return { hub, companies: unique };
}
