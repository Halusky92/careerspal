import { boardCompanyCount } from "./boardAccess";
import { EARLY_ACCESS_MS, listedAtMs } from "./listingWindow";

type BoardJob = {
  company?: string | null;
  timestamp?: number | null;
  publishedAt?: string | null;
  createdAt?: string | null;
  published_at?: string | null;
  created_at?: string | null;
};

export type BoardStripStats = {
  active: number;
  companies: number;
  newToday: number;
};

/**
 * Stats for the strip above the /jobs list.
 *
 * Pass the viewer-visible published set (after listingsForViewer and the
 * active board filter). That is the same array as the header role total.
 * Active jobs is its length. Companies is boardCompanyCount of that set.
 * New today is roles whose first publish time, listedAtMs, falls in the
 * last 24 hours: publishedAt, then createdAt, then timestamp.
 * Catalog cards already carry those stamps, so this does not query the DB.
 */
export function countJobsNewToday(jobs: BoardJob[], now = Date.now()) {
  let count = 0;
  for (const job of jobs) {
    const listed = listedAtMs(job);
    if (listed == null) continue;
    const age = now - listed;
    if (age >= 0 && age < EARLY_ACCESS_MS) count += 1;
  }
  return count;
}

export function boardStripStats(jobs: BoardJob[], now = Date.now()): BoardStripStats {
  return {
    active: jobs.length,
    companies: boardCompanyCount(jobs),
    newToday: countJobsNewToday(jobs, now),
  };
}
