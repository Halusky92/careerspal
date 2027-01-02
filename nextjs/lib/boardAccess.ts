import {
  LIVE_PREMIUM_MONTHLY_CENTS,
  LIVE_PREMIUM_QUARTERLY_CENTS,
  LIVE_PREMIUM_YEARLY_CENTS,
  activePremiumCatalog,
  premiumCatalogPublicPlans,
  premiumKnownAmountInterval,
  premiumSalesPreviewEnabled,
  premiumStripeRecurring,
} from "./premiumCatalog";

export function boardCapsEnabled(flag = process.env.BOARD_PREMIUM_CAPS) {
  return flag === "1";
}

export function premiumCheckoutAllowed(stripeKey?: string | null) {
  return (stripeKey || "").startsWith("sk_test_");
}

type PremiumEnv = {
  STRIPE_PREMIUM_SECRET_KEY?: string;
  STRIPE_SECRET_KEY?: string;
  PREMIUM_LIVE?: string;
  PREMIUM_CHECKOUT?: string;
  PREMIUM_LIVE_EMAIL?: string;
  STRIPE_PREMIUM_PRICE_ID?: string;
  STRIPE_BOARD_PRICE_ID?: string;
  STRIPE_PREMIUM_YEARLY_PRICE_ID?: string;
  STRIPE_PREMIUM_QUARTERLY_PRICE_ID?: string;
  STRIPE_BOARD_YEARLY_PRICE_ID?: string;
  STRIPE_BOARD_QUARTERLY_PRICE_ID?: string;
  STRIPE_BOARD_YEARLY_INTRO_COUPON?: string;
  STRIPE_BOARD_QUARTERLY_INTRO_COUPON?: string;
  PREMIUM_SALES_PREVIEW?: string;
  VERCEL_ENV?: string;
  STAGING?: string;
};

function premiumEnv(env?: PremiumEnv): PremiumEnv {
  if (env) return env;
  return {
    STRIPE_PREMIUM_SECRET_KEY: process.env.STRIPE_PREMIUM_SECRET_KEY,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    PREMIUM_LIVE: process.env.PREMIUM_LIVE,
    PREMIUM_CHECKOUT: process.env.PREMIUM_CHECKOUT,
    PREMIUM_LIVE_EMAIL: process.env.PREMIUM_LIVE_EMAIL,
    STRIPE_PREMIUM_PRICE_ID: process.env.STRIPE_PREMIUM_PRICE_ID,
    STRIPE_BOARD_PRICE_ID: process.env.STRIPE_BOARD_PRICE_ID,
    STRIPE_PREMIUM_YEARLY_PRICE_ID: process.env.STRIPE_PREMIUM_YEARLY_PRICE_ID,
    STRIPE_PREMIUM_QUARTERLY_PRICE_ID: process.env.STRIPE_PREMIUM_QUARTERLY_PRICE_ID,
    STRIPE_BOARD_YEARLY_PRICE_ID: process.env.STRIPE_BOARD_YEARLY_PRICE_ID,
    STRIPE_BOARD_QUARTERLY_PRICE_ID: process.env.STRIPE_BOARD_QUARTERLY_PRICE_ID,
    STRIPE_BOARD_YEARLY_INTRO_COUPON: process.env.STRIPE_BOARD_YEARLY_INTRO_COUPON,
    STRIPE_BOARD_QUARTERLY_INTRO_COUPON: process.env.STRIPE_BOARD_QUARTERLY_INTRO_COUPON,
    PREMIUM_SALES_PREVIEW: process.env.PREMIUM_SALES_PREVIEW,
    VERCEL_ENV: process.env.VERCEL_ENV,
    STAGING: process.env.STAGING,
  };
}

/** Live Premium uses its own key. The shared employer key is used only while it is still a test key. */
export function resolvePremiumStripeKey(env?: PremiumEnv) {
  env = premiumEnv(env);
  const dedicated = (env.STRIPE_PREMIUM_SECRET_KEY || "").trim();
  const shared = (env.STRIPE_SECRET_KEY || "").trim();
  if (dedicated.startsWith("sk_live_") && env.PREMIUM_LIVE === "1") return dedicated;
  if (dedicated.startsWith("sk_test_")) return dedicated;
  if (shared.startsWith("sk_test_")) return shared;
  return "";
}

export function premiumCheckoutOpen(
  flag = process.env.PREMIUM_CHECKOUT,
  stripeKey = process.env.STRIPE_SECRET_KEY,
  liveFlag = process.env.PREMIUM_LIVE,
) {
  if (flag !== "1") return false;
  if ((stripeKey || "").startsWith("sk_test_")) return true;
  return (stripeKey || "").startsWith("sk_live_") && liveFlag === "1";
}

