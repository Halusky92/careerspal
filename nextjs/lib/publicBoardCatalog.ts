import { randomUUID } from "crypto";
import { unstable_cache } from "next/cache";
import type { Job } from "../types";
import type { BoardTier } from "./boardAccess";
import { coordinateBoardBuild } from "./boardIndexCoordinator";
import { addJobToCompany, type BoardCompany, type HiringEmployer } from "./companyBoard";
import { createCompanySlug, createJobSlug } from "./jobs";
import { publicJobPostingLd } from "./jobPostingLd";
import { getCanonicalSiteUrl } from "./alerts/siteUrl";
import {
  countSnapshotFresh,
  homeBoardFigures,
  homeEmployersForTier,
  earlyByCategoryFromJobs,
  parseHomeCountSnapshot,
  locationMenuFor,
  snapshotFromCards,
  type HomeCountSnapshot,
  type StoredLocationMenu,
} from "./homeBoardCounts";
import { applyLiveBoardFilter, isLiveBoardJob } from "./liveBoard";
import { isOnNicheJob } from "./nicheScope";
import { jobIsUnitedStatesMarket } from "./unitedStatesMarket";
import { supabaseAdmin } from "./supabaseAdmin";
import { listingPayIsZero } from "./formatSalary";
import {
  lastBuiltSalaryBoardJobs,
  rememberSalaryBoardJobsFromBoardRows,
  writeSharedSalarySnapshot,
} from "./salaryBoardCache";
import { mapSupabaseJob, type SupabaseJobRow } from "./supabaseJobs";
import { BOARD_INDEX_REVALIDATE_SECONDS, toBoardCard } from "./boardListQuery";
import { publicBoardHeaderStats, type BoardStripStats } from "./boardStrip";

type AdminSb = NonNullable<typeof supabaseAdmin>;

const INDEX_PAGE = 200;
const INDEX_MAX_ROWS = 20000;

/** Card columns. The posting body is read once while the index is built, then dropped. */
export const BOARD_CARD_SELECT =
  "id,title,location,remote_policy,type,salary,salary_min,salary_max,salary_currency,posted_at_text,timestamp,published_at,created_at,updated_at,category,apply_url,company_website,logo_url,tags,tools,keywords,match_score,is_featured,status,plan_type,plan_price,plan_currency,origin,company_id,companies(name,slug,logo_url,website,description,verified,location)";

const companyOf = (row: SupabaseJobRow & { companies?: { location?: string | null } | null }) => {
  const rel = row.companies as { location?: string | null } | { location?: string | null }[] | null | undefined;
  return Array.isArray(rel) ? rel[0] : rel;
};

async function descriptionsFor(sb: AdminSb, ids: string[]) {
  const found = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const { data, error } = await sb.from("jobs").select("id,description").in("id", chunk);
    if (error) return found;
    for (const row of data || []) {
      if (row?.id) found.set(String(row.id), String(row.description || ""));
    }
  }
  return found;
}

/** Pages the live published table, keeps niche rows, and stores cards without descriptions. */
export async function loadBoardIndex(sb: AdminSb): Promise<Job[]> {
  const rows: Array<SupabaseJobRow & { updated_at?: string | null; company_id?: string | null }> = [];
  for (let offset = 0; offset < INDEX_MAX_ROWS; offset += INDEX_PAGE) {
    const { data, error } = await applyLiveBoardFilter(
      sb
        .from("jobs")
        .select(BOARD_CARD_SELECT)
        .eq("status", "published")
        .order("timestamp", { ascending: false })
        .order("id", { ascending: true }),
    ).range(offset, offset + INDEX_PAGE - 1);
    if (error) throw new Error(error.message);
    const page = (data as unknown as typeof rows | null) || [];
    rows.push(...page);
    if (page.length < INDEX_PAGE) break;
  }
  const descriptions = await descriptionsFor(
    sb,
    rows.map((row) => row.id),
  );
  rememberSalaryBoardJobsFromBoardRows(rows, descriptions);
  const cards: Job[] = [];
  for (const row of rows) {
    if (!isLiveBoardJob(row)) continue;
    const company = companyOf(row);
    const mapped = mapSupabaseJob({ ...row, description: descriptions.get(row.id) || "" });
    if (!isOnNicheJob(mapped) || listingPayIsZero(mapped)) continue;
    const card = toBoardCard(mapped);
    card.unitedStatesMarket = jobIsUnitedStatesMarket(mapped);
    card.offersGoogleJobPosting = Boolean(
      publicJobPostingLd(mapped, `${getCanonicalSiteUrl()}/jobs/${createJobSlug({ id: mapped.id, title: mapped.title || "role" })}`),
    );
    card.updatedAt = row.updated_at || undefined;
    card.companyLocation = company?.location || undefined;
    card.companyId = card.companyId || row.company_id || undefined;
    cards.push(card);
  }
  return cards;
}

