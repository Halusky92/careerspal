import type { BoardTier } from "./boardAccess";

/** Premium sees a role as soon as it is published. Everyone else, including Google, waits this long. */
export const EARLY_ACCESS_MS = 72 * 60 * 60 * 1000;

/** Roles listed before 11 December 2026, 00:00 Europe/Bratislava, keep the one-day window. */
export const EARLY_ACCESS_LEGACY_MS = 24 * 60 * 60 * 1000;
export const PREMIUM_72H_FROM_MS = Date.parse("2026-12-11T00:00:00+01:00");

/** A card date inside this window stays at the top of Most relevant. */
export const PRIORITY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** The New mark covers the older one-day Premium window and the next two public days. */
export const NEW_BADGE_MS = 3 * 24 * 60 * 60 * 1000;

/** After the 72-hour Premium window, New shows for 24 hours, through hour 96 from publish. */
const NEW_BADGE_AFTER_72H_MS = 96 * 60 * 60 * 1000;

/** Employer listings are public immediately and keep the previous New length. */
const EMPLOYER_NEW_BADGE_MS = 5 * 24 * 60 * 60 * 1000;

type Stamp = {
  timestamp?: number | null;
  publishedAt?: string | null;
  createdAt?: string | null;
  published_at?: string | null;
  created_at?: string | null;
  origin?: string | null;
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

/** How long a role stays on Premium. Listings from 11 December 2026 use 72 hours. */
export function earlyAccessMs(job: Stamp): number {
  const seen = listedAtMs(job);
  if (seen != null && seen < PREMIUM_72H_FROM_MS) return EARLY_ACCESS_LEGACY_MS;
  return EARLY_ACCESS_MS;
}

/**
 * When a visitor on the public board can open the role.
 * Employer listings are public at publish. Sourced listings wait out the Premium window.
 * Null when no publish time is stored.
 */
export function becamePublicAtMs(job: Stamp): number | null {
  const listed = listedAtMs(job);
  if (listed == null) return null;
  if ((job.origin || "") === "employer") return listed;
  return listed + earlyAccessMs(job);
}

/** Sourced roles listed from 11 December 2026 measure New from publish, not the source date. */
function usesPublishNewWindow(job: Stamp): boolean {
  if ((job.origin || "") === "employer") return false;
  const listed = listedAtMs(job);
  return listed != null && listed >= PREMIUM_72H_FROM_MS;
}

function newBadgeMs(job: Stamp): number {
  if (usesPublishNewWindow(job)) return NEW_BADGE_AFTER_72H_MS;
  const seen = listedAtMs(job);
  if (seen != null && seen < PREMIUM_72H_FROM_MS) return NEW_BADGE_MS;
  return EMPLOYER_NEW_BADGE_MS;
}

export function isEarlyAccessListing(job: Stamp, now = Date.now()): boolean {
  if ((job.origin || "") === "employer") return false;
  const seen = listedAtMs(job);
  if (seen == null) return false;
  return now - seen < earlyAccessMs(job);
}

/** The date printed on the card. Most relevant follows it. New follows it too, except on the 72-hour window, which uses publish time. */
export function shownPostedAtMs(job: Stamp): number | null {
  return instantMs(job.timestamp) ?? listedAtMs(job);
}

export function isPriorityListing(job: Stamp, now = Date.now()): boolean {
  const seen = shownPostedAtMs(job);
  if (seen == null) return false;
  return now - seen < PRIORITY_WINDOW_MS;
}

/** 2 = the card date is under a day old, 1 = the rest of the week, 0 = a normal role. */
export function listingBoostRank(job: Stamp, now = Date.now()): number {
  const seen = shownPostedAtMs(job);
  if (seen == null) return 0;
  const age = now - seen;
  if (age < earlyAccessMs(job)) return 2;
  if (age < PRIORITY_WINDOW_MS) return 1;
  return 0;
}

/**
 * Most relevant pins a role by the date on the card.
 * Adding an older posting today does not put it above a newer one.
 * Returns null when the caller should keep comparing score and source date.
 */
export function relevanceLead(a: Stamp, b: Stamp, now = Date.now()): number | null {
  const rankA = listingBoostRank(a, now);
  const rankB = listingBoostRank(b, now);
  if (rankA !== rankB) return rankB - rankA;
  if (rankA > 0) {
    const posted = (shownPostedAtMs(b) ?? 0) - (shownPostedAtMs(a) ?? 0);
    if (posted !== 0) return posted;
  }
  return null;
}

export function isNewListing(job: Stamp, now = Date.now()): boolean {
  const seen = usesPublishNewWindow(job) ? listedAtMs(job) : shownPostedAtMs(job);
  if (seen == null) return false;
  return now - seen < newBadgeMs(job);
}

/** Visual mark only. Access still uses viewerCanSeeListing. */
export function listingAgeBadge(job: Stamp, now = Date.now()): "premium" | "new" | null {
  if (isEarlyAccessListing(job, now)) return "premium";
  if (isNewListing(job, now)) return "new";
  return null;
}

/** Every published role stays on the board. The 72-hour mark is only for the Tuesday email. */
export function viewerCanSeeListing(_job: Stamp, _tier: BoardTier | null | undefined, _now = Date.now()): boolean {
  return true;
}

export function listingsForViewer<T extends Stamp>(jobs: T[], tier: BoardTier | null | undefined, now = Date.now()): T[] {
  return jobs.filter((job) => viewerCanSeeListing(job, tier, now));
}
