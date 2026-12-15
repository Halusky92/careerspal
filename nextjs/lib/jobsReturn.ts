export const JOBS_RETURN_KEY = "cp_jobs_return";

export type JobsReturnPlace = {
  jobId: string;
  scrollY: number;
  visibleCount: number;
  loadedCount: number;
  /** Board query string, without the leading ?. Keeps the filters that were on screen. */
  search: string;
};

export function readJobsReturnPlace(stored: string | null | undefined): JobsReturnPlace | null {
  if (!stored) return null;
  try {
    const parsed = JSON.parse(stored) as Partial<JobsReturnPlace>;
    const jobId = (parsed.jobId || "").trim();
    if (!jobId) return null;
    const scrollY = Number(parsed.scrollY);
    const visibleCount = Number(parsed.visibleCount);
    const loadedCount = Number(parsed.loadedCount);
    return {
      jobId,
      scrollY: Number.isFinite(scrollY) && scrollY > 0 ? scrollY : 0,
      visibleCount: Number.isFinite(visibleCount) && visibleCount > 0 ? Math.floor(visibleCount) : 0,
      loadedCount: Number.isFinite(loadedCount) && loadedCount > 0 ? Math.floor(loadedCount) : 0,
      search: typeof parsed.search === "string" ? parsed.search : "",
    };
  } catch {
    return null;
  }
}

export function rememberJobsReturn(place: JobsReturnPlace) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(JOBS_RETURN_KEY, JSON.stringify(place));
  } catch {
    // the board link still opens the role
  }
}

/** The filtered board, with this role selected when it was the role that left. */
export function jobsBoardHref(jobId: string, place: JobsReturnPlace | null | undefined): string {
  const id = jobId.trim();
  const ownPlace = place && place.jobId === id ? place : null;
  const params = new URLSearchParams(ownPlace?.search || "");
  if (id) params.set("jobId", id);
  const qs = params.toString();
  return qs ? `/jobs?${qs}` : "/jobs";
}

export function jobIdToRestore(searchJobId: string | null | undefined, stored: string | null | undefined): string | null {
  const fromUrl = (searchJobId || "").trim();
  if (fromUrl) return fromUrl;
  return readJobsReturnPlace(stored)?.jobId || null;
}

/** A stored list position applies only when it is the same role the address asked to open. */
export function returnPlaceForJob(searchJobId: string | null | undefined, stored: string | null | undefined): JobsReturnPlace | null {
  const place = readJobsReturnPlace(stored);
  if (!place) return null;
  const fromUrl = (searchJobId || "").trim();
  if (fromUrl && place.jobId !== fromUrl) return null;
  return place;
}

export type JobRestoreAction =
  | { type: "open" }
  | { type: "wait" }
  | { type: "drop" }
  | { type: "load"; until: number };

/**
 * How to open a role from /jobs?jobId=.
 * The first paint is a short page, so a later role has to be loaded before it can scroll into view.
 * A role that is not in the catalog yet waits until the signed-in catalog settles.
 */
export function jobRestoreAction(input: {
  jobId: string;
  loadedIds: readonly string[];
  catalogIds: readonly string[];
  boardTotal: number | null;
  catalogSettled: boolean;
}): JobRestoreAction {
  const jobId = input.jobId.trim();
  if (!jobId) return { type: "drop" };
  if (input.loadedIds.includes(jobId)) return { type: "open" };
  if (input.loadedIds.length === 0 && input.catalogIds.length === 0) return { type: "wait" };

  const index = input.catalogIds.indexOf(jobId);
  const loadedCount = input.loadedIds.length;
  const total = input.boardTotal;

  if (index >= 0 && loadedCount <= index) return { type: "load", until: index + 1 };
  if (index >= 0 && total != null && loadedCount < total) return { type: "load", until: total };
  if (!input.catalogSettled) return { type: "wait" };
  if (loadedCount === 0) return { type: "wait" };
  return { type: "drop" };
}
