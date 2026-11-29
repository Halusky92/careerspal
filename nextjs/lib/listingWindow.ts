import type { BoardTier } from "./boardAccess";

/** Premium sees a role as soon as it is published. Everyone else, including Google, waits this long. */
export const EARLY_ACCESS_MS = 24 * 60 * 60 * 1000;

/** After it is public, a new role stays at the top of Most relevant for the rest of this window. */
export const PRIORITY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** The New mark covers the premium day and the next two public days. */
export const NEW_BADGE_MS = 3 * 24 * 60 * 60 * 1000;

type Stamp = {
  timestamp?: number | null;
  publishedAt?: string | null;
  createdAt?: string | null;
  published_at?: string | null;
  created_at?: string | null;
};

function instantMs(value?: string | number | null): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value < 1e12 ? value * 1000 : value;
  }
  if (typeof value === "string" && value.trim()) {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

/** When the role landed on CareersPal. The source's original post date is only a fallback. */
export function listedAtMs(job: Stamp): number | null {
  return (
    instantMs(job.publishedAt) ??
    instantMs(job.published_at) ??
    instantMs(job.createdAt) ??
    instantMs(job.created_at) ??
    instantMs(job.timestamp)
  );
}

export function isEarlyAccessListing(job: Stamp, now = Date.now()): boolean {
  const seen = listedAtMs(job);
  if (seen == null) return false;
  return now - seen < EARLY_ACCESS_MS;
}

export function isPriorityListing(job: Stamp, now = Date.now()): boolean {
  const seen = listedAtMs(job);
  if (seen == null) return false;
  return now - seen < PRIORITY_WINDOW_MS;
}

/** 2 = the first day on the board, 1 = the rest of the week, 0 = a normal role. */
export function listingBoostRank(job: Stamp, now = Date.now()): number {
  if (isEarlyAccessListing(job, now)) return 2;
  if (isPriorityListing(job, now)) return 1;
  return 0;
}

/**
 * Most relevant pins a role by when it landed here.
 * The source date on the card does not move it down inside that window.
 * Returns null when the caller should keep comparing score and source date.
 */
export function relevanceLead(a: Stamp, b: Stamp, now = Date.now()): number | null {
  const rankA = listingBoostRank(a, now);
  const rankB = listingBoostRank(b, now);
  if (rankA !== rankB) return rankB - rankA;
  if (rankA > 0) {
    const landed = (listedAtMs(b) ?? 0) - (listedAtMs(a) ?? 0);
    if (landed !== 0) return landed;
  }
  return null;
}

/** The date printed on the card. New follows that date, not the later moment the role was added here. */
export function shownPostedAtMs(job: Stamp): number | null {
  return instantMs(job.timestamp) ?? listedAtMs(job);
}

export function isNewListing(job: Stamp, now = Date.now()): boolean {
  const seen = shownPostedAtMs(job);
  if (seen == null) return false;
  return now - seen < NEW_BADGE_MS;
}

/** Visual mark only. Access still uses viewerCanSeeListing. */
export function listingAgeBadge(job: Stamp, now = Date.now()): "premium" | "new" | null {
  if (isEarlyAccessListing(job, now)) return "premium";
  if (isNewListing(job, now)) return "new";
  return null;
}

export function viewerCanSeeListing(job: Stamp, tier: BoardTier | null | undefined, now = Date.now()): boolean {
  if (!isEarlyAccessListing(job, now)) return true;
  return tier === "paid";
}

export function listingsForViewer<T extends Stamp>(jobs: T[], tier: BoardTier | null | undefined, now = Date.now()): T[] {
  return jobs.filter((job) => viewerCanSeeListing(job, tier, now));
}
