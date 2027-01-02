import type { Job } from "../types";
import { publicBoardHeaderStats, type BoardStripStats } from "./boardStrip";
import { BOARD_INDEX_REVALIDATE_SECONDS } from "./boardListQuery";
import {
  loadCachedBoardCatalog,
  loadLastGoodBoardCatalog,
  readBoardSnapshotGeneration,
} from "./publicBoardCatalog";

/** Same 300 s window as homepage and /jobs ISR. No stale-while-revalidate. */
export const PUBLIC_BOARD_COUNT_CACHE_CONTROL = `public, s-maxage=${BOARD_INDEX_REVALIDATE_SECONDS}, stale-while-revalidate=0`;

export type PublicBoardCountGeneration = BoardStripStats & {
  generation: number;
};

/**
 * Live public catalog. Prefer the cached board. If that read is empty, use the
 * last stored snapshot so a stale empty cache cannot hide recovered roles.
 */
export async function loadPublicCatalogJobs(
  loadCached: () => Promise<Job[]> = loadCachedBoardCatalog,
  loadLastGood: () => Promise<Job[]> = loadLastGoodBoardCatalog,
): Promise<Job[]> {
  const cached = await loadCached().catch(() => [] as Job[]);
  if (Array.isArray(cached) && cached.length > 0) return cached;
  const snapshot = await loadLastGood().catch(() => [] as Job[]);
  if (Array.isArray(snapshot) && snapshot.length > 0) return snapshot;
  return Array.isArray(cached) ? cached : [];
}

/** Fingerprint when the snapshot generation id is not available yet. */
export function catalogCountGeneration(jobs: Array<{ id?: string | null }>, builtAt = 0): number {
  if (builtAt > 0) return builtAt;
  let hash = jobs.length >>> 0;
  for (const job of jobs) {
    const id = String(job.id || "");
    for (let i = 0; i < id.length; i += 1) hash = (Math.imul(hash, 33) + id.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * One public count generation for the homepage, /jobs, and the count APIs.
 * Every live role counts. Guests see that same total.
 * Jobs and the generation id come from the same catalog read.
 */
export async function loadPublicBoardCountGeneration(
  now = Date.now(),
  loadJobs: () => Promise<Job[]> = loadPublicCatalogJobs,
  loadGeneration: () => Promise<number> = readBoardSnapshotGeneration,
): Promise<PublicBoardCountGeneration> {
  const jobs = await loadJobs();
  const stats = publicBoardHeaderStats(jobs, now);
  const builtAt = await loadGeneration().catch(() => 0);
  return {
    ...stats,
    generation: catalogCountGeneration(jobs, builtAt),
  };
}

/** Headline counts for the homepage, /jobs, and the public count APIs. */
export async function loadPublicBoardHeaderStats(
  now = Date.now(),
  loadJobs: () => Promise<Job[]> = loadPublicCatalogJobs,
): Promise<BoardStripStats> {
  const generation = await loadPublicBoardCountGeneration(now, loadJobs, async () => 0);
  return {
    active: generation.active,
    companies: generation.companies,
    newThisWeek: generation.newThisWeek,
  };
}
