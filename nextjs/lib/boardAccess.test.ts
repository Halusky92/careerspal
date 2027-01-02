import assert from "node:assert/strict";
import test from "node:test";
import { countLivePublishedRows, totalFromCountPages } from "./publicJobBoard";
import {
  applyBoardVisibility,
  boardCap,
  boardCapsEnabled,
  jobVisibleAtRank,
  lockedBoardPreviews,
  boardCompanyCount,
  boardAccessHeadline,
  boardHiddenNote,
  homeSeeAllLabel,
  boardPageForTier,
  boardSliceForTier,
  paginateBoardJobs,
  premiumCheckoutAllowed,
  premiumCheckoutOpen,
  premiumLiveBuyerAllowed,
  formatPremiumUsd,
  premiumCheckoutAmount,
  premiumIntervalFromBody,
  premiumIntervalFromCheckout,
  premiumPaidConfirmation,
  premiumPendingConfirmation,
  premiumLiveCheckoutAllowsInlinePrice,
  premiumPriceIdForInterval,
  premiumPriceIsCurrentMonthly,
  premiumPriceIsCurrentQuarterly,
  premiumPriceIsCurrentYearly,
  premiumPublicPlans,
  premiumSubscriptionBlocksNewCheckout,
  BOARD_PREMIUM_PRICE,
  BOARD_PREMIUM_QUARTERLY_PRICE,
  BOARD_PREMIUM_YEARLY_PRICE,
  premiumMonthlyYearTotal,
  premiumQuarterlyMonthlyEquivalent,
  premiumQuarterlySavePercent,
  premiumYearlyMonthlyEquivalent,
  premiumYearlySavePercent,
  premiumYearlySavings,
  resolvePremiumStripeKey,
  stripeKeyForEventMode,
  resolveBoardTier,
  tierForPublicList,
} from "./boardAccess";

test("the jobs page opens the full live board for every viewer", () => {
  const jobs = Array.from({ length: 20 }, (_, index) => ({ id: String(index), timestamp: 20 - index }));
  assert.equal(boardSliceForTier(jobs, "guest").jobs.length, 20);
  assert.equal(boardSliceForTier(jobs, "registered").jobs.length, 20);
  assert.equal(boardSliceForTier(jobs, "paid").jobs.length, 20);
  assert.equal(boardSliceForTier(jobs, "guest").cap, null);
});

test("the live board has no guest or free-account cap", () => {
  assert.equal(boardCap("guest"), null);
  assert.equal(boardCap("registered"), null);
  assert.equal(boardCap("paid"), null);
});

test("admin and active premium are paid", () => {
  assert.equal(resolveBoardTier({ signedIn: true, role: "admin" }), "paid");
  assert.equal(resolveBoardTier({ signedIn: true, premiumUntil: "2099-01-01T00:00:00.000Z" }), "paid");
  assert.equal(resolveBoardTier({ signedIn: true, premiumUntil: "2000-01-01T00:00:00.000Z" }), "registered");
  assert.equal(resolveBoardTier({ signedIn: false }), "guest");
});

test("visibility keeps the newest jobs", () => {
  const jobs = [
    { id: "a", timestamp: 1 },
    { id: "b", timestamp: 3 },
    { id: "c", timestamp: 2 },
  ];
  assert.deepEqual(
    applyBoardVisibility(jobs, 2).map((job) => job.id),
    ["b", "c"],
  );
  assert.equal(jobVisibleAtRank(0, 4), true);
  assert.equal(jobVisibleAtRank(4, 4), false);
  assert.equal(jobVisibleAtRank(4, null), true);
});

test("API pagination never leaks past guest/member caps even with skip", () => {
  const jobs = Array.from({ length: 20 }, (_, i) => ({ id: String(i), timestamp: 20 - i }));
  const guest = paginateBoardJobs(jobs, { cap: 4, skip: 10, limit: 100 });
  assert.equal(guest.total, 20);
  assert.equal(guest.jobs.length, 4);
  assert.deepEqual(
    guest.jobs.map((job) => job.id),
    ["0", "1", "2", "3"],
  );
  const paid = paginateBoardJobs(jobs, { cap: null, skip: 4, limit: 3 });
  assert.equal(paid.total, 20);
  assert.deepEqual(
    paid.jobs.map((job) => job.id),
    ["4", "5", "6"],
  );
  const member = boardPageForTier(jobs, "registered", { skip: 10, limit: 100 });
  assert.equal(member.access, "registered");
  assert.equal(member.jobs.length, 10);
  assert.equal(boardPageForTier(jobs, "guest", { skip: 10, limit: 100 }).jobs.length, 10);
  const unlimited = boardPageForTier(jobs, "paid", { skip: 14, limit: 3 });
  assert.equal(unlimited.access, "paid");
  assert.deepEqual(
    unlimited.jobs.map((job) => job.id),
    ["14", "15", "16"],
  );
});

