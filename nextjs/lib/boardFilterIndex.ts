import type { Job } from "../types";
import type { BoardTier } from "./boardAccess";
import { EMPTY_BOARD_FILTERS, filterAndSortBoard, type BoardListFilters } from "./boardListQuery";
import { isEarlyAccessListing, listingsForViewer } from "./listingWindow";

/** One screen of cards in the first HTML. The rest of the public catalog stays in the filter index. */
export const BOARD_FIRST_PAINT = 40;

/**
 * At this size the embedded index keeps filter fields only.
 * Logos and apply links for the visible page load by id, so 10 000 roles do not land in the HTML.
 */
export const BOARD_INDEX_FULL_CARD_MAX = 800;

export type BoardIndexMode = "card" | "filter";

const SHARED_DROP = [
  "description",
  "benefits",
  "companyDescription",
  "companyId",
  "updatedAt",
  "views",
  "matches",
  "stripePaymentStatus",
  "stripeSessionId",
  "preview",
] as const;

const FILTER_ONLY_DROP = ["logo", "applyUrl", "companyWebsite", "planType", "isFeatured", "status"] as const;

function withoutKeys(job: Job, keys: readonly string[]) {
  const next = { ...job };
  for (const key of keys) delete next[key as keyof Job];
  return next;
}

/** A list card. The posting body stays out. Preview stays, because the open row uses it. */
export function toViewerCard(job: Job): Job {
  return withoutKeys(job, SHARED_DROP.filter((key) => key !== "preview"));
}

/** Filter row. Card mode still carries the collapsed row. Filter mode is the 10 000-role shape. */
export function toPublicIndexJob(job: Job, mode: BoardIndexMode): Job {
  const next = withoutKeys(job, SHARED_DROP);
  if (mode === "filter") return withoutKeys(next, FILTER_ONLY_DROP);
  return next;
}

export function boardIndexMode(count: number): BoardIndexMode {
  return count > BOARD_INDEX_FULL_CARD_MAX ? "filter" : "card";
}

/** Guest catalog only. Early-access roles never enter the public HTML. */
export function publicBoardModel(catalog: Job[], now = Date.now(), filters: BoardListFilters = EMPTY_BOARD_FILTERS) {
  const guest = filterAndSortBoard(listingsForViewer(catalog, "guest", now), filters, now);
  const mode = boardIndexMode(guest.length);
  return {
    index: guest.map((job) => toPublicIndexJob(job, mode)),
    cards: guest.slice(0, BOARD_FIRST_PAINT).map((job) => toViewerCard(job)),
    total: guest.length,
    indexMode: mode,
    premiumCount: listingsForViewer(catalog, "paid", now).length,
  };
}

/**
 * Guest cards for /onboard/matches.
 * Same rows the public board matches, with the apply link kept so the three cards follow the same dedupe.
 * The posting body stays out, the same way the jobs page stays small enough to cache.
 */
export function publicMatchBoard(catalog: Job[], now = Date.now()): Job[] {
  const guest = filterAndSortBoard(listingsForViewer(catalog, "guest", now), EMPTY_BOARD_FILTERS, now);
  return guest.map((job) => toPublicIndexJob(job, "card"));
}

/** Overlay the painted cards onto the index so the first screen keeps its preview. */
export function paintBoardCatalog(index: Job[], painted: Job[]): Job[] {
  const paint = new Map(painted.map((job) => [job.id, job]));
  return index.map((job) => paint.get(job.id) || job);
}

/** Premium receives only the roles the public index left out. Other tiers receive none. */
export function boardDeltaJobs(catalog: Job[], tier: BoardTier, now = Date.now()): Job[] {
  if (tier !== "paid") return [];
  return catalog.filter((job) => isEarlyAccessListing(job, now)).map((job) => toViewerCard(job));
}

export function boardDeltaCacheControl() {
  return "private, no-store";
}

/** Description matches stay inside the tier the server already checked. */
export function visibleDescriptionIds(
  catalog: Job[],
  matched: Iterable<string>,
  tier: BoardTier,
  now = Date.now(),
) {
  const allowed = new Set(listingsForViewer(catalog, tier, now).map((job) => job.id));
  const ids: string[] = [];
  for (const id of matched) {
    if (allowed.has(id)) ids.push(id);
  }
  return ids;
}

/** Cards for one visible page. Ids outside this viewer's catalog are dropped. */
export function cardsForViewer(catalog: Job[], ids: string[], tier: BoardTier, now = Date.now()): Job[] {
  const allowed = new Set(listingsForViewer(catalog, tier, now).map((job) => job.id));
  const wanted = ids.filter((id) => allowed.has(id)).slice(0, BOARD_FIRST_PAINT);
  const byId = new Map(catalog.map((job) => [job.id, job]));
  const cards: Job[] = [];
  for (const id of wanted) {
    const job = byId.get(id);
    if (job) cards.push(toViewerCard(job));
  }
  return cards;
}

export function filterPublicBoard(jobs: Job[], filters: BoardListFilters, now = Date.now(), descriptionIds?: ReadonlySet<string>) {
  return filterAndSortBoard(jobs, filters, now, descriptionIds);
}
