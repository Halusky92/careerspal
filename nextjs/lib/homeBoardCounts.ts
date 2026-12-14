import { BOARD_INDEX_COALESCE_MS, BOARD_INDEX_MAX_AGE_MS } from "./boardIndexCoordinator";
import type { BoardTier } from "./boardAccess";
import { boardFacets, EMPTY_BOARD_FILTERS } from "./boardListQuery";
import { boardStripStats } from "./boardStrip";
import { employersWithMostRoles, type HiringEmployer } from "./companyBoard";
import { categoryAvailability } from "./categories";
import { listingsForViewer } from "./listingWindow";
import type { Job } from "../types";

/** Fields the live counts need. The rest of a job card stays out of this snapshot. */
export type BoardCountStamp = {
  company?: string | null;
  timestamp?: number | null;
  publishedAt?: string | null;
  createdAt?: string | null;
  origin?: string | null;
};

/** The place menu for one viewer. Same labels, depth, and counts as the board filter. */
export type StoredLocationMenu = {
  locations: string[];
  locationDepth: Record<string, number>;
  locationCounts: Record<string, number>;
  locationTotal: number;
};

export type HomeCountSnapshot = {
  v: 1;
  builtAt: number;
  sourceUpdatedAt: string | null;
  stamps: BoardCountStamp[];
  employers: { public: HiringEmployer[]; paid: HiringEmployer[] };
  /** Null until a snapshot is built with category titles. Counts are hidden roles per hub slug. */
  earlyByCategory: Record<string, number> | null;
  /** Null on a snapshot saved before the place menu was stored. Guest and Premium are separate. */
  places: { guest: StoredLocationMenu; paid: StoredLocationMenu } | null;
};

type CountCard = BoardCountStamp & {
  title?: string | null;
  category?: string | null;
  published_at?: string | null;
  created_at?: string | null;
  companySlug?: string | null;
  logo?: string | null;
  companyWebsite?: string | null;
  planType?: string | null;
  plan?: { type?: string | null; price?: number | null } | null;
  stripePaymentStatus?: string | null;
  applyUrl?: string | null;
};

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);

export function stampsFromBoard(jobs: CountCard[]): BoardCountStamp[] {
  return jobs.map((job) => {
    const stamp: BoardCountStamp = {};
    const company = (job.company || "").trim();
    if (company) stamp.company = company;
    if (typeof job.timestamp === "number" && Number.isFinite(job.timestamp)) stamp.timestamp = job.timestamp;
    const published = text(job.publishedAt) || text(job.published_at);
    const created = text(job.createdAt) || text(job.created_at);
    const origin = text(job.origin);
    if (published) stamp.publishedAt = published;
    if (created) stamp.createdAt = created;
    if (origin) stamp.origin = origin;
    return stamp;
  });
}

export function locationMenuFor(jobs: Job[], tier: BoardTier, now: number): StoredLocationMenu {
  const facets = boardFacets(listingsForViewer(jobs, tier, now), EMPTY_BOARD_FILTERS, now);
  return {
    locations: facets.locations,
    locationDepth: facets.locationDepth,
    locationCounts: facets.locationCounts,
    locationTotal: facets.locationTotal,
  };
}

/** Same active and company totals as the /jobs strip for this viewer. */
export function homeBoardFigures(stamps: BoardCountStamp[], tier: BoardTier, now = Date.now()) {
  const stats = boardStripStats(listingsForViewer(stamps, tier, now), now);
  return { active: stats.active, companies: stats.companies };
}

/** Jobs this visitor can open, and the live catalog Premium opens. Both counts use the same stamps. */
export function catalogWindow(stamps: BoardCountStamp[], tier: BoardTier, now = Date.now()) {
  return {
    visible: homeBoardFigures(stamps, tier, now).active,
    premium: homeBoardFigures(stamps, "paid", now).active,
  };
}

export function snapshotFromCards(
  cards: CountCard[],
  builtAt: number,
  sourceUpdatedAt: string | null,
  now = Date.now(),
): HomeCountSnapshot {
  return {
    v: 1,
    builtAt,
    sourceUpdatedAt,
    stamps: stampsFromBoard(cards),
    employers: {
      public: employersWithMostRoles(listingsForViewer(cards, "guest", now), 15),
      paid: employersWithMostRoles(listingsForViewer(cards, "paid", now), 15),
    },
    earlyByCategory: categoryAvailability(cards, "guest", now).early,
    places: {
      guest: locationMenuFor(cards as Job[], "guest", now),
      paid: locationMenuFor(cards as Job[], "paid", now),
    },
  };
}

export function earlyByCategoryFromJobs(
  jobs: Array<{ title?: string | null; category?: string | null; timestamp?: number | null; publishedAt?: string | null; published_at?: string | null; createdAt?: string | null; created_at?: string | null; origin?: string | null }>,
  now = Date.now(),
) {
  return categoryAvailability(jobs, "guest", now).early;
}

/** True while this snapshot is the same generation as the board index. */
export function countSnapshotFresh(input: {
  builtAt: number;
  sourceUpdatedAt: string | null;
  latestSourceUpdatedAt: string | null;
  now: number;
}) {
  if (!(input.builtAt > 0)) return false;
  const age = input.now - input.builtAt;
  if (age < 0 || age >= BOARD_INDEX_MAX_AGE_MS) return false;
  const covers = (input.sourceUpdatedAt || "") >= (input.latestSourceUpdatedAt || "");
  if (covers) return true;
  return age < BOARD_INDEX_COALESCE_MS;
}