test("search caps stay off until enabled, and Premium checkout rejects a live key", () => {
  assert.equal(boardCapsEnabled(undefined), false);
  assert.equal(boardCapsEnabled(""), false);
  assert.equal(boardCapsEnabled("1"), true);
  assert.equal(premiumCheckoutAllowed("sk_test_123"), true);
  assert.equal(premiumCheckoutAllowed("sk_live_123"), false);
  assert.equal(premiumCheckoutAllowed(""), false);
  assert.equal(premiumCheckoutOpen(undefined, "sk_test_123", ""), false);
  assert.equal(premiumCheckoutOpen("1", "sk_live_123", ""), false);
  assert.equal(premiumCheckoutOpen("1", "sk_live_123", "1"), true);
  assert.equal(premiumCheckoutOpen("1", "sk_test_123", ""), true);
  assert.equal(premiumLiveBuyerAllowed("", "sk_live_123"), false);
  assert.equal(premiumLiveBuyerAllowed("person@example.com", "sk_live_123"), true);
  assert.equal(premiumLiveBuyerAllowed("anyone@example.com", "sk_test_123"), true);
  assert.equal(resolvePremiumStripeKey({ STRIPE_SECRET_KEY: "sk_live_employer", PREMIUM_LIVE: "" }), "");
  assert.equal(resolvePremiumStripeKey({ STRIPE_SECRET_KEY: "sk_test_shared", PREMIUM_LIVE: "" }), "sk_test_shared");
  assert.equal(
    resolvePremiumStripeKey({
      STRIPE_SECRET_KEY: "sk_live_employer",
      STRIPE_PREMIUM_SECRET_KEY: "sk_live_premium",
      PREMIUM_LIVE: "1",
    }),
    "sk_live_premium",
  );
  assert.equal(stripeKeyForEventMode(false, { STRIPE_SECRET_KEY: "sk_live_employer", STRIPE_PREMIUM_SECRET_KEY: "sk_live_premium" }), "sk_live_employer");
  assert.equal(stripeKeyForEventMode(true, { STRIPE_SECRET_KEY: "sk_live_employer", STRIPE_PREMIUM_SECRET_KEY: "sk_live_premium" }), "sk_live_premium");
  assert.equal(premiumPriceIsCurrentMonthly({ unit_amount: 1499, currency: "usd", active: true, recurring: { interval: "month" } }), true);
  assert.equal(premiumPriceIsCurrentMonthly({ unit_amount: 1199, currency: "usd", active: true, recurring: { interval: "month" } }), false);
  assert.equal(premiumPriceIsCurrentMonthly({ unit_amount: 799, currency: "usd", active: true, recurring: { interval: "month" } }), false);
});

test("live Premium checkout is open to every signed-in account and blocks a second subscription", () => {
  const key = "sk_live_premium";
  assert.equal(premiumCheckoutOpen("1", key, "1"), true);
  assert.equal(premiumLiveBuyerAllowed(null, key), false);
  assert.equal(premiumLiveBuyerAllowed(undefined, key), false);
  assert.equal(premiumLiveBuyerAllowed("   ", key), false);
  assert.equal(premiumLiveBuyerAllowed("other@example.com", key), true);
  assert.equal(premiumLiveBuyerAllowed("MB.Bilek@gmail.com", key), true);
  assert.equal(premiumSubscriptionBlocksNewCheckout(["canceled"]), false);
  assert.equal(premiumSubscriptionBlocksNewCheckout([null, "incomplete"]), false);
  assert.equal(premiumSubscriptionBlocksNewCheckout(["active"]), true);
  assert.equal(premiumSubscriptionBlocksNewCheckout(["trialing"]), true);
  assert.equal(premiumSubscriptionBlocksNewCheckout(["past_due"]), true);
  assert.equal(premiumPriceIsCurrentMonthly({ unit_amount: 1499, currency: "usd", active: true, recurring: { interval: "month" } }), true);
  assert.equal(premiumPriceIsCurrentMonthly({ unit_amount: 1499, currency: "eur", active: true, recurring: { interval: "month" } }), false);
  assert.equal(premiumPriceIsCurrentMonthly({ unit_amount: 1499, currency: "usd", active: true, recurring: { interval: "year" } }), false);
});