/** Live checkout requires the server-verified signed-in email. Test checkout stays open for staging. */
export function premiumLiveBuyerAllowed(
  email: string | null | undefined,
  stripeKey: string | null | undefined,
) {
  if (!(stripeKey || "").startsWith("sk_live_")) return true;
  return Boolean((email || "").trim());
}

const ACTIVE_PREMIUM_SUBSCRIPTION = new Set(["active", "trialing", "past_due"]);

/** A second checkout must not open while this account already has a live Premium subscription. */
export function premiumSubscriptionBlocksNewCheckout(statuses: Array<string | null | undefined>) {
  return statuses.some((status) => ACTIVE_PREMIUM_SUBSCRIPTION.has((status || "").trim()));
}

export type PremiumInterval = "month" | "quarter" | "year";

export const PREMIUM_UNIT_AMOUNT = LIVE_PREMIUM_MONTHLY_CENTS;
export const PREMIUM_QUARTERLY_UNIT_AMOUNT = LIVE_PREMIUM_QUARTERLY_CENTS;
export const PREMIUM_YEARLY_UNIT_AMOUNT = LIVE_PREMIUM_YEARLY_CENTS;
export const PREMIUM_CURRENCY = "usd";

/** Missing interval stays monthly. Quarter is a live Premium plan. */
export function premiumIntervalFromBody(value: unknown, env?: PremiumEnv): PremiumInterval | null {
  if (value == null || value === "") return "month";
  if (value === "month" || value === "year" || value === "quarter") {
    const catalog = activePremiumCatalog(env || premiumEnv());
    return catalog.plans[value] ? value : null;
  }
  return null;
}

export function premiumIntervalFromCheckout(input: {
  interval?: string | null;
  amountCents?: number | null;
}): PremiumInterval {
  if (input.interval === "year" || input.interval === "month" || input.interval === "quarter") return input.interval;
  return premiumKnownAmountInterval(input.amountCents) || "month";
}

export function premiumCheckoutAmount(interval: PremiumInterval, env?: PremiumEnv) {
  const catalog = activePremiumCatalog(env || premiumEnv());
  const plan = catalog.plans[interval] || catalog.plans.month;
  return {
    currency: catalog.currency,
    unitAmount:
      plan?.unitAmount ??
      (interval === "year"
        ? PREMIUM_YEARLY_UNIT_AMOUNT
        : interval === "quarter"
          ? PREMIUM_QUARTERLY_UNIT_AMOUNT
          : PREMIUM_UNIT_AMOUNT),
    interval: plan ? interval : "month",
  };
}

export function premiumPublicPlans(env?: PremiumEnv) {
  return premiumCatalogPublicPlans(activePremiumCatalog(env || premiumEnv()));
}

export function formatPremiumUsd(amount: number) {
  return `$${amount.toFixed(2)}`;
}

/** Live catalog Prices created 2 Jan 2027. Env ids still win when they are set. */
export const LIVE_PREMIUM_PRICE_IDS: Record<PremiumInterval, string> = {
  month: "price_1UtTdZJXVdCq90R9dKr0qvoI",
  quarter: "price_1UtTdaJXVdCq90R9piJqcX5T",
  year: "price_1UtTdaJXVdCq90R9VkcB4jEk",
};

export function premiumPriceIdForInterval(stripeKey: string, interval: PremiumInterval, env?: PremiumEnv) {
  env = premiumEnv(env);
  const live = stripeKey.startsWith("sk_live_");
  if (live) {
    const id =
      interval === "year"
        ? env.STRIPE_PREMIUM_YEARLY_PRICE_ID
        : interval === "quarter"
          ? env.STRIPE_PREMIUM_QUARTERLY_PRICE_ID
          : env.STRIPE_PREMIUM_PRICE_ID;
    const fromEnv = (id || "").trim();
    if (fromEnv) return fromEnv;
    if (premiumSalesPreviewEnabled(env)) return "";
    return LIVE_PREMIUM_PRICE_IDS[interval];
  }
  const id =
    interval === "year"
      ? env.STRIPE_BOARD_YEARLY_PRICE_ID
      : interval === "quarter"
        ? env.STRIPE_BOARD_QUARTERLY_PRICE_ID
        : env.STRIPE_BOARD_PRICE_ID;
  return (id || "").trim();
}

