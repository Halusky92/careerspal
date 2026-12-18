import { isLiveBoardJob } from "./liveBoard";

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

/**
 * The sitemap date for a role is the source posting date.
 * The nightly sync rewrites updatedAt on roles that were already listed. That touch is not a new posting, so lastmod stays the source date.
 * A source older than 30 days stays that source date. It is not marked fresh.
 */
export function sitemapLastModified(job: SitemapJob): Date | undefined {
  return lastmodFromTimestamp(job.timestamp);
}
