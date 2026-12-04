import { isSourcedJobOrigin } from "./sourcing/origin";

export const LIVE_BOARD_DAYS = 30;

export function liveBoardCutoffMs(now = Date.now()) {
  return now - LIVE_BOARD_DAYS * 24 * 60 * 60 * 1000;
}

export function liveBoardCutoffIso(now = Date.now()) {
  return new Date(liveBoardCutoffMs(now)).toISOString();
}

export function applyLiveBoardFilter<T extends { or: (filter: string) => T }>(query: T): T {
  const ms = liveBoardCutoffMs();
  const iso = liveBoardCutoffIso();
  // Sourced roles stay while the pipeline still has them published.
  // Employer listings leave the query after 30 days.
  return query.or(
    `origin.in.(greenhouse,ashby,lever,smartrecruiters,sourced),timestamp.gte.${ms},published_at.gte.${iso},created_at.gte.${iso}`,
  );
}

type LiveStamp = {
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

/** Sourced roles stay for as long as they are published. Employer listings use the 30-day window. */
export function isLiveBoardJob(job: LiveStamp, now = Date.now()): boolean {
  if (isSourcedJobOrigin(job.origin)) return true;
  const cutoff = liveBoardCutoffMs(now);
  return [job.timestamp, job.publishedAt, job.published_at, job.createdAt, job.created_at].some((value) => {
    const ms = instantMs(value);
    return ms != null && ms >= cutoff;
  });
}