const SNAPSHOT_ID = "public";

type SnapshotMeta = {
  builtAt: number;
  sourceUpdatedAt: string | null;
  leaseUntil: number;
  payload: Job[] | null;
};

let leaseMode: "unknown" | "on" | "off" = "unknown";
let countsColumn: "unknown" | "on" | "off" = "unknown";
let localCards: { builtAt: number; loadedAt: number; cards: Job[] } | null = null;
let countMemory: { loadedAt: number; snap: HomeCountSnapshot } | null = null;
const MEMORY_FRESH_MS = 45_000;
let localFlight: Promise<Job[]> | null = null;
let catalogAdminOverride: AdminSb | null | undefined;
let payloadReads = 0;
let testCatalogCache: ((read: () => Promise<Job[]>) => Promise<Job[]>) | null = null;
let lastServedGeneration = 0;

/** Tag for the shared public catalog. Invalidated when a role is published, rejected, or closed. */
export const PUBLIC_BOARD_CATALOG_TAG = "public-board-catalog";

function catalogAdmin(): AdminSb | null {
  return catalogAdminOverride !== undefined ? catalogAdminOverride : supabaseAdmin;
}

function rememberLocalCards(cards: Job[], builtAt?: number) {
  localCards = {
    builtAt: builtAt && builtAt > 0 ? builtAt : localCards?.builtAt || Date.now(),
    loadedAt: Date.now(),
    cards,
  };
}

const missingLease = (error: { code?: string; message?: string } | null) => {
  const code = error?.code || "";
  const message = (error?.message || "").toLowerCase();
  return code === "42P01" || code === "PGRST202" || code === "PGRST205" || message.includes("board_index");
};

const missingCountsColumn = (error: { code?: string; message?: string } | null) => {
  const code = error?.code || "";
  const message = (error?.message || "").toLowerCase();
  return code === "42703" || code === "PGRST204" || (message.includes("counts") && message.includes("column"));
};

