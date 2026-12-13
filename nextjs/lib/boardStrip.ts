import { boardCompanyCount } from "./boardAccess";
import { becamePublicAtMs, isEarlyAccessListing, listedAtMs } from "./listingWindow";

type BoardJob = {
  company?: string | null;
  timestamp?: number | null;
  publishedAt?: string | null;
  createdAt?: string | null;
  published_at?: string | null;
  created_at?: string | null;
  origin?: string | null;
};

/** Seven calendar days. A 24-hour count on this strip often stays at zero. */
export const NEW_THIS_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** The board counts a week in the product's zone, including across daylight-saving changes. */
export const BOARD_COUNT_ZONE = "Europe/Bratislava";

type WallClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function wallClock(ms: number, timeZone: string): WallClock {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const raw: Record<string, string> = {};
  for (const part of parts) raw[part.type] = part.value;
  let hour = Number(raw.hour);
  if (hour === 24) hour = 0;
  return {
    year: Number(raw.year),
    month: Number(raw.month),
    day: Number(raw.day),
    hour,
    minute: Number(raw.minute),
    second: Number(raw.second),
  };
}

function utcFromWall(wall: WallClock, timeZone: string) {
  const guess = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
  const shown = wallClock(guess, timeZone);
  const shownAsUtc = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute, shown.second);
  return guess - (shownAsUtc - guess);
}

/** Same clock time seven calendar days earlier in Europe/Bratislava. */
export function newThisWeekCutoffMs(now = Date.now(), timeZone = BOARD_COUNT_ZONE) {
  const wall = wallClock(now, timeZone);
  const shifted = new Date(Date.UTC(wall.year, wall.month - 1, wall.day - 7, wall.hour, wall.minute, wall.second));
  return utcFromWall(
    {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes(),
      second: shifted.getUTCSeconds(),
    },
    timeZone,
  );
}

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
 * New this week is public roles whose public time falls in the last 7 calendar
 * days in Europe/Bratislava. Public time is publish time for employer listings
 * and publish time plus the Premium window for sourced listings. The New label
 * (hours 72–96) is not this count. A role with no publish time is left out.
 * The job list and the Show jobs button use the filtered set. This strip
 * stays on the full catalog under every filter, category chip, and category link.
 * Catalog cards already carry those stamps, so this does not query the DB.
 */
export function countJobsNewThisWeek(jobs: BoardJob[], now = Date.now()) {
  const cutoff = newThisWeekCutoffMs(now);
  let count = 0;
  for (const job of jobs) {
    const at = becamePublicAtMs(job);
    if (at == null || at <= cutoff || at > now) continue;
    count += 1;
  }
  return count;
}

/**
 * Instant for New This Week on the full catalog.
 * A role that is already public uses the time it became public.
 * A role still inside the Premium window uses its publish time.
 * The New label (hours 72–96) is not this instant.
 */
function headlineWeekAtMs(job: BoardJob, now: number): number | null {
  if (isEarlyAccessListing(job, now)) return listedAtMs(job);
  return becamePublicAtMs(job);
}

function countHeadlineNewThisWeek(jobs: BoardJob[], now: number) {
  const cutoff = newThisWeekCutoffMs(now);
  let count = 0;
  for (const job of jobs) {
    const at = headlineWeekAtMs(job, now);
    if (at == null || at <= cutoff || at > now) continue;
    count += 1;
  }
  return count;
}

/**
 * The three headline counts on the homepage and /jobs.
 * Every live role counts, including ones still inside the Premium window.
 * Pass the full live catalog. A role with no publish time is left out of
 * New This Week only. This does not query the DB and does not cap the count.
 */
export function publicBoardHeaderStats(jobs: BoardJob[], now = Date.now()): BoardStripStats {
  return {
    active: jobs.length,
    companies: boardCompanyCount(jobs),
    newThisWeek: countHeadlineNewThisWeek(jobs, now),
  };
}

export function boardStripStats(jobs: BoardJob[], now = Date.now()): BoardStripStats {
  return {
    active: jobs.length,
    companies: boardCompanyCount(jobs),
    newThisWeek: countJobsNewThisWeek(jobs, now),
  };
}
