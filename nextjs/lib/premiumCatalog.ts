/**
 * Candidate Premium prices. One catalog feeds checkout, cards, FAQ, and copy.
 * New memberships use these amounts. Existing Stripe subscriptions keep the
 * Price they already have until the customer changes or cancels the plan.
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

/** Display order: Annual, Quarterly, Monthly. */
export const PREMIUM_PLAN_ORDER: PremiumInterval[] = ["year", "quarter", "month"];

export const LIVE_PREMIUM_MONTHLY_CENTS = 1499;
export const LIVE_PREMIUM_QUARTERLY_CENTS = 3499;
export const LIVE_PREMIUM_YEARLY_CENTS = 8999;

/** Previous live amounts. Kept so old Checkout sessions still map to a plan. */
export const LEGACY_PREMIUM_MONTHLY_CENTS = 1199;
export const LEGACY_PREMIUM_YEARLY_CENTS = 7499;

export const PREVIEW_PREMIUM_MONTHLY_CENTS = 2499;
export const PREVIEW_PREMIUM_QUARTERLY_CENTS = 5999;
export const PREVIEW_PREMIUM_QUARTERLY_INTRO_CENTS = 4999;
export const PREVIEW_PREMIUM_YEARLY_CENTS = 9999;
export const PREVIEW_PREMIUM_YEARLY_INTRO_CENTS = 8999;

function plan(
  interval: PremiumInterval,
  unitAmount: number,
  months: number,
  introUnitAmount = unitAmount,
): PremiumPlanPrice {
  return {
    interval,
    unitAmount,
    introUnitAmount,
    renewUnitAmount: unitAmount,
    months,
  };
}

export const LIVE_PREMIUM_CATALOG: PremiumCatalog = {
  id: "live",
  currency: "usd",
  monthlyBaseline: LIVE_PREMIUM_MONTHLY_CENTS,
  plans: {
    month: plan("month", LIVE_PREMIUM_MONTHLY_CENTS, 1),
    quarter: plan("quarter", LIVE_PREMIUM_QUARTERLY_CENTS, 3),
    year: plan("year", LIVE_PREMIUM_YEARLY_CENTS, 12),
  },
};

