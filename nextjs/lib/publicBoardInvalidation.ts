import { revalidatePath, revalidateTag } from "next/cache";
import {
  PUBLIC_BOARD_CATALOG_TAG,
  clearPublicBoardCatalogMemory,
  publicCatalogSnapshotIsCurrent,
} from "./publicBoardCatalog";

/** Public HTML and count APIs that must drop together when the catalog generation moves. */
export const PUBLIC_BOARD_COUNT_PATHS = ["/", "/jobs", "/api/jobs/count", "/api/metrics/hero", "/api/board-index"] as const;

/**
 * Drop the shared catalog generation and the public surfaces that render it.
 * `{ expire: 0 }` so the next request rebuilds instead of serving the previous count.
 */
export async function invalidatePublicBoardCatalog() {
  clearPublicBoardCatalogMemory();
  try {
    revalidateTag(PUBLIC_BOARD_CATALOG_TAG, { expire: 0 });
    for (const path of PUBLIC_BOARD_COUNT_PATHS) revalidatePath(path);
  } catch {
    // Scripts and unit tests have no Next request cache.
  }
}

/** After a catalog write, bust the public generation when the snapshot no longer covers jobs.updated_at. */
export async function invalidatePublicBoardIfCatalogMoved() {
  try {
    if (await publicCatalogSnapshotIsCurrent()) return false;
  } catch {
    // A failed freshness read still drops the cached generation so the next reader rebuilds.
  }
  await invalidatePublicBoardCatalog();
  return true;
}
