import assert from "node:assert/strict";
import test from "node:test";
import {
  LIVE_PREMIUM_CATALOG,
  PREVIEW_PREMIUM_CATALOG,
  activePremiumCatalog,
  premiumBuySentence,
  premiumChargeCents,
  premiumIntervalFromStripePrice,
  premiumPriceSentence,
  premiumSalesPreviewEnabled,
  premiumSavePercent,
  premiumStripeRecurring,
} from "./premiumCatalog";
import {
  premiumCheckoutAmount,
  premiumIntervalFromBody,
  premiumPriceIdForInterval,
  premiumPriceIsCurrentQuarterly,
  premiumPublicPlans,
} from "./boardAccess";
import {
  PREMIUM_OFFER_MS,
  premiumOfferState,
  readPremiumOfferCookie,
  signPremiumOffer,
  startPremiumOffer,
} from "./premiumOffer";

test("production catalog is 14.99 a month, 34.99 a quarter, and 89.99 a year", () => {
  assert.equal(premiumSalesPreviewEnabled({ VERCEL_ENV: "production", PREMIUM_LIVE: "1" }), false);
  assert.equal(premiumSalesPreviewEnabled({ VERCEL_ENV: "preview" }), false);
  assert.equal(activePremiumCatalog({ VERCEL_ENV: "production" }).id, "live");
  assert.equal(LIVE_PREMIUM_CATALOG.plans.month?.unitAmount, 1499);
  assert.equal(LIVE_PREMIUM_CATALOG.plans.quarter?.unitAmount, 3499);
  assert.equal(LIVE_PREMIUM_CATALOG.plans.year?.unitAmount, 8999);
  assert.equal(LIVE_PREMIUM_CATALOG.monthlyBaseline, 1499);
  assert.deepEqual(premiumPublicPlans({ VERCEL_ENV: "production" }), [
    { interval: "year", currency: "usd", unitAmount: 8999 },
    { interval: "quarter", currency: "usd", unitAmount: 3499 },
    { interval: "month", currency: "usd", unitAmount: 1499 },
  ]);
  assert.equal(premiumCheckoutAmount("month", { VERCEL_ENV: "production" }).unitAmount, 1499);
  assert.equal(premiumCheckoutAmount("quarter", { VERCEL_ENV: "production" }).unitAmount, 3499);
  assert.equal(premiumCheckoutAmount("year", { VERCEL_ENV: "production" }).unitAmount, 8999);
  assert.equal(premiumIntervalFromBody("quarter", { VERCEL_ENV: "production" }), "quarter");
  assert.equal(premiumSavePercent(8999, 12, 1499), 50);
  assert.equal(premiumSavePercent(3499, 3, 1499), 22);
  assert.equal(
    premiumPriceSentence(LIVE_PREMIUM_CATALOG),
    "Premium is $14.99 a month, $34.99 every 3 months, or $89.99 a year.",
  );
  assert.equal(
    premiumBuySentence(LIVE_PREMIUM_CATALOG),
    "You buy Premium for $14.99 a month, $34.99 every 3 months, or $89.99 a year.",
  );
});

test("preview catalog uses the welcome prices and a quarterly period", () => {
  const env = { PREMIUM_SALES_PREVIEW: "1" };
  assert.equal(premiumSalesPreviewEnabled(env), true);
  assert.equal(activePremiumCatalog(env).id, "preview");
  assert.equal(PREVIEW_PREMIUM_CATALOG.plans.month?.unitAmount, 2499);
  assert.equal(PREVIEW_PREMIUM_CATALOG.plans.quarter?.introUnitAmount, 4999);
  assert.equal(PREVIEW_PREMIUM_CATALOG.plans.quarter?.renewUnitAmount, 5999);
  assert.equal(PREVIEW_PREMIUM_CATALOG.plans.year?.introUnitAmount, 8999);
  assert.equal(PREVIEW_PREMIUM_CATALOG.plans.year?.renewUnitAmount, 9999);
  assert.equal(premiumChargeCents("year", true, PREVIEW_PREMIUM_CATALOG)?.unitAmount, 8999);
  assert.equal(premiumChargeCents("year", false, PREVIEW_PREMIUM_CATALOG)?.unitAmount, 9999);
  assert.equal(premiumChargeCents("quarter", true, PREVIEW_PREMIUM_CATALOG)?.unitAmount, 4999);
  assert.equal(premiumSavePercent(8999, 12, 2499), 70);
  assert.equal(premiumSavePercent(4999, 3, 2499), 33);
  assert.equal(premiumSavePercent(9999, 12, 2499), 67);
  assert.deepEqual(premiumStripeRecurring("quarter"), { interval: "month", interval_count: 3 });
  assert.equal(premiumIntervalFromStripePrice({ recurring: { interval: "month", interval_count: 3 } }), "quarter");
  assert.equal(premiumIntervalFromBody("quarter", env), "quarter");
  assert.equal(
    premiumPriceIsCurrentQuarterly(
      { unit_amount: 5999, currency: "usd", active: true, recurring: { interval: "month", interval_count: 3 } },
      env,
    ),
    true,
  );
  assert.equal(premiumPriceIdForInterval("sk_live_premium", "quarter", env), "");
  assert.equal(premiumPriceIdForInterval("sk_live_premium", "month", env), "");
  assert.equal(
    premiumPriceIdForInterval("sk_test_premium", "quarter", { ...env, STRIPE_BOARD_QUARTERLY_PRICE_ID: "price_test_quarter" }),
    "price_test_quarter",
  );
});

test("the welcome offer expires and a refresh keeps the same start", () => {
  const env = { PREMIUM_SALES_PREVIEW: "1", PREMIUM_OFFER_SECRET: "offer-test-secret" };
  const started = startPremiumOffer(1_700_000_000_000, env);
  const first = premiumOfferState(started.cookie, 1_700_000_000_000 + 60_000, env);
  const refresh = premiumOfferState(started.cookie, 1_700_000_000_000 + 60_000, env);
  assert.equal(first.active, true);
  assert.equal(refresh.startedAt, first.startedAt);
  assert.equal(refresh.expiresAt, first.expiresAt);
  const expired = premiumOfferState(started.cookie, 1_700_000_000_000 + PREMIUM_OFFER_MS + 1, env);
  assert.equal(expired.active, false);
  assert.equal(expired.startedAt, started.startedAt);
  assert.equal(readPremiumOfferCookie(started.cookie.slice(0, -2) + "00", env), null);
  assert.equal(readPremiumOfferCookie(signPremiumOffer(started.startedAt, env), env)?.startedAt, started.startedAt);
});
