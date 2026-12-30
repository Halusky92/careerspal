/**
 * Candidate Premium prices. Production stays on the live catalog until Marek
 * approves a change. Preview and explicit test flags use the sales catalog.
 */

export type PremiumInterval = "month" | "quarter" | "year";
export type PremiumCatalogId = "live" | "preview";

export type PremiumPlanPrice = {
  interval: PremiumInterval;
  unitAmount: number;
  introUnitAmount: number;
  renewUnitAmount: number;
  months: number;
};

export type PremiumCatalog = {
  id: PremiumCatalogId;
  currency: "usd";
  monthlyBaseline: number;
  plans: Record<PremiumInterval, PremiumPlanPrice | null>;
};

type CatalogEnv = {
  PREMIUM_SALES_PREVIEW?: string;
  VERCEL_ENV?: string;
  STAGING?: string;
  PREMIUM_LIVE?: string;
};

export const LIVE_PREMIUM_MONTHLY_CENTS = 1199;
export const LIVE_PREMIUM_YEARLY_CENTS = 7499;

export const PREVIEW_PREMIUM_MONTHLY_CENTS = 2499;
export const PREVIEW_PREMIUM_QUARTERLY_CENTS = 5999;
export const PREVIEW_PREMIUM_QUARTERLY_INTRO_CENTS = 4999;
export const PREVIEW_PREMIUM_YEARLY_CENTS = 9999;
export const PREVIEW_PREMIUM_YEARLY_INTRO_CENTS = 8999;

export const LIVE_PREMIUM_CATALOG: PremiumCatalog = {
  id: "live",
  currency: "usd",
  monthlyBaseline: LIVE_PREMIUM_MONTHLY_CENTS,
  plans: {
    month: {
      interval: "month",
      unitAmount: LIVE_PREMIUM_MONTHLY_CENTS,
      introUnitAmount: LIVE_PREMIUM_MONTHLY_CENTS,
      renewUnitAmount: LIVE_PREMIUM_MONTHLY_CENTS,
      months: 1,
    },
    quarter: null,
    year: {
      interval: "year",
      unitAmount: LIVE_PREMIUM_YEARLY_CENTS,
      introUnitAmount: LIVE_PREMIUM_YEARLY_CENTS,
      renewUnitAmount: LIVE_PREMIUM_YEARLY_CENTS,
      months: 12,
    },
  },
};

export const PREVIEW_PREMIUM_CATALOG: PremiumCatalog = {
  id: "preview",
  currency: "usd",
  monthlyBaseline: PREVIEW_PREMIUM_MONTHLY_CENTS,
  plans: {
    month: {
      interval: "month",
      unitAmount: PREVIEW_PREMIUM_MONTHLY_CENTS,
      introUnitAmount: PREVIEW_PREMIUM_MONTHLY_CENTS,
      renewUnitAmount: PREVIEW_PREMIUM_MONTHLY_CENTS,
      months: 1,
    },
    quarter: {
      interval: "quarter",
      unitAmount: PREVIEW_PREMIUM_QUARTERLY_CENTS,
      introUnitAmount: PREVIEW_PREMIUM_QUARTERLY_INTRO_CENTS,
      renewUnitAmount: PREVIEW_PREMIUM_QUARTERLY_CENTS,
      months: 3,
    },
    year: {
      interval: "year",
      unitAmount: PREVIEW_PREMIUM_YEARLY_CENTS,
      introUnitAmount: PREVIEW_PREMIUM_YEARLY_INTRO_CENTS,
      renewUnitAmount: PREVIEW_PREMIUM_YEARLY_CENTS,
      months: 12,
    },
  },
};

function catalogEnv(env?: CatalogEnv): CatalogEnv {
  if (env) return env;
  return {
    PREMIUM_SALES_PREVIEW: process.env.PREMIUM_SALES_PREVIEW,
    VERCEL_ENV: process.env.VERCEL_ENV,
    STAGING: process.env.STAGING,
    PREMIUM_LIVE: process.env.PREMIUM_LIVE,
  };
}

/** Preview deploys and the explicit test flag. Production live stays on the current catalog. */
export function premiumSalesPreviewEnabled(env?: CatalogEnv) {
  env = catalogEnv(env);
  if (env.PREMIUM_SALES_PREVIEW === "1") return true;
  if (env.PREMIUM_SALES_PREVIEW === "0") return false;
  if (env.VERCEL_ENV === "production") return false;
  if (env.PREMIUM_LIVE === "1" && env.VERCEL_ENV !== "preview" && env.STAGING !== "1") return false;
  return env.VERCEL_ENV === "preview" || env.STAGING === "1";
}

export function activePremiumCatalog(env?: CatalogEnv): PremiumCatalog {
  return premiumSalesPreviewEnabled(env) ? PREVIEW_PREMIUM_CATALOG : LIVE_PREMIUM_CATALOG;
}

export function premiumCatalogIntervals(catalog: PremiumCatalog = activePremiumCatalog()): PremiumInterval[] {
  return (["month", "quarter", "year"] as const).filter((interval) => catalog.plans[interval] != null);
}

export function premiumPlanPrice(interval: PremiumInterval, catalog: PremiumCatalog = activePremiumCatalog()) {
  return catalog.plans[interval];
}

export function premiumChargeCents(
  interval: PremiumInterval,
  offerActive: boolean,
  catalog: PremiumCatalog = activePremiumCatalog(),
) {
  const plan = premiumPlanPrice(interval, catalog);
  if (!plan) return null;
  const unitAmount = offerActive ? plan.introUnitAmount : plan.unitAmount;
  return {
    currency: catalog.currency,
    unitAmount,
    renewUnitAmount: plan.renewUnitAmount,
    interval,
    intro: offerActive && plan.introUnitAmount !== plan.renewUnitAmount,
    months: plan.months,
  };
}

export function premiumMonthlyEquivalentCents(amountCents: number, months: number) {
  if (months <= 0) return 0;
  return Math.round(amountCents / months);
}

export function premiumSavePercent(amountCents: number, months: number, monthlyBaseline: number) {
  const full = monthlyBaseline * months;
  if (full <= 0) return 0;
  return Math.round(100 * (1 - amountCents / full));
}

export function premiumStripeRecurring(interval: PremiumInterval) {
  if (interval === "year") return { interval: "year" as const, interval_count: 1 };
  if (interval === "quarter") return { interval: "month" as const, interval_count: 3 };
  return { interval: "month" as const, interval_count: 1 };
}

export function premiumIntervalFromStripePrice(price: {
  recurring?: { interval?: string | null; interval_count?: number | null } | null;
}): PremiumInterval | null {
  const interval = price.recurring?.interval || "";
  const count = price.recurring?.interval_count ?? 1;
  if (interval === "year" && count === 1) return "year";
  if (interval === "month" && count === 3) return "quarter";
  if (interval === "month" && count === 1) return "month";
  return null;
}

export function formatPremiumUsdFromCents(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export function premiumCatalogPublicPlans(catalog: PremiumCatalog = activePremiumCatalog()) {
  return premiumCatalogIntervals(catalog).map((interval) => {
    const plan = catalog.plans[interval]!;
    return { interval, currency: catalog.currency, unitAmount: plan.unitAmount };
  });
}