test("new Premium plans are 14.99 monthly, 34.99 quarterly, and 89.99 yearly", () => {
  assert.equal(BOARD_PREMIUM_PRICE, 14.99);
  assert.equal(BOARD_PREMIUM_QUARTERLY_PRICE, 34.99);
  assert.equal(BOARD_PREMIUM_YEARLY_PRICE, 89.99);
  assert.equal(formatPremiumUsd(BOARD_PREMIUM_PRICE), "$14.99");
  assert.equal(formatPremiumUsd(BOARD_PREMIUM_QUARTERLY_PRICE), "$34.99");
  assert.equal(formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE), "$89.99");
  assert.equal(premiumMonthlyYearTotal(), 179.88);
  assert.equal(premiumYearlyMonthlyEquivalent(), 7.5);
  assert.equal(premiumQuarterlyMonthlyEquivalent(), 11.66);
  assert.equal(premiumYearlySavings(), 89.89);
  assert.equal(premiumYearlySavePercent(), 50);
  assert.equal(premiumQuarterlySavePercent(), 22);
  const plans = premiumPublicPlans();
  assert.deepEqual(plans, [
    { interval: "year", currency: "usd", unitAmount: 8999 },
    { interval: "quarter", currency: "usd", unitAmount: 3499 },
    { interval: "month", currency: "usd", unitAmount: 1499 },
  ]);
  assert.equal(plans[0].currency, plans[1].currency);
  assert.equal(premiumCheckoutAmount("month").unitAmount, 1499);
  assert.equal(premiumCheckoutAmount("quarter").unitAmount, 3499);
  assert.equal(premiumCheckoutAmount("year").unitAmount, 8999);
  assert.equal(premiumCheckoutAmount("month").currency, premiumCheckoutAmount("year").currency);
  assert.equal(premiumIntervalFromBody(undefined), "month");
  assert.equal(premiumIntervalFromBody(""), "month");
  assert.equal(premiumIntervalFromBody("month"), "month");
  assert.equal(premiumIntervalFromBody("quarter"), "quarter");
  assert.equal(premiumIntervalFromBody("year"), "year");
  assert.equal(premiumIntervalFromBody("week"), null);
  assert.equal(premiumIntervalFromCheckout({}), "month");
  assert.equal(premiumIntervalFromCheckout({ amountCents: 8999 }), "year");
  assert.equal(premiumIntervalFromCheckout({ amountCents: 7499 }), "year");
  assert.equal(premiumIntervalFromCheckout({ amountCents: 3499 }), "quarter");
  assert.equal(premiumIntervalFromCheckout({ interval: "year", amountCents: 1499 }), "year");
  assert.equal(premiumPriceIsCurrentYearly({ unit_amount: 8999, currency: "usd", active: true, recurring: { interval: "year" } }), true);
  assert.equal(premiumPriceIsCurrentYearly({ unit_amount: 7499, currency: "usd", active: true, recurring: { interval: "year" } }), false);
  assert.equal(premiumPriceIsCurrentYearly({ unit_amount: 8999, currency: "eur", active: true, recurring: { interval: "year" } }), false);
  assert.equal(premiumPriceIsCurrentMonthly({ unit_amount: 8999, currency: "usd", active: true, recurring: { interval: "month" } }), false);
  assert.equal(
    premiumPriceIsCurrentQuarterly({
      unit_amount: 3499,
      currency: "usd",
      active: true,
      recurring: { interval: "month", interval_count: 3 },
    }),
    true,
  );
  const env = {
    STRIPE_PREMIUM_PRICE_ID: "price_live_month",
    STRIPE_PREMIUM_QUARTERLY_PRICE_ID: "price_live_quarter",
    STRIPE_PREMIUM_YEARLY_PRICE_ID: "price_live_year",
    STRIPE_BOARD_PRICE_ID: "price_test_month",
    STRIPE_BOARD_QUARTERLY_PRICE_ID: "price_test_quarter",
    STRIPE_BOARD_YEARLY_PRICE_ID: "price_test_year",
  };
  assert.equal(premiumPriceIdForInterval("sk_live_premium", "month", env), "price_live_month");
  assert.equal(premiumPriceIdForInterval("sk_live_premium", "quarter", env), "price_live_quarter");
  assert.equal(premiumPriceIdForInterval("sk_live_premium", "year", env), "price_live_year");
  assert.equal(premiumPriceIdForInterval("sk_test_premium", "month", env), "price_test_month");
  assert.equal(premiumPriceIdForInterval("sk_test_premium", "quarter", env), "price_test_quarter");
  assert.equal(premiumPriceIdForInterval("sk_test_premium", "year", env), "price_test_year");
  assert.equal(premiumPriceIdForInterval("sk_live_premium", "month", {}), "price_1UtTdZJXVdCq90R9dKr0qvoI");
  assert.equal(premiumPriceIdForInterval("sk_live_premium", "quarter", {}), "price_1UtTdaJXVdCq90R9piJqcX5T");
  assert.equal(premiumPriceIdForInterval("sk_live_premium", "year", {}), "price_1UtTdaJXVdCq90R9VkcB4jEk");
  assert.equal(premiumLiveCheckoutAllowsInlinePrice("sk_live_premium"), false);
  assert.equal(premiumLiveCheckoutAllowsInlinePrice("sk_test_premium"), true);
  const staleLiveMonth = { STRIPE_PREMIUM_PRICE_ID: "price_1UsPfOJXVdCq90R9LyK0C4VZ" };
  assert.equal(premiumPriceIdForInterval("sk_live_premium", "month", staleLiveMonth), "price_1UsPfOJXVdCq90R9LyK0C4VZ");
  assert.equal(
    premiumPriceIsCurrentMonthly({ unit_amount: 1199, currency: "usd", active: false, recurring: { interval: "month", interval_count: 1 } }),
    false,
  );
  assert.equal(premiumPaidConfirmation({ interval: "month" }), "Payment received. Premium is $14.99 per month and renews automatically. If you cancel, it stays on until the end of this paid period.");
  assert.equal(premiumPaidConfirmation({ interval: "quarter" }), "Payment received. Premium is $34.99 per 3 months and renews automatically. If you cancel, it stays on until the end of this paid period.");
  assert.equal(premiumPaidConfirmation({ interval: "year", amount: 89.99 }), "Payment received. Premium is $89.99 per year and renews automatically. If you cancel, it stays on until the end of this paid period.");
  assert.equal(premiumPendingConfirmation("month"), "Stripe will confirm this payment, then Premium renews each month until you cancel.");
  assert.equal(premiumPendingConfirmation("quarter"), "Stripe will confirm this payment, then Premium renews every 3 months until you cancel.");
  assert.equal(premiumPendingConfirmation("year"), "Stripe will confirm this payment, then Premium renews each year until you cancel.");
});

