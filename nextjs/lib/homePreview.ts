import { unstable_cache } from "next/cache";
import type { BoardTier } from "./boardAccess";
import { toBoardCard } from "./boardListQuery";
import { CATEGORY_HUBS, categoryCountsForJobs, resolveCategoryHub } from "./categories";
import { isPaidFeaturedListing, sortFeaturedJobs } from "./featuredListing";
import { jobListsUnitedStates, preferUnitedStates } from "./locationFilter";
import { companySpreadKey, spreadCompanies } from "./companySpread";
import { isPriorityListing, listingsForViewer } from "./listingWindow";
import { applyLiveBoardFilter, isLiveBoardJob } from "./liveBoard";
import { isListedOnNicheJob, isOnNicheJob } from "./nicheScope";
import { supabaseAdmin } from "./supabaseAdmin";
import { listingPayIsZero } from "./formatSalary";
import { mapSupabaseJob, type SupabaseJobRow } from "./supabaseJobs";
import type { Job } from "../types";

export type HomeAudience = "public" | "paid";

/** Homepage peek. Featured cards count toward this, and the rest fills it. */
export const HOME_STACK_COUNT = 5;

/** Card fields only. The posting body stays out of the homepage read. */
const HOME_CARD_SELECT =
  "id,title,location,remote_policy,type,salary,posted_at_text,timestamp,published_at,created_at,category,apply_url,company_website,logo_url,tags,tools,keywords,is_featured,status,plan_type,plan_price,origin,company_id,companies(name,slug,logo_url,website,verified)";

export function selectHomeCards(jobs: Job[], tier: BoardTier, now = Date.now()) {
  const live = listingsForViewer(jobs, tier, now)
    .filter((job) => isListedOnNicheJob(job))
    .sort((a, b) => {
      const country = Number(jobListsUnitedStates(b)) - Number(jobListsUnitedStates(a));
      if (country !== 0) return country;
      const priority = Number(isPriorityListing(b, now)) - Number(isPriorityListing(a, now));
      if (priority !== 0) return priority;
      return (b.timestamp ?? 0) - (a.timestamp ?? 0);
    });
  const featuredTake = tier === "paid" ? 3 : Math.min(3, live.length);
  const featured = sortFeaturedJobs(live.filter(isPaidFeaturedListing)).slice(0, featuredTake);
  const featuredIds = new Set(featured.map((job) => job.id));
  const featuredKeys = new Set(featured.map((job) => companySpreadKey(job)));
  const restRanked = spreadCompanies(live.filter((job) => !featuredIds.has(job.id)));
  const fresh = restRanked.filter((job) => !featuredKeys.has(companySpreadKey(job)));
  const again = restRanked.filter((job) => featuredKeys.has(companySpreadKey(job)));
  const rest = [...fresh, ...again].slice(0, Math.max(0, HOME_STACK_COUNT - featured.length));
  return preferUnitedStates([...featured, ...rest]);
}

/** True when the scanned board already has a full stack for every category chip. */
export function homeHubsCovered(
  jobs: Array<{ title?: string | null; category?: string | null }>,
  perHub = HOME_STACK_COUNT,
) {
  const counts = categoryCountsForJobs(jobs);
  return CATEGORY_HUBS.every((hub) => (counts[hub.slug] || 0) >= perHub);
}

/** Peek cards, plus enough roles in each hub for that chip to fill the stack. */
export function homeFilterPool<T extends { id?: string | null; title?: string | null; category?: string | null; timestamp?: number | null }>(
  jobs: T[],
  peek: T[],
  perHub = HOME_STACK_COUNT,
): T[] {
  const counts: Record<string, number> = {};
  const kept: T[] = [];
  const seen = new Set<string>();
  const push = (job: T) => {
    const id = job.id || "";
    if (!id || seen.has(id)) return;
    seen.add(id);
    kept.push(job);
    const slug = resolveCategoryHub(job)?.slug;
    if (slug) counts[slug] = (counts[slug] || 0) + 1;
  };
  for (const job of peek) push(job);
  const ranked = [...jobs].sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
  for (const job of ranked) {
    const slug = resolveCategoryHub(job)?.slug;
    if (!slug || (counts[slug] || 0) >= perHub) continue;
    push(job);
  }
  return kept;
}

function cardsFromRows(rows: SupabaseJobRow[]) {
  const cards: Job[] = [];
  for (const row of rows) {
    if (!isLiveBoardJob(row)) continue;
    const mapped = mapSupabaseJob({ ...row, description: "" });
    if (!isOnNicheJob(mapped) || listingPayIsZero(mapped)) continue;
    cards.push(toBoardCard(mapped));
  }
  return cards;
}

export type HomeCardLoad = { cards: Job[]; pool: Job[] };

async function readHomeCards(audience: HomeAudience): Promise<HomeCardLoad> {
  if (!supabaseAdmin) return { cards: [], pool: [] };
  const byId = new Map<string, SupabaseJobRow>();
  const add = (rows: SupabaseJobRow[]) => {
    for (const row of rows) {
      if (row?.id) byId.set(row.id, row);
    }
  };
  const tier = audience === "paid" ? "paid" : "guest";
  const featured = await applyLiveBoardFilter(
    supabaseAdmin
      .from("jobs")
      .select(HOME_CARD_SELECT)
      .eq("status", "published")
      .in("plan_type", ["Elite Managed", "Featured Pro"]),
  ).limit(20);
  if (featured.error) throw new Error(featured.error.message);
  add((featured.data || []) as unknown as SupabaseJobRow[]);

  const pageSize = 80;
  // Chips filter this pool. Keep reading until every hub can fill a stack, or the board ends.
  for (let offset = 0; offset < 960; offset += pageSize) {
    const page = await applyLiveBoardFilter(
      supabaseAdmin
        .from("jobs")
        .select(HOME_CARD_SELECT)
        .eq("status", "published")
        .order("timestamp", { ascending: false })
        .order("id", { ascending: true }),
    ).range(offset, offset + pageSize - 1);
    if (page.error) throw new Error(page.error.message);
    const batch = (page.data || []) as unknown as SupabaseJobRow[];
    add(batch);
    const pool = cardsFromRows([...byId.values()]);
    const picked = selectHomeCards(pool, tier);
    const boardEnded = batch.length < pageSize;
    if ((picked.length >= HOME_STACK_COUNT && homeHubsCovered(pool)) || boardEnded) {
      return { cards: picked, pool: homeFilterPool(pool, picked) };
    }
  }
  const pool = cardsFromRows([...byId.values()]);
  const picked = selectHomeCards(pool, tier);
  return { cards: picked, pool: homeFilterPool(pool, picked) };
}

/** Public visitors share one cache. Premium has its own, so a 24-hour role never lands in the guest list. */
export const loadHomeCards = unstable_cache(async (audience: HomeAudience) => readHomeCards(audience), ["home-cards-v6"], {
  revalidate: 60,
});