function parseEmployers(value: unknown): HiringEmployer[] {
  if (!Array.isArray(value)) return [];
  const employers: HiringEmployer[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object") continue;
    const item = row as Partial<HiringEmployer>;
    const name = typeof item.name === "string" ? item.name.trim() : "";
    const slug = typeof item.slug === "string" ? item.slug.trim() : "";
    if (!name || !slug) continue;
    const roles = typeof item.roles === "number" && Number.isFinite(item.roles) ? Math.max(0, Math.floor(item.roles)) : 0;
    employers.push({
      name,
      slug,
      logo: typeof item.logo === "string" ? item.logo : "",
      website: typeof item.website === "string" ? item.website : "",
      roles,
    });
  }
  return employers;
}

function parseLocationMenu(value: unknown): StoredLocationMenu | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<StoredLocationMenu>;
  if (!Array.isArray(row.locations) || typeof row.locationTotal !== "number" || !Number.isFinite(row.locationTotal)) return null;
  const locationCounts: Record<string, number> = {};
  if (row.locationCounts && typeof row.locationCounts === "object" && !Array.isArray(row.locationCounts)) {
    for (const [label, count] of Object.entries(row.locationCounts)) {
      if (typeof count === "number" && Number.isFinite(count)) locationCounts[label] = count;
    }
  }
  const locationDepth: Record<string, number> = {};
  if (row.locationDepth && typeof row.locationDepth === "object" && !Array.isArray(row.locationDepth)) {
    for (const [label, depth] of Object.entries(row.locationDepth)) {
      if (depth === 0 || depth === 1 || depth === 2) locationDepth[label] = depth;
    }
  }
  return {
    locations: row.locations.filter((label): label is string => typeof label === "string" && label.trim().length > 0),
    locationDepth,
    locationCounts,
    locationTotal: Math.max(0, Math.floor(row.locationTotal)),
  };
}

function parsePlaceMenus(row: object): HomeCountSnapshot["places"] {
  if (!("places" in row)) return null;
  const value = (row as { places?: unknown }).places;
  if (!value || typeof value !== "object") return null;
  const menus = value as { guest?: unknown; paid?: unknown };
  const guest = parseLocationMenu(menus.guest);
  const paid = parseLocationMenu(menus.paid);
  if (!guest || !paid) return null;
  return { guest, paid };
}

function parseEarlyByCategory(row: object): Record<string, number> | null {
  if (!("earlyByCategory" in row)) return null;
  const value = (row as { earlyByCategory?: unknown }).earlyByCategory;
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const counts: Record<string, number> = {};
  for (const [slug, count] of Object.entries(value)) {
    if (typeof count === "number" && Number.isFinite(count) && count > 0) counts[slug] = Math.floor(count);
  }
  return counts;
}

export function parseHomeCountSnapshot(value: unknown): HomeCountSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<HomeCountSnapshot>;
  if (row.v !== 1 || !Array.isArray(row.stamps) || typeof row.builtAt !== "number") return null;
  const employers = row.employers;
  if (!employers || typeof employers !== "object") return null;
  return {
    v: 1,
    builtAt: row.builtAt,
    sourceUpdatedAt: typeof row.sourceUpdatedAt === "string" ? row.sourceUpdatedAt : null,
    stamps: stampsFromBoard(row.stamps as CountCard[]),
    employers: {
      public: parseEmployers(employers.public),
      paid: parseEmployers(employers.paid),
    },
    earlyByCategory: parseEarlyByCategory(row),
    places: parsePlaceMenus(row),
  };
}

export function homeEmployersForTier(snapshot: HomeCountSnapshot, tier: BoardTier) {
  return tier === "paid" ? snapshot.employers.paid : snapshot.employers.public;
}

/**
 * A fresh snapshot answers the homepage counters.
 * The catalog loader runs only when that snapshot is missing or older than the board index.
 */
export async function resolveHomeBoard(args: {
  now: number;
  sourceUpdatedAt: string | null;
  snapshot: HomeCountSnapshot | null;
  tier: BoardTier;
  loadCards: () => Promise<{ cards: CountCard[]; builtAt: number; sourceUpdatedAt: string | null }>;
}) {
  const fresh =
    args.snapshot != null &&
    countSnapshotFresh({
      builtAt: args.snapshot.builtAt,
      sourceUpdatedAt: args.snapshot.sourceUpdatedAt,
      latestSourceUpdatedAt: args.sourceUpdatedAt,
      now: args.now,
    });
  if (fresh && args.snapshot) {
    const figures = homeBoardFigures(args.snapshot.stamps, args.tier, args.now);
    return {
      ...figures,
      employers: homeEmployersForTier(args.snapshot, args.tier),
      loadedCatalog: false,
      snapshot: args.snapshot,
    };
  }
  const loaded = await args.loadCards();
  const snapshot = snapshotFromCards(loaded.cards, loaded.builtAt, loaded.sourceUpdatedAt, args.now);
  const figures = homeBoardFigures(snapshot.stamps, args.tier, args.now);
  return {
    ...figures,
    employers: homeEmployersForTier(snapshot, args.tier),
    loadedCatalog: true,
    snapshot,
  };
}
