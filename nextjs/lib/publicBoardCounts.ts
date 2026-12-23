import type { Job } from "../types";
import { publicBoardHeaderStats, type BoardStripStats } from "./boardStrip";
import { loadCachedBoardCatalog, loadLastGoodBoardCatalog } from "./publicBoardCatalog";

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

/** Headline counts for the homepage, /jobs, and the public count APIs. */
export async function loadPublicBoardHeaderStats(
  now = Date.now(),
  loadJobs: () => Promise<Job[]> = loadPublicCatalogJobs,
): Promise<BoardStripStats> {
  return publicBoardHeaderStats(await loadJobs(), now);
}