export const PREVIEW_PREMIUM_CATALOG: PremiumCatalog = {
  id: "preview",
  currency: "usd",
  monthlyBaseline: PREVIEW_PREMIUM_MONTHLY_CENTS,
  plans: {
    month: plan("month", PREVIEW_PREMIUM_MONTHLY_CENTS, 1),
    quarter: plan("quarter", PREVIEW_PREMIUM_QUARTERLY_CENTS, 3, PREVIEW_PREMIUM_QUARTERLY_INTRO_CENTS),
    year: plan("year", PREVIEW_PREMIUM_YEARLY_CENTS, 12, PREVIEW_PREMIUM_YEARLY_INTRO_CENTS),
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

/**
 * Welcome-offer catalog stays behind an explicit flag. Production, preview
 * deploys, and local runs use the live three-plan catalog unless that flag is on.
 */
export function premiumSalesPreviewEnabled(env?: CatalogEnv) {
  env = catalogEnv(env);
  return env.PREMIUM_SALES_PREVIEW === "1";
}

export function activePremiumCatalog(env?: CatalogEnv): PremiumCatalog {
  return premiumSalesPreviewEnabled(env) ? PREVIEW_PREMIUM_CATALOG : LIVE_PREMIUM_CATALOG;
}

export function premiumCatalogIntervals(catalog: PremiumCatalog = activePremiumCatalog()): PremiumInterval[] {
  return PREMIUM_PLAN_ORDER.filter((interval) => catalog.plans[interval] != null);
}

export function premiumPlanPrice(interval: PremiumInterval, catalog: PremiumCatalog = activePremiumCatalog()) {
  return catalog.plans[interval];
}

export function premiumChargeCents(
  interval: PremiumInterval,
  offerActive: boolean,
  catalog: PremiumCatalog = activePremiumCatalog(),
) {
  const planPrice = premiumPlanPrice(interval, catalog);
  if (!planPrice) return null;
  const unitAmount = offerActive ? planPrice.introUnitAmount : planPrice.unitAmount;
  return {
    currency: catalog.currency,
    unitAmount,
    renewUnitAmount: planPrice.renewUnitAmount,
    interval,
    intro: offerActive && planPrice.introUnitAmount !== planPrice.renewUnitAmount,
    months: planPrice.months,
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
    const planPrice = catalog.plans[interval]!;
    return { interval, currency: catalog.currency, unitAmount: planPrice.unitAmount };
  });
}

export function premiumPlanMonths(interval: PremiumInterval) {
  if (interval === "year") return 12;
  if (interval === "quarter") return 3;
  return 1;
}

export function premiumPlanLabel(interval: PremiumInterval) {
  if (interval === "year") return "Annual";
  if (interval === "quarter") return "Quarterly";
  return "Monthly";
}

export function premiumPlanCadence(interval: PremiumInterval) {
  if (interval === "year") return "year";
  if (interval === "quarter") return "3 months";
  return "month";
}

export function premiumRenewCopy(interval: PremiumInterval) {
  if (interval === "year") return "Renews yearly. Cancel anytime.";
  if (interval === "quarter") return "Renews every 3 months. Cancel anytime.";
  return "Renews monthly. Cancel anytime.";
}

export function premiumBilledCopy(interval: PremiumInterval, amountCents: number) {
  const amount = formatPremiumUsdFromCents(amountCents);
  if (interval === "year") return `${amount} billed annually`;
  if (interval === "quarter") return `${amount} billed every 3 months`;
  return `${amount} billed monthly`;
}

/** One sentence for FAQ, terms, account, and other copy. */
export function premiumPriceSentence(catalog: PremiumCatalog = activePremiumCatalog()) {
  const monthly = catalog.plans.month ? formatPremiumUsdFromCents(catalog.plans.month.unitAmount) : "";
  const quarterly = catalog.plans.quarter ? formatPremiumUsdFromCents(catalog.plans.quarter.unitAmount) : "";
  const yearly = catalog.plans.year ? formatPremiumUsdFromCents(catalog.plans.year.unitAmount) : "";
  if (monthly && quarterly && yearly) {
    return `Premium is ${monthly} a month, ${quarterly} every 3 months, or ${yearly} a year.`;
  }
  if (monthly && yearly) return `Premium is ${monthly} a month or ${yearly} a year.`;
  if (monthly) return `Premium is ${monthly} a month.`;
  return "Premium is a paid membership.";
}

export function premiumBuySentence(catalog: PremiumCatalog = activePremiumCatalog()) {
  return `You buy ${premiumPriceSentence(catalog).replace(/^Premium is /, "Premium for ")}`;
}

export function premiumKnownAmountInterval(amountCents: number | null | undefined): PremiumInterval | null {
  if (amountCents == null || !Number.isFinite(amountCents)) return null;
  if (
    amountCents === LIVE_PREMIUM_YEARLY_CENTS ||
    amountCents === LEGACY_PREMIUM_YEARLY_CENTS ||
    amountCents === PREVIEW_PREMIUM_YEARLY_CENTS ||
    amountCents === PREVIEW_PREMIUM_YEARLY_INTRO_CENTS
  ) {
    return "year";
  }
  if (
    amountCents === LIVE_PREMIUM_QUARTERLY_CENTS ||
    amountCents === PREVIEW_PREMIUM_QUARTERLY_CENTS ||
    amountCents === PREVIEW_PREMIUM_QUARTERLY_INTRO_CENTS
  ) {
    return "quarter";
  }
  if (amountCents === LIVE_PREMIUM_MONTHLY_CENTS || amountCents === LEGACY_PREMIUM_MONTHLY_CENTS) {
    return "month";
  }
  return null;
}
