import { boardCompanyCount } from "./boardAccess";
import { listedAtMs } from "./listingWindow";

type BoardJob = {
  company?: string | null;
  timestamp?: number | null;
  publishedAt?: string | null;
  createdAt?: string | null;
  published_at?: string | null;
  created_at?: string | null;
};

/** Rolling seven days. A 24-hour count on this strip often stays at zero. */
export const NEW_THIS_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export type BoardStripStats = {
  active: number;
  companies: number;
  newThisWeek: number;
};

/**
 * Stats for the strip above the /jobs list.
 *
 * Pass the viewer-visible published catalog (after listingsForViewer).
 * Active jobs is its length. Companies is boardCompanyCount of that set.
 * New this week is roles whose first publish time, listedAtMs, falls in the
 * last 7 days: publishedAt, then createdAt, then timestamp.
 * The job list and the Show jobs button use the filtered set. This strip
 * stays on the full catalog under every filter, category chip, and category link.
 * Catalog cards already carry those stamps, so this does not query the DB.
 */
export function countJobsNewThisWeek(jobs: BoardJob[], now = Date.now()) {
  let count = 0;
  for (const job of jobs) {
    const listed = listedAtMs(job);
    if (listed == null) continue;
    const age = now - listed;
    if (age >= 0 && age < NEW_THIS_WEEK_MS) count += 1;
  }
  return count;
}

export function boardStripStats(jobs: BoardJob[], now = Date.now()): BoardStripStats {
  return {
    active: jobs.length,
    companies: boardCompanyCount(jobs),
    newThisWeek: countJobsNewThisWeek(jobs, now),
  };
}
