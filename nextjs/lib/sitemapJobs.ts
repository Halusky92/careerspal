import { isLiveBoardJob } from "./liveBoard";
import { isFreshSourcePosting } from "./jobPostingLd";

type SitemapJob = {
  status?: string | null;
  timestamp?: number | null;
  updatedAt?: string | null;
  updated_at?: string | null;
  origin?: string | null;
  publishedAt?: string | null;
  createdAt?: string | null;
  published_at?: string | null;
  created_at?: string | null;
};

/** Live board roles. Early access is not a reason to leave a role out. */
export function jobsForPublicSitemap<T extends SitemapJob>(jobs: T[], now = Date.now()): T[] {
  return jobs.filter((job) => {
    if (job.status && job.status !== "published") return false;
    return isLiveBoardJob(job, now);
  });
}

function lastmodFromTimestamp(timestamp?: number | null): Date | undefined {
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp) || timestamp <= 0) return undefined;
  const ms = timestamp < 1e12 ? timestamp * 1000 : timestamp;
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function lastmodFromIso(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/**
 * The sitemap date for a role.
 * A source posting outside the Google offer window keeps its source date, so an old role is not listed as new.
 */
export function sitemapLastModified(job: SitemapJob, now = Date.now()): Date | undefined {
  const posted = lastmodFromTimestamp(job.timestamp);
  if (posted && !isFreshSourcePosting(job, now)) return posted;
  const updated = lastmodFromIso(job.updatedAt || job.updated_at || null);
  if (posted && updated) return updated.getTime() > posted.getTime() ? updated : posted;
  return updated || posted;
}