test("locked previews keep titles and drop everything past the cap", () => {
  const jobs = Array.from({ length: 6 }, (_, i) => ({
    id: String(i),
    title: `Role ${i}`,
    company: i < 2 ? "Acme" : `Co ${i}`,
    location: "Remote",
    category: "Operations",
    remotePolicy: "Remote",
    applyUrl: "https://example.com/apply",
    description: "secret",
    timestamp: 10 - i,
  }));
  const locked = lockedBoardPreviews(jobs, 4);
  assert.equal(locked.length, 2);
  assert.deepEqual(locked.map((job) => job.id), ["4", "5"]);
  assert.equal("applyUrl" in locked[0], false);
  assert.equal("description" in locked[0], false);
  assert.equal(lockedBoardPreviews(jobs, null).length, 0);
  assert.equal(boardCompanyCount(jobs), 5);
  assert.equal(boardAccessHeadline("guest", 48, 20), "You're viewing all 48 live jobs from 20 companies");
  assert.equal(boardAccessHeadline("registered", 48, 1), "You're viewing all 48 live jobs from 1 company");
  assert.equal(boardAccessHeadline("paid", 48, 20), "You're viewing all 48 live jobs from 20 companies");
  assert.equal(boardAccessHeadline("guest", 3, 2), "You're viewing all 3 live jobs from 2 companies");
  assert.equal(homeSeeAllLabel(false, 62), "Browse all jobs");
  assert.equal(homeSeeAllLabel(true, null), "Explore all jobs");
  assert.equal(homeSeeAllLabel(true, undefined), "Explore all jobs");
  assert.equal(homeSeeAllLabel(true, Number.NaN), "Explore all jobs");
  assert.equal(homeSeeAllLabel(true, 1), "Explore all 1 job");
  assert.equal(homeSeeAllLabel(true, 50), "Explore all 50 jobs");
  assert.equal(homeSeeAllLabel(true, 62), "Explore all 62 jobs");
  assert.equal(homeSeeAllLabel(true, 200), "Explore all 200 jobs");
  assert.equal(homeSeeAllLabel(true, 501), "Explore all 501 jobs");
  const pageLength = 50;
  assert.equal(homeSeeAllLabel(true, 62), "Explore all 62 jobs");
  assert.notEqual(homeSeeAllLabel(true, 62), `Explore all ${pageLength} jobs`);
  assert.equal(boardAccessHeadline("guest", null, 4), "You're viewing live jobs from 4 companies");
  assert.equal(boardHiddenNote("guest", 71), null);
  assert.equal(boardHiddenNote("registered", 71), null);
  assert.equal(boardHiddenNote("paid", 71), null);
});