export function premiumIntroCouponForInterval(interval: PremiumInterval, env?: PremiumEnv) {
  env = premiumEnv(env);
  if (interval === "year") return (env.STRIPE_BOARD_YEARLY_INTRO_COUPON || "").trim();
  if (interval === "quarter") return (env.STRIPE_BOARD_QUARTERLY_INTRO_COUPON || "").trim();
  return "";
}

export function premiumPriceIdForKey(stripeKey: string, env?: PremiumEnv) {
  return premiumPriceIdForInterval(stripeKey, "month", env);
}

type PremiumPriceShape = {
  unit_amount?: number | null;
  currency?: string | null;
  active?: boolean | null;
  recurring?: { interval?: string | null; interval_count?: number | null } | null;
};

/** Live Premium checkout may charge only a catalog Price. A missing or stale Price must not create a new Stripe Price. */
export function premiumLiveCheckoutAllowsInlinePrice(stripeKey: string) {
  return !stripeKey.startsWith("sk_live_");
}

export function premiumPriceIsCurrent(price: PremiumPriceShape, interval: PremiumInterval, env?: PremiumEnv) {
  const expected = premiumCheckoutAmount(interval, env);
  const recurring = premiumStripeRecurring(interval);
  return (
    price.unit_amount === expected.unitAmount &&
    price.currency === expected.currency &&
    price.recurring?.interval === recurring.interval &&
    (price.recurring?.interval_count ?? 1) === recurring.interval_count &&
    price.active !== false
  );
}

export function premiumPriceIsCurrentMonthly(price: PremiumPriceShape) {
  return premiumPriceIsCurrent(price, "month");
}

export function premiumPriceIsCurrentYearly(price: PremiumPriceShape) {
  return premiumPriceIsCurrent(price, "year");
}

export function premiumPriceIsCurrentQuarterly(price: PremiumPriceShape, env?: PremiumEnv) {
  return premiumPriceIsCurrent(price, "quarter", env);
}

export function premiumPaidConfirmation(input: { interval: PremiumInterval; amount?: number | null }) {
  const catalog = premiumCheckoutAmount(input.interval);
  const amount =
    typeof input.amount === "number" && Number.isFinite(input.amount) ? input.amount : catalog.unitAmount / 100;
  const period = input.interval === "year" ? "year" : input.interval === "quarter" ? "3 months" : "month";
  return `Payment received. Premium is ${formatPremiumUsd(amount)} per ${period} and renews automatically. If you cancel, it stays on until the end of this paid period.`;
}

export function premiumPendingConfirmation(interval: PremiumInterval) {
  const period = interval === "year" ? "each year" : interval === "quarter" ? "every 3 months" : "each month";
  return `Stripe will confirm this payment, then Premium renews ${period} until you cancel.`;
}

export function stripeKeyForEventMode(livemode: boolean, env?: PremiumEnv) {
  env = premiumEnv(env);
  const premium = (env.STRIPE_PREMIUM_SECRET_KEY || "").trim();
  const shared = (env.STRIPE_SECRET_KEY || "").trim();
  if (livemode && premium.startsWith("sk_live_")) return premium;
  return shared;
}

export function stripeKeyForCheckoutSession(sessionId: string, env?: PremiumEnv) {
  env = premiumEnv(env);
  const premium = (env.STRIPE_PREMIUM_SECRET_KEY || "").trim();
  const shared = (env.STRIPE_SECRET_KEY || "").trim();
  if (sessionId.startsWith("cs_live_") && premium.startsWith("sk_live_")) return premium;
  return shared;
}

export const GUEST_VISIBLE_JOBS = 4;
export const REGISTERED_VISIBLE_JOBS = 14;
export const REGISTERED_SAVED_SEARCHES = 1;
export const BOARD_PREMIUM_PRICE = LIVE_PREMIUM_MONTHLY_CENTS / 100;
export const BOARD_PREMIUM_QUARTERLY_PRICE = LIVE_PREMIUM_QUARTERLY_CENTS / 100;
export const BOARD_PREMIUM_YEARLY_PRICE = LIVE_PREMIUM_YEARLY_CENTS / 100;

/** Monthly × 12. Used to compare with the yearly charge. Stripe still charges the monthly amount. */
export function premiumMonthlyYearTotal(monthly = BOARD_PREMIUM_PRICE) {
  return Math.round(monthly * 12 * 100) / 100;
}

/** Yearly amount spread across 12 months. Stripe still charges the yearly amount once a year. */
export function premiumYearlyMonthlyEquivalent(yearly = BOARD_PREMIUM_YEARLY_PRICE) {
  return Math.round((yearly / 12) * 100) / 100;
}

