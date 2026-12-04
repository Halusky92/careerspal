import { unstable_cache } from "next/cache";
import type { BoardTier } from "./boardAccess";
import { toBoardCard } from "./boardListQuery";
import { isPaidFeaturedListing, sortFeaturedJobs } from "./featuredListing";
import { companySpreadKey, spreadCompanies } from "./companySpread";
import { isPriorityListing, listingsForViewer } from "./listingWindow";
import { applyLiveBoardFilter, isLiveBoardJob } from "./liveBoard";
import { isOnNicheJob } from "./nicheScope";
import { supabaseAdmin } from "./supabaseAdmin";
import { mapSupabaseJob, type SupabaseJobRow } from "./supabaseJobs";
import type { Job } from "../types";

export type HomeAudience = "public" | "paid";

/** Homepage stack. Featured cards count toward this, and the rest fills it. */
export const HOME_STACK_COUNT = 10;

/** Card fields only. The posting body stays out of the homepage read. */
const HOME_CARD_SELECT =
  "id,title,location,remote_policy,type,salary,posted_at_text,timestamp,published_at,created_at,category,apply_url,company_website,logo_url,tags,tools,keywords,is_featured,status,plan_type,plan_price,origin,company_id,companies(name,slug,logo_url,website,verified)";

export function selectHomeCards(jobs: Job[], tier: BoardTier, now = Date.now()) {
  const live = listingsForViewer(jobs, tier, now)
    .filter((job) => isOnNicheJob(job))
    .sort((a, b) => {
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
  return [...featured, ...rest];
}

function cardsFromRows(rows: SupabaseJobRow[]) {
  const cards: Job[] = [];
  for (const row of rows) {
    if (!isLiveBoardJob(row)) continue;
    const mapped = mapSupabaseJob({ ...row, description: "" });
    if (!isOnNicheJob(mapped)) continue;
    cards.push(toBoardCard(mapped));
  }
  return cards;
}

async function readHomeCards(audience: HomeAudience) {
  if (!supabaseAdmin) return [] as Job[];
  const featuredQuery = applyLiveBoardFilter(
    supabaseAdmin
      .from("jobs")
      .select(HOME_CARD_SELECT)
      .eq("status", "published")
      .in("plan_type", ["Elite Managed", "Featured Pro"]),
  ).limit(20);
  const newestQuery = applyLiveBoardFilter(
    supabaseAdmin.from("jobs").select(HOME_CARD_SELECT).eq("status", "published").order("timestamp", { ascending: false }),
  ).limit(48);
  const [featured, newest] = await Promise.all([featuredQuery, newestQuery]);
  if (featured.error) throw new Error(featured.error.message);
  if (newest.error) throw new Error(newest.error.message);
  const byId = new Map<string, SupabaseJobRow>();
  const featuredRows = (featured.data || []) as unknown as SupabaseJobRow[];
  const newestRows = (newest.data || []) as unknown as SupabaseJobRow[];
  for (const row of [...featuredRows, ...newestRows]) {
    if (row?.id) byId.set(row.id, row);
  }
  return selectHomeCards(cardsFromRows([...byId.values()]), audience === "paid" ? "paid" : "guest");
}

/** Public visitors share one cache. Premium has its own, so a 24-hour role never lands in the guest list. */
export const loadHomeCards = unstable_cache(async (audience: HomeAudience) => readHomeCards(audience), ["home-cards-v1"], {
  revalidate: 60,
});