test("live published count ignores one page and hidden statuses", () => {
  const now = Date.parse("2026-11-13T12:00:00Z");
  const live = (title = "Operations Manager") => ({
    status: "published" as const,
    title,
    category: "Operations",
    timestamp: now,
  });
  const hidden = ["draft", "paused", "rejected", "pending_review"].map((status) => ({
    status,
    title: "Operations Manager",
    category: "Operations",
    timestamp: now,
  }));
  const expired = {
    status: "published" as const,
    title: "Operations Manager",
    category: "Operations",
    timestamp: now - 40 * 24 * 60 * 60 * 1000,
    published_at: "2020-01-01T00:00:00.000Z",
    created_at: "2020-01-01T00:00:00.000Z",
  };
  const offNiche = live("Account Executive");
  for (const size of [50, 62, 200, 501]) {
    const rows = [...Array.from({ length: size }, () => live()), ...hidden, expired, offNiche];
    assert.equal(countLivePublishedRows(rows, now), size);
  }
  assert.equal(totalFromCountPages([{ fetched: 50, counted: 50 }], 200), 50);
  assert.equal(totalFromCountPages([{ fetched: 62, counted: 62 }], 200), 62);
  assert.equal(
    totalFromCountPages(
      [
        { fetched: 200, counted: 200 },
        { fetched: 0, counted: 0 },
      ],
      200,
    ),
    200,
  );
  assert.equal(
    totalFromCountPages(
      [
        { fetched: 200, counted: 200 },
        { fetched: 200, counted: 200 },
        { fetched: 101, counted: 101 },
      ],
      200,
    ),
    501,
  );
  assert.equal(totalFromCountPages([{ fetched: 200, counted: 200 }], 200), null);
  assert.equal(homeSeeAllLabel(true, totalFromCountPages([{ fetched: 200, counted: 200 }], 200)), "Explore all jobs");
});

test("public lists stay capped when the board paywall switch is off", async () => {
  const future = new Date(Date.now() + 86_400_000).toISOString();
  const past = new Date(Date.now() - 86_400_000).toISOString();
  assert.equal(tierForPublicList({ signedIn: false }), "guest");
  assert.equal(tierForPublicList({ signedIn: true, role: "candidate" }), "registered");
  assert.equal(tierForPublicList({ signedIn: true, role: "candidate", premiumUntil: future }), "paid");
  assert.equal(tierForPublicList({ signedIn: true, role: "candidate", premiumUntil: past }), "registered");
  assert.equal(
    tierForPublicList({ signedIn: true, role: "candidate", premiumUntil: past, subscriptionStatus: "canceled" }),
    "registered",
  );
  assert.equal(tierForPublicList({ signedIn: true, role: "admin", premiumUntil: past }), "paid");

  const previous = process.env.BOARD_PREMIUM_CAPS;
  const request = new Request("http://localhost/api/companies/stripe");
  const { boardTierFromRequest, publicListTierFromRequest } = await import("./boardAccessServer");
  delete process.env.BOARD_PREMIUM_CAPS;
  assert.equal(await boardTierFromRequest(request), "paid");
  assert.equal(await publicListTierFromRequest(request), "guest");
  process.env.BOARD_PREMIUM_CAPS = "1";
  assert.equal(await boardTierFromRequest(request), "guest");
  assert.equal(await publicListTierFromRequest(request), "guest");
  if (previous === undefined) delete process.env.BOARD_PREMIUM_CAPS;
  else process.env.BOARD_PREMIUM_CAPS = previous;
});
