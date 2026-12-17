import { relationMissing } from "../companyAccessDb";
import { createCompanySlug } from "../jobs";
import { FREE_SAVED_COMPANIES } from "../savedCompanies";

export type CompanyWatch = {
  slug: string;
  sinceMs: number;
  savedAtMs?: number;
};

/** Shown on the digest result when company follow mail cannot read follows. */
export const COMPANY_FOLLOW_MAIL_UNAVAILABLE =
  "Company follow email is not sending. public.saved_companies is not in the database (PostgREST PGRST205). Apply nextjs/supabase/migrations/20261215230000_saved_companies.sql. Follows in the device set cp_saved_companies_local are not included.";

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
        savedAtMs: Number.isFinite(saved) ? saved : nowMs,
      };
    })
    .filter((watch) => watch.slug);
}

/** Premium keeps every follow. A free account email covers the first 1 to 3. */
export function limitCompanyWatches(watches: CompanyWatch[], premium: boolean): CompanyWatch[] {
  const ordered = [...watches].sort(
    (a, b) => (a.savedAtMs ?? 0) - (b.savedAtMs ?? 0) || a.slug.localeCompare(b.slug),
  );
  if (premium) return ordered;
  return ordered.slice(0, FREE_SAVED_COMPANIES);
}

export function companyFollowMailStatus(error: { code?: string; message?: string } | null | undefined): {
  sending: boolean;
  reason: string | null;
} {
  if (!error) return { sending: true, reason: null };
  if (relationMissing(error)) return { sending: false, reason: COMPANY_FOLLOW_MAIL_UNAVAILABLE };
  return { sending: false, reason: "Company follow email is not sending. The saved companies list could not be read." };
}

export function watchSlugForJob(
  job: { name?: string | null; slug?: string | null; atMs: number },
  watches: CompanyWatch[],
): string | null {
  const keys = companyKeys(job.name, job.slug);
  const hit = watches.find((watch) => keys.includes(watch.slug) && job.atMs >= watch.sinceMs);
  return hit?.slug || null;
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