export function premiumQuarterlyMonthlyEquivalent(quarterly = BOARD_PREMIUM_QUARTERLY_PRICE) {
  return Math.round((quarterly / 3) * 100) / 100;
}

export function premiumYearlySavings(monthly = BOARD_PREMIUM_PRICE, yearly = BOARD_PREMIUM_YEARLY_PRICE) {
  return Math.round((premiumMonthlyYearTotal(monthly) - yearly) * 100) / 100;
}

export function premiumYearlySavePercent(monthly = BOARD_PREMIUM_PRICE, yearly = BOARD_PREMIUM_YEARLY_PRICE) {
  const full = monthly * 12;
  if (full <= 0) return 0;
  return Math.round(100 * (1 - yearly / full));
}

export function premiumQuarterlySavePercent(monthly = BOARD_PREMIUM_PRICE, quarterly = BOARD_PREMIUM_QUARTERLY_PRICE) {
  const full = monthly * 3;
  if (full <= 0) return 0;
  return Math.round(100 * (1 - quarterly / full));
}

export function premiumPlanSavePercent(
  interval: PremiumInterval,
  monthly = BOARD_PREMIUM_PRICE,
  amount?: number,
) {
  if (interval === "year") return premiumYearlySavePercent(monthly, amount ?? BOARD_PREMIUM_YEARLY_PRICE);
  if (interval === "quarter") return premiumQuarterlySavePercent(monthly, amount ?? BOARD_PREMIUM_QUARTERLY_PRICE);
  return 0;
}

export function premiumPlanMonthlyEquivalent(interval: PremiumInterval, amount: number) {
  if (interval === "year") return premiumYearlyMonthlyEquivalent(amount);
  if (interval === "quarter") return premiumQuarterlyMonthlyEquivalent(amount);
  return amount;
}

export type BoardTier = "guest" | "registered" | "paid";

/** Live roles stay public. Premium sends instant alerts from saved filters. Apply stays on the company site. */
export function boardCap(_tier: BoardTier): number | null {
  return null;
}

export function resolveBoardTier(input: {
  signedIn?: boolean;
  role?: string | null;
  premiumUntil?: string | null;
}): BoardTier {
  if (input.role === "admin") return "paid";
  const until = input.premiumUntil ? Date.parse(input.premiumUntil) : 0;
  if (Number.isFinite(until) && until > Date.now()) return "paid";
  if (input.signedIn) return "registered";
  return "guest";
}

/** Company and category lists ignore the board-wide caps switch. No session stays guest. */
export function tierForPublicList(input: {
  signedIn?: boolean;
  role?: string | null;
  premiumUntil?: string | null;
  subscriptionStatus?: string | null;
}): BoardTier {
  if (!input.signedIn) return "guest";
  if (input.role === "admin") return "paid";
  const fromUntil = resolveBoardTier({
    signedIn: true,
    role: input.role,
    premiumUntil: input.premiumUntil,
  });
  if (fromUntil === "paid") return "paid";
  const status = input.subscriptionStatus || "";
  if ((status === "active" || status === "trialing") && !input.premiumUntil) return "paid";
  return fromUntil;
}

export const PAID_JOBS_PAGE_MAX = 50;

export function applyBoardVisibility<T extends { timestamp?: number | null }>(jobs: T[], cap: number | null): T[] {
  const sorted = [...jobs].sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
  if (cap == null) return sorted;
  return sorted.slice(0, Math.max(0, cap));
}

export function paginateBoardJobs<T extends { timestamp?: number | null }>(
  jobs: T[],
  opts: { cap: number | null; skip?: number; limit?: number },
): { jobs: T[]; total: number; visible: number } {
  const ranked = applyBoardVisibility(jobs, null);
  const total = ranked.length;
  if (opts.cap != null) {
    const visibleJobs = ranked.slice(0, opts.cap);
    return { jobs: visibleJobs, total, visible: visibleJobs.length };
  }
  const skip = Number.isFinite(opts.skip) && (opts.skip || 0) > 0 ? Math.floor(opts.skip || 0) : 0;
  const requested = Number.isFinite(opts.limit) && (opts.limit || 0) > 0 ? Math.floor(opts.limit || 0) : PAID_JOBS_PAGE_MAX;
  const limit = Math.min(PAID_JOBS_PAGE_MAX, Math.max(1, requested));
  const page = ranked.slice(skip, skip + limit);
  return { jobs: page, total, visible: page.length };
}

export function jobRank(jobs: Array<{ id: string; timestamp?: number | null }>, jobId: string): number {
  return applyBoardVisibility(jobs, null).findIndex((job) => job.id === jobId);
}

