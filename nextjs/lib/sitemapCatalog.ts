import type { Job } from "../types";
import { getBoardCatalog, lastGoodBoardCatalog, loadCachedBoardCatalog, loadLastGoodBoardCatalog } from "./publicBoardCatalog";
import { PUBLISHED_SEO_PATHS } from "./seoAvailability";

/** Stay under Next's 60s static generation timeout, including salary reads. */
export const SITEMAP_CATALOG_TIMEOUT_MS = 12_000;
export const SITEMAP_SNAPSHOT_TIMEOUT_MS = 6_000;
export const SITEMAP_SALARY_TIMEOUT_MS = 8_000;

/** Resolve with the work, or null when it fails or is still pending after `ms`. */
export async function readBeforeTimeout<T>(work: Promise<T>, ms: number): Promise<T | null> {
  if (!(ms > 0)) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work.then(
        (value) => value,
        () => null,
      ),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function loadSitemapCachedCatalog(): Promise<Job[]> {
  const cached = await loadCachedBoardCatalog();
  if (cached.length > 0) return cached;
  return getBoardCatalog();
}

/**
 * Catalog for the sitemap. Prefer the cached board. If that read is slow or
 * empty, use the last good snapshot, a live catalog read, or in-memory catalog.
 * A slow jobs read stays inside the sitemap budget and does not fail the build.
 */
export async function loadSitemapCatalog(
  loadCached: () => Promise<Job[]> = loadSitemapCachedCatalog,
  loadLastGood: () => Promise<Job[]> = loadLastGoodBoardCatalog,
  memory: () => Job[] = lastGoodBoardCatalog,
  timeouts: { catalogMs?: number; snapshotMs?: number } = {},
): Promise<Job[]> {
  const cached = await readBeforeTimeout(loadCached(), timeouts.catalogMs ?? SITEMAP_CATALOG_TIMEOUT_MS);
  if (Array.isArray(cached) && cached.length > 0) return cached;
  const snapshot = await readBeforeTimeout(loadLastGood(), timeouts.snapshotMs ?? SITEMAP_SNAPSHOT_TIMEOUT_MS);
  if (Array.isArray(snapshot) && snapshot.length > 0) return snapshot;
  const kept = memory();
  return Array.isArray(kept) ? kept : [];
}

/** Published SEO paths that must stay in the sitemap when live roles are briefly unavailable. */
export function publishedSeoSitemapPaths(): string[] {
  return [...PUBLISHED_SEO_PATHS];
}
