import { BOARD_INDEX_COALESCE_MS, BOARD_INDEX_MAX_AGE_MS } from "./boardIndexCoordinator";
import type { BoardTier } from "./boardAccess";
import { boardStripStats } from "./boardStrip";
import { topHiringEmployers, type HiringEmployer } from "./companyBoard";
import { categoryAvailability } from "./categories";
import { listingsForViewer } from "./listingWindow";

/** Fields the live counts need. The rest of a job card stays out of this snapshot. */
export type BoardCountStamp = {
  company?: string | null;
  timestamp?: number | null;
  publishedAt?: string | null;
  createdAt?: string | null;
  origin?: string | null;
};

export type HomeCountSnapshot = {
  v: 1;
  builtAt: number;
  sourceUpdatedAt: string | null;
  stamps: BoardCountStamp[];
  employers: { public: HiringEmployer[]; paid: HiringEmployer[] };
  /** Null until a snapshot is built with category titles. Counts are hidden roles per hub slug. */
  earlyByCategory: Record<string, number> | null;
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
      public: topHiringEmployers(listingsForViewer(cards, "guest", now), 20),
      paid: topHiringEmployers(listingsForViewer(cards, "paid", now), 20),
    },
    earlyByCategory: categoryAvailability(cards, "guest", now).early,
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