/** First paint of /jobs. Paid and admin get a full page, not the guest slice. */
export function boardSliceForTier<T extends { timestamp?: number | null }>(jobs: T[], tier: BoardTier) {
  const cap = boardCap(tier);
  const ranked = applyBoardVisibility(jobs, null);
  const visible = cap == null ? ranked.slice(0, PAID_JOBS_PAGE_MAX) : ranked.slice(0, cap);
  return { jobs: visible, cap, access: tier };
}

export function boardPageForTier<T extends { timestamp?: number | null }>(
  jobs: T[],
  tier: BoardTier,
  opts: { skip?: number; limit?: number },
) {
  const page = paginateBoardJobs(jobs, { cap: boardCap(tier), skip: opts.skip, limit: opts.limit });
  return { ...page, access: tier };
}

export function jobVisibleAtRank(rank: number, cap: number | null): boolean {
  if (rank < 0) return false;
  if (cap == null) return true;
  return rank < cap;
}

/** Titles shown behind the lock. Apply links and descriptions stay on the open rows only. */
export type LockedBoardPreview = {
  id: string;
  title: string;
  company: string;
  location: string;
  category: string;
  remotePolicy: string;
};

export function lockedBoardPreviews<
  T extends {
    id: string;
    title?: string | null;
    company?: string | null;
    location?: string | null;
    category?: string | null;
    remotePolicy?: string | null;
    timestamp?: number | null;
  },
>(jobs: T[], cap: number | null): LockedBoardPreview[] {
  if (cap == null) return [];
  return applyBoardVisibility(jobs, null)
    .slice(Math.max(0, cap))
    .map((job) => ({
      id: job.id,
      title: (job.title || "").trim() || "Role",
      company: (job.company || "").trim() || "Company",
      location: (job.location || "").trim() || "Remote",
      category: (job.category || "").trim(),
      remotePolicy: (job.remotePolicy || "").trim(),
    }));
}

export function boardCompanyCount(jobs: Array<{ company?: string | null }>) {
  return new Set(jobs.map((job) => (job.company || "").trim()).filter(Boolean)).size;
}

/** Full live-board total. The jobs API returns at most one page, so the homepage must not count that page. */
export function homeSeeAllLabel(hasJobs: boolean, total: number | null | undefined): string {
  if (!hasJobs) return "Browse all jobs";
  if (typeof total !== "number" || !Number.isFinite(total) || total < 1) return "Explore all jobs";
  const count = Math.floor(total);
  return count === 1 ? "Explore all 1 job" : `Explore all ${count} jobs`;
}

export function boardAccessHeadline(
  tier: BoardTier | null | undefined,
  total: number | null | undefined,
  companies = 0,
) {
  const companyLabel =
    companies > 0 ? ` from ${companies} ${companies === 1 ? "company" : "companies"}` : "";
  if (typeof total !== "number" || !Number.isFinite(total)) return `You're viewing live jobs${companyLabel}`;
  const live = Math.max(0, Math.floor(total));
  const cap = tier ? boardCap(tier) : null;
  if (cap == null || live <= cap) return `You're viewing all ${live} live jobs${companyLabel}`;
  return `You're viewing ${Math.min(cap, live)} of ${live} live jobs${companyLabel}`;
}

export type BoardHiddenNote =
  | { tier: "guest"; freeMore: number; premiumMore: number }
  | { tier: "registered"; premiumMore: number };

/** Jobs past the current cap. A guest's remainder includes the free-account window, so it is not a Premium count. */
export function boardHiddenNote(
  tier: BoardTier | null | undefined,
  total: number | null | undefined,
): BoardHiddenNote | null {
  if (tier !== "guest" && tier !== "registered") return null;
  if (typeof total !== "number" || !Number.isFinite(total)) return null;
  const live = Math.max(0, Math.floor(total));
  const cap = boardCap(tier);
  if (cap == null || live <= cap) return null;
  const premiumMore = Math.max(0, live - REGISTERED_VISIBLE_JOBS);
  if (tier === "registered") return { tier, premiumMore };
  return { tier, freeMore: Math.min(live, REGISTERED_VISIBLE_JOBS) - cap, premiumMore };
}

export function boardHiddenSentences(note: BoardHiddenNote): { free?: string; premium: string } {
  const premium =
    "Instant alerts from saved filters go out until the membership ends. Every live role stays on the board.";
  if (note.tier === "guest") {
    return {
      free: "A free account gets one email on Tuesday.",
      premium,
    };
  }
  return { premium };
}
