import { createCompanySlug } from "../jobs";
import { FREE_COMPANY_SAVE_LIMIT } from "../savedCompanies";

export type CompanyWatch = {
  slug: string;
  sinceMs: number;
};

export type SavedCompanyRow = {
  user_id: string | null;
  company_slug: string | null;
  created_at?: string | null;
  last_notified_at?: string | null;
};

export function watchesForUser(rows: SavedCompanyRow[], userId: string, nowMs: number): CompanyWatch[] {
  return rows
    .filter((row) => row.user_id === userId && row.company_slug)
    .map((row) => {
      const notified = Date.parse(row.last_notified_at || "");
      const saved = Date.parse(row.created_at || "");
      return {
        slug: String(row.company_slug).trim().toLowerCase(),
        sinceMs: Number.isFinite(notified) ? notified : Number.isFinite(saved) ? saved : nowMs,
      };
    })
    .filter((watch) => watch.slug);
}

/** Premium follows every saved company. A free account stays on the first three they saved. */
export function watchesForPlan(rows: SavedCompanyRow[], userId: string, nowMs: number, paid: boolean): CompanyWatch[] {
  const mine = rows.filter((row) => row.user_id === userId && row.company_slug);
  if (paid) return watchesForUser(mine, userId, nowMs);
  const kept = [...mine]
    .sort((a, b) => {
      const aMs = Date.parse(a.created_at || "") || 0;
      const bMs = Date.parse(b.created_at || "") || 0;
      if (aMs !== bMs) return aMs - bMs;
      return String(a.company_slug).localeCompare(String(b.company_slug));
    })
    .slice(0, FREE_COMPANY_SAVE_LIMIT);
  return watchesForUser(kept, userId, nowMs);
}

export function companyKeys(name?: string | null, slug?: string | null): string[] {
  const keys = new Set<string>();
  const stored = (slug || "").trim().toLowerCase();
  if (stored) keys.add(stored);
  const trimmed = (name || "").trim();
  if (trimmed) keys.add(createCompanySlug({ name: trimmed }).toLowerCase());
  return [...keys];
}

export function jobsForCompanyWatch<T extends { id: string; name?: string | null; slug?: string | null; atMs: number }>(
  jobs: T[],
  watches: CompanyWatch[],
): T[] {
  if (!watches.length) return [];
  return jobs.filter((job) => {
    const keys = companyKeys(job.name, job.slug);
    return watches.some((watch) => keys.includes(watch.slug) && job.atMs >= watch.sinceMs);
  });
}