async function latestJobUpdate(sb: AdminSb) {
  // jobs.updated_at moves on catalog writes. View, match, and last-seen stamps leave it unchanged.
  const { data, error } = await sb.from("jobs").select("updated_at").order("updated_at", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  const value = data?.[0]?.updated_at;
  return typeof value === "string" && value ? value : null;
}

function metaFrom(row: {
  built_at?: string | null;
  source_updated_at?: string | null;
  lease_until?: string | null;
  payload?: Job[] | null;
} | null): SnapshotMeta {
  return {
    builtAt: row?.built_at ? Date.parse(row.built_at) || 0 : 0,
    sourceUpdatedAt: row?.source_updated_at || null,
    leaseUntil: row?.lease_until ? Date.parse(row.lease_until) || 0 : 0,
    payload: Array.isArray(row?.payload) ? row.payload : null,
  };
}

async function readSnapshot(sb: AdminSb, withPayload: boolean): Promise<SnapshotMeta | "off"> {
  const select = withPayload ? "payload,built_at,source_updated_at,lease_until" : "built_at,source_updated_at,lease_until";
  if (withPayload) payloadReads += 1;
  const { data, error } = await sb.from("board_index_snapshot").select(select).eq("id", SNAPSHOT_ID).maybeSingle();
  if (error) {
    if (missingLease(error)) {
      leaseMode = "off";
      return "off";
    }
    throw new Error(error.message);
  }
  leaseMode = "on";
  return metaFrom((data || null) as Parameters<typeof metaFrom>[0]);
}

/**
 * Snapshot generation id. Metadata only: this does not read the board payload.
 * Isolate memory is ignored so a count cannot keep a previous generation id.
 */
export async function readBoardSnapshotGeneration(): Promise<number> {
  return currentBoardGeneration();
}

/**
 * True when the stored snapshot still covers the latest catalog write.
 * View, match, and last-seen stamps do not move jobs.updated_at.
 */
export async function publicCatalogSnapshotIsCurrent(): Promise<boolean> {
  const sb = catalogAdmin();
  if (!sb) return true;
  try {
    const [source, meta] = await Promise.all([latestJobUpdate(sb), readSnapshot(sb, false)]);
    if (meta === "off") return true;
    if (!(meta.builtAt > 0)) return false;
    return (meta.sourceUpdatedAt || "") >= (source || "");
  } catch {
    return false;
  }
}

/** Drop isolate catalog memory so the next public read cannot reuse a previous generation. */
export function clearPublicBoardCatalogMemory() {
  localCards = null;
  countMemory = null;
  localFlight = null;
}

async function currentBoardGeneration(): Promise<number> {
  const sb = catalogAdmin();
  if (!sb) return localCards?.builtAt || 0;
  if (leaseMode === "off") return localCards?.builtAt || 0;
  try {
    const [source, meta] = await Promise.all([latestJobUpdate(sb), readSnapshot(sb, false)]);
    if (meta === "off") return localCards?.builtAt || 0;
    const now = Date.now();
    const covers = (meta.sourceUpdatedAt || "") >= (source || "");
    const age = now - meta.builtAt;
    const fresh = meta.builtAt > 0 && age < 300_000 && covers;
    const coalesced = meta.builtAt > 0 && age < 15_000 && !covers;
    if (fresh || coalesced) return meta.builtAt;
    await getBoardCatalog();
    return localCards?.builtAt || meta.builtAt || 0;
  } catch (error) {
    if (missingLease(error as { code?: string; message?: string })) return localCards?.builtAt || 0;
    return localCards?.builtAt || 0;
  }
}

async function noteServedCatalogGeneration(generation: number) {
  if (!(generation > 0)) return;
  const previous = lastServedGeneration;
  lastServedGeneration = generation;
  if (!(previous > 0) || previous === generation) return;
  try {
    const { invalidatePublicBoardCatalog } = await import("./publicBoardInvalidation");
    await invalidatePublicBoardCatalog();
    lastServedGeneration = generation;
  } catch {
    // The new generation is already loaded. A failed invalidation still serves that generation.
  }
}

function localSingleFlight(sb: AdminSb) {
  if (localCards && Date.now() - localCards.builtAt < 300_000) return Promise.resolve(localCards.cards);
  if (!localFlight) {
    localFlight = loadBoardIndex(sb)
      .then((cards) => {
        const builtAt = Date.now();
        localCards = { builtAt, loadedAt: builtAt, cards };
        rememberBoardCounts(cards, builtAt, null);
        return cards;
      })
      .finally(() => {
        localFlight = null;
      });
  }
  return localFlight;
}

function projectHomeBoard(snap: HomeCountSnapshot, tier: BoardTier, now: number) {
  return {
    ...homeBoardFigures(snap.stamps, tier, now),
    premium: homeBoardFigures(snap.stamps, "paid", now).active,
    employers: homeEmployersForTier(snap, tier),
    earlyByCategory: snap.earlyByCategory,
    header: publicBoardHeaderStats(snap.stamps, now),
    locationMenu: tier === "paid" ? snap.places?.paid ?? null : snap.places?.guest ?? null,
  };
}

/** Older count snapshots omit the category split or the place menu. One catalog read fills both, then one write keeps them. */
async function projectReady(snap: HomeCountSnapshot, tier: BoardTier, now: number) {
  let next = snap;
  if (!next.earlyByCategory || !next.places) {
    try {
      const cards = await loadCachedBoardCatalog();
      next = {
        ...next,
        earlyByCategory: next.earlyByCategory || earlyByCategoryFromJobs(cards, now),
        places: next.places || {
          guest: locationMenuFor(cards, "guest", now),
          paid: locationMenuFor(cards, "paid", now),
        },
      };
      countMemory = { loadedAt: now, snap: next };
      if (supabaseAdmin) void writeBoardCounts(supabaseAdmin, next);
    } catch {
      // The headline counts live on the stamps. A catalog miss must not hide them.
      return projectHomeBoard(next, tier, now);
    }
  }
  return projectHomeBoard(next, tier, now);
}

function rememberBoardCounts(cards: Job[], builtAt: number, sourceUpdatedAt: string | null) {
  if (!(builtAt > 0)) return;
  if (countMemory?.snap.builtAt === builtAt && (countMemory.snap.sourceUpdatedAt || "") === (sourceUpdatedAt || "")) return;
  const snap = snapshotFromCards(cards, builtAt, sourceUpdatedAt, Date.now());
  countMemory = { loadedAt: Date.now(), snap };
  if (countsColumn === "off" || !supabaseAdmin) return;
  void writeBoardCounts(supabaseAdmin, snap);
}

async function writeBoardCounts(sb: AdminSb, snap: HomeCountSnapshot) {
  if (countsColumn === "off") return;
  const { error } = await sb.from("board_index_snapshot").update({ counts: snap }).eq("id", SNAPSHOT_ID);
  if (!error) {
    countsColumn = "on";
    return;
  }
  if (missingCountsColumn(error)) {
    countsColumn = "off";
    return;
  }
}

async function readCountsMeta(sb: AdminSb): Promise<{ builtAt: number; sourceUpdatedAt: string | null; snap: HomeCountSnapshot | null } | "off"> {
  const select = countsColumn === "off" ? "built_at,source_updated_at" : "built_at,source_updated_at,counts";
  const { data, error } = await sb.from("board_index_snapshot").select(select).eq("id", SNAPSHOT_ID).maybeSingle();
  if (error) {
    if (missingCountsColumn(error) && countsColumn !== "off") {
      countsColumn = "off";
      return readCountsMeta(sb);
    }
    if (missingLease(error)) {
      leaseMode = "off";
      return "off";
    }
    throw new Error(error.message);
  }
  if (countsColumn !== "off") countsColumn = "on";
  const row = (data || null) as { built_at?: string | null; source_updated_at?: string | null; counts?: unknown } | null;
  return {
    builtAt: row?.built_at ? Date.parse(row.built_at) || 0 : 0,
    sourceUpdatedAt: row?.source_updated_at || null,
    snap: countsColumn === "off" ? null : parseHomeCountSnapshot(row?.counts),
  };
}

/**
 * Homepage active-job and company totals.
 * A fresh `counts` snapshot is one small read. The full catalog is loaded only to fill a missing snapshot.
 * `fillCatalog: false` never opens that catalog. The first screen uses the stored snapshot as it is.
 */
export async function loadHomeBoardSnapshot(
  tier: BoardTier,
  options?: { fillCatalog?: boolean },
): Promise<{
  active: number;
  companies: number;
  premium: number;
  employers: HiringEmployer[];
  earlyByCategory: Record<string, number> | null;
  header: BoardStripStats | null;
  locationMenu: StoredLocationMenu | null;
}> {
  const fillCatalog = options?.fillCatalog !== false;
  const now = Date.now();
  const empty = {
    active: 0,
    companies: 0,
    premium: 0,
    employers: [] as HiringEmployer[],
    earlyByCategory: null,
    header: null as BoardStripStats | null,
    locationMenu: null,
  };
  const show = (snap: HomeCountSnapshot) =>
    fillCatalog ? projectReady(snap, tier, now) : projectHomeBoard(snap, tier, now);
  if (countMemory && now - countMemory.loadedAt < MEMORY_FRESH_MS) return show(countMemory.snap);
  const sb = catalogAdmin();
  if (!sb) return empty;
  let source: string | null = null;
  let builtAtKey = "0";
  let stale: HomeCountSnapshot | null = null;
  if (countMemory) stale = countMemory.snap;
  if (leaseMode !== "off") {
    try {
      try {
        source = await latestJobUpdate(sb);
      } catch (error) {
        if (missingLease(error as { code?: string; message?: string })) throw error;
        // A failed freshness read still leaves the stored counts usable.
      }
      const meta = await readCountsMeta(sb);
      if (meta !== "off") {
        builtAtKey = String(meta.builtAt || 0);
        const stored = meta.snap;
        if (stored) stale = stored;
        if (
          stored &&
          countSnapshotFresh({
            builtAt: stored.builtAt,
            sourceUpdatedAt: stored.sourceUpdatedAt,
            latestSourceUpdatedAt: source,
            now,
          })
        ) {
          countMemory = { loadedAt: now, snap: stored };
          return show(stored);
        }
        if (
          countMemory &&
          countSnapshotFresh({
            builtAt: countMemory.snap.builtAt,
            sourceUpdatedAt: countMemory.snap.sourceUpdatedAt,
            latestSourceUpdatedAt: source,
            now,
          })
        ) {
          return show(countMemory.snap);
        }
      }
    } catch (error) {
      if (!missingLease(error as { code?: string; message?: string })) {
        // Keep going so a snapshot or catalog fallback can still fill the header.
      }
    }
  }
  const fromStored = async () => {
    const snap = stale || countMemory?.snap || null;
    if (!snap) return null;
    try {
      return await show(snap);
    } catch {
      return projectHomeBoard(snap, tier, now);
    }
  };
  if (!fillCatalog) {
    return (await fromStored()) ?? empty;
  }
  try {
    const filled = parseHomeCountSnapshot(await fillHomeCountSnapshot(builtAtKey, source || ""));
    if (countMemory && now - countMemory.loadedAt < MEMORY_FRESH_MS) return projectReady(countMemory.snap, tier, now);
    if (filled) {
      countMemory = { loadedAt: now, snap: filled };
      void writeBoardCounts(sb, filled);
      return projectReady(filled, tier, now);
    }
  } catch {
    // Catalog refill failed. The last stored snapshot still has the live headline counts.
  }
  const kept = await fromStored();
  if (kept) return kept;
  try {
    const cards = await loadCachedBoardCatalog();
    if (cards.length > 0) {
      const snap = snapshotFromCards(cards, Date.now(), source, now);
      countMemory = { loadedAt: now, snap };
      return projectHomeBoard(snap, tier, now);
    }
  } catch {
    // Leave the header empty only when every count source is gone.
  }
  return empty;
}

/** Counts for the first homepage response. A miss reads the stored snapshot and does not open the job catalog. */
export const loadCachedHomeBoard = unstable_cache(
  async () => loadHomeBoardSnapshot("guest", { fillCatalog: false }),
  ["home-board-shell-v1"],
  { revalidate: 60 },
);

async function buildSharedIndex(sb: AdminSb, source: string | null) {
  const owner = randomUUID();
  const result = await coordinateBoardBuild<Job[]>({
    now: Date.now(),
    sourceUpdatedAt: source,
    read: async () => {
      const meta = await readSnapshot(sb, true);
      if (meta === "off") return { payload: null, builtAt: 0, sourceUpdatedAt: null, leaseUntil: 0 };
      return meta;
    },
    claim: async () => {
      const { data, error } = await sb.rpc("board_index_claim", { owner, seconds: 180 });
      if (error) throw error;
      return data === true;
    },
    build: () => loadBoardIndex(sb),
    write: async (cards, builtAt, sourceUpdatedAt) => {
      const counts = snapshotFromCards(cards, builtAt, sourceUpdatedAt, Date.now());
      const row = {
        payload: cards,
        built_at: new Date(builtAt).toISOString(),
        source_updated_at: sourceUpdatedAt,
      };
      const save = (values: typeof row & { counts?: typeof counts }) =>
        sb.from("board_index_snapshot").update(values).eq("id", SNAPSHOT_ID).eq("lease_owner", owner).select("id");
      let saved = countsColumn === "off" ? await save(row) : await save({ ...row, counts });
      if (saved.error && missingCountsColumn(saved.error) && countsColumn !== "off") {
        countsColumn = "off";
        saved = await save(row);
      } else if (!saved.error && countsColumn !== "off") {
        countsColumn = "on";
      }
      if (saved.error) throw new Error(saved.error.message);
      if (!saved.data?.length) throw new Error("Board index lease was lost before the snapshot was saved.");
      localCards = { builtAt, loadedAt: Date.now(), cards };
      rememberBoardCounts(cards, builtAt, sourceUpdatedAt);
      const salaryJobs = lastBuiltSalaryBoardJobs();
      if (salaryJobs) {
        try {
          await writeSharedSalarySnapshot(sb, salaryJobs, builtAt);
        } catch {
          // The board snapshot is already saved. Salary pages can rebuild on their own.
        }
      }
    },
    release: async () => {
      await sb.rpc("board_index_release", { owner });
    },
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  });
  return result.value;
}

function withoutZeroPay(cards: Job[]): Job[] {
  return cards.filter((job) => !listingPayIsZero(job));
}

/** Live snapshot read. Public pages and APIs should use loadCachedBoardCatalog. */
export async function getBoardCatalog() {
  const sb = catalogAdmin();
  if (!sb) return [] as Job[];
  if (localCards && Date.now() - localCards.loadedAt < MEMORY_FRESH_MS) return withoutZeroPay(localCards.cards);
  if (leaseMode === "off") return localSingleFlight(sb);
  try {
    const [source, meta] = await Promise.all([latestJobUpdate(sb), readSnapshot(sb, false)]);
    if (meta === "off") return localSingleFlight(sb);
    const now = Date.now();
    const covers = (meta.sourceUpdatedAt || "") >= (source || "");
    const age = now - meta.builtAt;
    const fresh = meta.builtAt > 0 && age < 300_000 && covers;
    const coalesced = meta.builtAt > 0 && age < 15_000 && !covers;
    const knowsPosting = (cards: Job[]) =>
      cards.length === 0 ||
      (cards.some((job) => Object.prototype.hasOwnProperty.call(job, "offersGoogleJobPosting")) &&
        cards.some((job) => Object.prototype.hasOwnProperty.call(job, "unitedStatesMarket")));
    if ((fresh || coalesced) && localCards?.builtAt === meta.builtAt && knowsPosting(localCards.cards)) {
      return withoutZeroPay(localCards.cards);
    }
    if (fresh || coalesced) {
      const full = await readSnapshot(sb, true);
      const cards = withoutZeroPay(full === "off" ? [] : full.payload || []);
      if (!knowsPosting(cards)) return buildSharedIndex(sb, source);
      rememberLocalCards(cards, meta.builtAt);
      rememberBoardCounts(cards, meta.builtAt, meta.sourceUpdatedAt);
      return cards;
    }
    return buildSharedIndex(sb, source);
  } catch (error) {
    if (missingLease(error as { code?: string; message?: string })) return localSingleFlight(sb);
    throw error;
  }
}

/**
 * One board for every category and profession page.
 * A hit reads snapshot metadata for the current generation, then reuses that generation's cards.
 * Cold isolates reuse this Next data cache instead of selecting the 1.3 MB snapshot payload.
 */
const readCachedBoardCatalog = unstable_cache(
  async (generationKey: string) => {
    void generationKey;
    return getBoardCatalog();
  },
  ["public-board-catalog-v2"],
  {
    revalidate: BOARD_INDEX_REVALIDATE_SECONDS,
    tags: [PUBLIC_BOARD_CATALOG_TAG],
  },
);

async function readBoardCatalogThroughCache(generation: number): Promise<Job[]> {
  if (testCatalogCache) return testCatalogCache(() => getBoardCatalog());
  return readCachedBoardCatalog(String(generation || 0));
}

export async function loadCachedBoardCatalog(): Promise<Job[]> {
  const generation = await currentBoardGeneration();
  if (
    localCards &&
    localCards.builtAt === generation &&
    Date.now() - localCards.loadedAt < MEMORY_FRESH_MS
  ) {
    await noteServedCatalogGeneration(generation);
    return withoutZeroPay(localCards.cards);
  }
  try {
    const cards = await readBoardCatalogThroughCache(generation);
    if (Array.isArray(cards) && cards.length > 0) {
      rememberLocalCards(cards, generation || localCards?.builtAt);
      await noteServedCatalogGeneration(generation || localCards?.builtAt || 0);
      return withoutZeroPay(cards);
    }
    // An empty cached board can outlive a recovered catalog. Read live before
    // treating the board as empty.
    try {
      const live = await getBoardCatalog();
      if (live.length > 0) {
        await noteServedCatalogGeneration(localCards?.builtAt || generation);
        return live;
      }
    } catch {
      // Keep the empty cached result when the live read also fails.
    }
    return Array.isArray(cards) ? cards : [];
  } catch {
    try {
      const live = await getBoardCatalog();
      await noteServedCatalogGeneration(localCards?.builtAt || generation);
      return live;
    } catch {
      return [];
    }
  }
}

/** Test seam. Production keeps the module Supabase client and the Next data cache. */
export function bindBoardCatalogForTests(
  sb: AdminSb | null,
  cache?: ((read: () => Promise<Job[]>) => Promise<Job[]>) | null,
) {
  catalogAdminOverride = sb;
  testCatalogCache = cache === undefined ? testCatalogCache : cache;
  leaseMode = "unknown";
  countsColumn = "unknown";
  localCards = null;
  countMemory = null;
  localFlight = null;
  payloadReads = 0;
  lastServedGeneration = 0;
}

export function resetBoardCatalogForTests() {
  catalogAdminOverride = undefined;
  testCatalogCache = null;
  leaseMode = "unknown";
  countsColumn = "unknown";
  localCards = null;
  countMemory = null;
  localFlight = null;
  payloadReads = 0;
  lastServedGeneration = 0;
}

export function clearBoardCatalogMemoryForTests() {
  localCards = null;
  localFlight = null;
}

export function boardSnapshotPayloadReads() {
  return payloadReads;
}

/** In-process catalog from the last successful read. Empty when this worker has not loaded one. */
export function lastGoodBoardCatalog(): Job[] {
  if (!localCards?.cards?.length) return [];
  return withoutZeroPay(localCards.cards);
}

/**
 * Last stored board snapshot. This does not rebuild the index, so a slow jobs
 * table cannot pin the caller on a full catalog rebuild.
 */
export async function loadLastGoodBoardCatalog(): Promise<Job[]> {
  const memory = lastGoodBoardCatalog();
  if (memory.length > 0) return memory;
  const sb = catalogAdmin();
  if (!sb) return memory;
  try {
    const full = await readSnapshot(sb, true);
    if (full !== "off" && Array.isArray(full.payload) && full.payload.length > 0) {
      const cards = withoutZeroPay(full.payload);
      if (cards.length > 0) {
        rememberLocalCards(full.payload, full.builtAt || Date.now());
        return cards;
      }
    }
  } catch {
    // The in-memory catalog is still usable when the snapshot read fails.
  }
  return memory;
}

/** One shared fill per index generation. A hit does not read the job payload. */
const fillHomeCountSnapshot = unstable_cache(
  async (builtAtKey: string, sourceKey: string) => {
    const cards = await getBoardCatalog();
    const parsed = Number(builtAtKey);
    const builtAt = localCards?.builtAt || (Number.isFinite(parsed) && parsed > 0 ? parsed : Date.now());
    return snapshotFromCards(cards, builtAt, sourceKey || null, Date.now());
  },
  ["home-board-counts-v1"],
  { revalidate: BOARD_INDEX_REVALIDATE_SECONDS },
);

/** Same sanitizer the ILIKE search has always used. Wildcards stay out of the pattern. */
export function sanitizeDescriptionQuery(query: string) {
  return query.replace(/[%_\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

/** Description matches for the search route. The board response still omits the posting body. */
export async function descriptionMatchIds(query: string) {
  const ids = new Set<string>();
  const sb = catalogAdmin();
  if (!sb) return ids;
  const safe = sanitizeDescriptionQuery(query);
  if (safe.length < 2) return ids;
  for (let from = 0; from < 2000; from += 500) {
    const { data, error } = await sb
      .from("jobs")
      .select("id")
      .eq("status", "published")
      .ilike("description", `%${safe}%`)
      .range(from, from + 499);
    if (error) return ids;
    for (const row of data || []) ids.add(String(row.id || ""));
    if (!data || data.length < 500) break;
  }
  ids.delete("");
  return ids;
}

export function companiesFromBoard(jobs: Job[]): BoardCompany[] {
  const map = new Map<string, BoardCompany>();
  for (const job of jobs) {
    const name = (job.company || "").trim();
    if (!name) continue;
    const slug = ((job.companySlug || "").trim() || createCompanySlug({ name })).trim();
    const id = (job.companyId || slug || name).trim();
    if (!id || !slug) continue;
    const next = addJobToCompany(map.get(id), {
      id,
      name,
      slug,
      logoUrl: job.logo || null,
      website: job.companyWebsite || null,
      description: job.companyDescription || null,
      location: job.companyLocation || null,
      verified: job.companyVerified ?? null,
      jobTitle: job.title,
      jobCategory: job.category,
      jobLocation: job.location,
      jobRemotePolicy: job.remotePolicy,
      jobSalary: job.salary,
      jobDescription: job.description,
    });
    map.set(id, next);
  }
  return [...map.values()]
    .map((company) => {
      const { salaryTexts: _texts, ...rest } = company as BoardCompany & { salaryTexts?: string[] };
      return rest;
    })
    .sort((a, b) => b.liveRoles - a.liveRoles || a.name.localeCompare(b.name));
}
