"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Job } from "../types";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import { trackFunnel, trackFunnelOnce } from "../lib/funnelTrack";
import { rememberedApplyRole } from "../lib/candidateApply";
import { warmPage } from "../lib/warmPage";
import { markCompassSearchPending } from "../lib/searchTabsSync";
import {
  LIVE_PREMIUM_CATALOG,
  PREVIEW_PREMIUM_CATALOG,
  formatPremiumUsdFromCents,
  premiumChargeCents,
  premiumMonthlyEquivalentCents,
  premiumSavePercent,
  type PremiumCatalog,
  type PremiumInterval,
} from "../lib/premiumCatalog";
import { UPGRADE_FACES } from "./PremiumSalesIntro";
import PremiumMatchPreview from "./PremiumMatchPreview";
import PremiumDiscussionBubbles from "./PremiumDiscussionBubbles";
import PremiumReviews from "./PremiumReviews";
import PremiumPlanCompare from "./PremiumPlanCompare";

type OfferPlan = {
  interval: PremiumInterval;
  unitAmount: number;
  renewUnitAmount: number;
  intro: boolean;
  months: number;
};

type OfferPayload = {
  preview?: boolean;
  offerActive?: boolean;
  expiresAt?: number | null;
  remainingMs?: number;
  monthlyBaseline?: number;
  plans?: OfferPlan[];
};

const PLAN_LABEL: Record<PremiumInterval, string> = {
  year: "Annual",
  quarter: "3 months",
  month: "Monthly",
};

function GoldKey() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <circle cx="7" cy="10" r="3.2" fill="none" stroke="#F6C445" strokeWidth="1.6" />
      <path d="M10 10h7v2.2h-1.6V14H13.2v-1.8H12" fill="none" stroke="#F6C445" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function formatCountdown(ms: number) {
  const total = Math.min(600, Math.max(0, Math.ceil(ms / 1000)));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function catalogOfferPlans(catalog: PremiumCatalog, offerActive: boolean): OfferPlan[] {
  return (["year", "quarter", "month"] as const).flatMap((interval) => {
    const charge = premiumChargeCents(interval, offerActive, catalog);
    if (!charge) return [];
    return [{
      interval,
      unitAmount: charge.unitAmount,
      renewUnitAmount: charge.renewUnitAmount,
      intro: charge.intro,
      months: charge.months,
    }];
  });
}

const PREVIEW_OFFER_FALLBACK: OfferPayload = {
  preview: true,
  offerActive: true,
  monthlyBaseline: PREVIEW_PREMIUM_CATALOG.monthlyBaseline,
  plans: catalogOfferPlans(PREVIEW_PREMIUM_CATALOG, true),
};

const LIVE_OFFER_FALLBACK: OfferPayload = {
  preview: false,
  offerActive: false,
  monthlyBaseline: LIVE_PREMIUM_CATALOG.monthlyBaseline,
  plans: catalogOfferPlans(LIVE_PREMIUM_CATALOG, false),
};

function planCopy(plan: OfferPlan, monthlyBaseline: number, offerActive: boolean) {
  const shown = offerActive ? plan.unitAmount : plan.renewUnitAmount;
  const monthly = premiumMonthlyEquivalentCents(shown, plan.months);
  const save = plan.interval === "month" ? 0 : premiumSavePercent(shown, plan.months, monthlyBaseline);
  if (plan.interval === "year") {
    return {
      monthly,
      save,
      billed: offerActive
        ? `${formatPremiumUsdFromCents(plan.unitAmount)} first year`
        : `${formatPremiumUsdFromCents(plan.renewUnitAmount)} billed annually`,
      renews: `renews ${formatPremiumUsdFromCents(plan.renewUnitAmount)}/year`,
    };
  }
  if (plan.interval === "quarter") {
    return {
      monthly,
      save,
      billed: offerActive
        ? `${formatPremiumUsdFromCents(plan.unitAmount)} first 3 months`
        : `${formatPremiumUsdFromCents(plan.renewUnitAmount)} / 3 months`,
      renews: `renews ${formatPremiumUsdFromCents(plan.renewUnitAmount)}/3 months`,
    };
  }
  return {
    monthly: plan.renewUnitAmount,
    save: 0,
    billed: `${formatPremiumUsdFromCents(plan.renewUnitAmount)}/month`,
    renews: "Billed monthly.",
  };
}

export default function PremiumOnboardSales({
  jobs,
  matchingCount,
  matchFailed,
  matchReady,
  jobsHref,
  signInFrom,
  previewCatalog = false,
}: {
  jobs: Job[];
  matchingCount: number | null;
  matchFailed: boolean;
  matchReady: boolean;
  jobsHref: string;
  signInFrom: string;
  previewCatalog?: boolean;
}) {
  const router = useRouter();
  const { accessToken, loading } = useSupabaseAuth();
  const offerFallback = previewCatalog ? PREVIEW_OFFER_FALLBACK : LIVE_OFFER_FALLBACK;
  const [offer, setOffer] = useState<OfferPayload | null>(offerFallback);
  const [now, setNow] = useState(() => Date.now());
  const [picked, setPicked] = useState<PremiumInterval>("year");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState<boolean | null>(null);
  const expiredSent = useRef(false);
  const pending = useRef<PremiumInterval | null>(null);

  const loadOffer = useCallback(async () => {
    const response = await fetch("/api/premium/offer", { credentials: "include", cache: "no-store" });
    const data = (await response.json()) as OfferPayload;
    setOffer(data);
    return data;
  }, []);

  useEffect(() => {
    trackFunnelOnce("offer_view", { from: "onboard" });
    void loadOffer().catch(() => setOffer(offerFallback));
  }, [loadOffer, offerFallback]);

  useEffect(() => {
    authFetch("/api/stripe/checkout", {}, accessToken)
      .then((response) => response.json())
      .then((data: { available?: boolean }) => setCheckoutOpen(data.available === true))
      .catch(() => setCheckoutOpen(false));
  }, [accessToken]);

  useEffect(() => {
    if (!offer?.expiresAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [offer?.expiresAt]);

  const remainingMs = offer?.expiresAt ? Math.max(0, offer.expiresAt - now) : 0;
  const offerActive = Boolean(offer?.offerActive && (!offer.expiresAt || remainingMs > 0));

  useEffect(() => {
    if (!offer?.expiresAt || remainingMs > 0 || expiredSent.current) return;
    expiredSent.current = true;
    trackFunnel("offer_expiry", { from: "onboard" });
    void loadOffer().catch(() => undefined);
  }, [loadOffer, offer?.expiresAt, remainingMs]);

  const monthlyBaseline = offer?.monthlyBaseline || offerFallback.monthlyBaseline || LIVE_PREMIUM_CATALOG.monthlyBaseline;
  const plans = offer?.plans || [];
  const pickedPlan = plans.find((plan) => plan.interval === picked) || plans[0];

  const pay = useCallback(
    async (interval: PremiumInterval, token: string) => {
      setBusy(true);
      setError("");
      try {
        const latest = await loadOffer();
        const stillActive = Boolean(latest.offerActive && latest.expiresAt && latest.expiresAt > Date.now());
        if (offerActive && !stillActive) {
          setError("The welcome offer has ended. Regular prices now apply.");
        }
        const response = await authFetch(
          "/api/stripe/checkout",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              purpose: "board_access",
              interval,
              returnJobId: rememberedApplyRole(),
              cancelTo: "/onboard/premium?feature=matching",
            }),
          },
          token,
        );
        const data = (await response.json()) as { url?: string; error?: string };
        if (!response.ok || !data.url) {
          setError(data.error || "Checkout is not available.");
          setBusy(false);
          return;
        }
        trackFunnel("checkout_started", { purpose: "board_access" });
        window.location.href = data.url;
      } catch {
        setError("Checkout is not available.");
        setBusy(false);
      }
    },
    [loadOffer, offerActive],
  );

  useEffect(() => {
    if (loading) return;
    const interval = pending.current;
    if (!interval) return;
    pending.current = null;
    if (!accessToken) {
      setBusy(false);
      warmPage(router, signInFrom);
      router.push(`/auth?from=${encodeURIComponent(signInFrom)}`);
      return;
    }
    void pay(interval, accessToken);
  }, [accessToken, loading, pay, router, signInFrom]);

  const startCheckout = (interval: PremiumInterval) => {
    trackFunnel("premium_click", { from: "onboard" });
    if (!accessToken) {
      if (loading) {
        pending.current = interval;
        setBusy(true);
        return;
      }
      warmPage(router, signInFrom);
      router.push(`/auth?from=${encodeURIComponent(signInFrom)}`);
      return;
    }
    void pay(interval, accessToken);
  };

  const scrollToPlans = () => {
    document.getElementById("premium-plans")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const countLabel =
    matchingCount == null
      ? "matching your preferences"
      : matchingCount === 1
        ? "1 role matching your preferences"
        : `${matchingCount.toLocaleString("en-US")} roles matching your preferences`;

  const faq = useMemo(
    () => [
      { q: "Can I browse CareersPal for free?", a: "Yes. Every live role stays on the board. No payment is required to browse." },
      {
        q: "What does upgrading unlock?",
        a: "Get full access to direct application links across the entire job board, instant personalized job alerts, and unlimited company tracking — all in one membership. Find relevant opportunities and apply directly on employer websites, without limits.",
      },
      {
        q: "Where do the salaries come from?",
        a: "A listing shows the pay the employer included. If the employer did not publish a salary, CareersPal does not invent one.",
      },
      {
        q: "How often are jobs updated?",
        a: "CareersPal searches company career pages daily and checks listings for freshness. A listing is reviewed before it goes on the public board.",
      },
      {
        q: "Can I cancel my membership?",
        a: "Yes. Cancel future renewals anytime. Premium stays on until the end of the paid period.",
      },
      {
        q: "Does remote mean worldwide?",
        a: "No. Remote or hybrid follows the location eligibility on the listing. Check the place on the role before you apply.",
      },
    ],
    [],
  );

  const cta = (
    <div className="mx-auto mt-4 max-w-[560px]">
      <button
        type="button"
        disabled={busy || checkoutOpen === false || !pickedPlan}
        aria-busy={busy}
        onClick={() => pickedPlan && startCheckout(pickedPlan.interval)}
        className="inline-flex h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-6 text-base font-semibold text-white hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <GoldKey />
        {busy ? "Redirecting…" : "Unlock all applications"}
      </button>
      <p className="mt-2 text-center text-xs leading-5 text-white/80">Cancel future renewals anytime. Secure payment with Stripe.</p>
      <p className="mt-2 text-center text-xs leading-5 text-[#D6CDEA]">Browse every job for free. Upgrade to unlock direct applications across the entire job board.</p>
      {checkoutOpen === false ? <p className="mt-2 text-center text-sm text-white/70">Premium checkout is not open.</p> : null}
      {error ? <p className="mt-2 text-center text-sm text-rose-200">{error}</p> : null}
    </div>
  );

  return (
    <div className="cp-premium-sales text-center">
      <h1 className="mx-auto max-w-[560px] font-semibold tracking-tight text-white">Your next move is within reach.</h1>
      <p className="mx-auto mt-3 max-w-[560px] text-sm leading-6 text-[#D6CDEA] sm:text-base">
        {matchFailed
          ? "The matching roles are unavailable right now."
          : matchReady && matchingCount != null
            ? `We found ${countLabel}.`
            : "Looking up roles matching your preferences."}
      </p>
      {matchFailed ? (
        <p className="mx-auto mt-2 max-w-[560px] text-sm leading-6 text-[#D6CDEA]">
          Browse the full board for free. Premium unlocks direct applications.
        </p>
      ) : null}

      {matchReady && !matchFailed && matchingCount != null ? (
        <PremiumMatchPreview jobs={jobs} matchingCount={matchingCount} onLockedApply={scrollToPlans} />
      ) : null}

      <h2 className="mx-auto mt-8 max-w-[560px] text-center text-xl font-semibold tracking-tight text-white sm:text-2xl">
        All opportunities. One membership.
      </h2>
      <div id="premium-plans" className="mx-auto mt-3 grid max-w-[560px] gap-2.5">
        {offer?.preview ? (
          <p className="mb-1 text-center text-sm leading-6 text-[#F6E7B2]" aria-live="polite">
            {offerActive
              ? offer?.expiresAt
                ? `Welcome offer ${formatCountdown(remainingMs)}. Save up to 70% vs monthly billing.`
                : "Welcome offer. Save up to 70% vs monthly billing."
              : "The welcome offer has ended. Regular prices now apply."}
          </p>
        ) : null}
        {plans.map((plan) => {
          const selected = picked === plan.interval;
          const copy = planCopy(plan, monthlyBaseline, offerActive);
          return (
            <button
              key={plan.interval}
              type="button"
              data-premium-plan={plan.interval}
              aria-pressed={selected}
              onClick={() => {
                setPicked(plan.interval);
                trackFunnel("plan_select", { from: "onboard", purpose: plan.interval });
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-2 text-left ${
                selected
                  ? plan.interval === "year"
                    ? "border-[#F6C445] bg-white/10 shadow-[0_0_0_1px_rgba(246,196,69,0.35)]"
                    : "border-[#5EEAD4] bg-white/10"
                  : "border-white/15 bg-white/5"
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold leading-5 text-white">{PLAN_LABEL[plan.interval]}</span>
                  {plan.interval === "year" ? (
                    <span className="rounded-full bg-[#F6C445] px-2 py-px text-[10px] font-bold tracking-wide text-[#2A2418]">
                      Best value
                    </span>
                  ) : null}
                  {copy.save > 0 ? <span className="text-xs font-semibold text-[#F6C445]">Save {copy.save}%</span> : null}
                </span>
                <span className="mt-0.5 block text-sm leading-5 text-white/85">
                  {copy.billed}
                  {plan.interval === "month" ? "" : ` · ${copy.renews}`}
                </span>
                <span className="mt-0.5 block text-xs leading-4 text-[#D6CDEA]">Same Premium features.</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[1.65rem] font-semibold leading-none text-white">
                  {formatPremiumUsdFromCents(copy.monthly)}
                </span>
                <span className="mt-0.5 block text-xs font-medium text-white/70">/ month</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-center gap-3" aria-label="CareersPal faces">
        <div className="flex -space-x-2">
          {UPGRADE_FACES.map((src) => (
            <img key={src} src={src} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-[#1D1935]" />
          ))}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <div className="flex items-center gap-0.5" aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => (
            <svg key={index} viewBox="0 0 20 20" className="h-3.5 w-3.5 text-[#F6C445]">
              <path
                fill="currentColor"
                d="M10 1.8l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 7l5-.7L10 1.8z"
              />
            </svg>
          ))}
        </div>
        <p className="text-xs leading-5 text-[#D6CDEA]">Built for Operations professionals worldwide.</p>
      </div>
      {cta}

      <PremiumDiscussionBubbles className="mt-10" />
      <PremiumReviews />
      <div className="mt-8">{cta}</div>

      <section className="mx-auto mt-10 max-w-[560px]" aria-label="FAQ">
        <h2 className="text-center text-xl font-semibold tracking-tight text-white">FAQ</h2>
        <div className="mt-4 divide-y divide-white/15 border-y border-white/15 text-left">
          {faq.map((item) => (
            <details key={item.q} className="group py-3">
              <summary className="cursor-pointer text-sm font-semibold text-white">{item.q}</summary>
              <p className="mt-2 text-sm leading-6 text-white/75">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <PremiumPlanCompare
        className="mt-8"
        collapsed
        premiumPrice={`${formatPremiumUsdFromCents(monthlyBaseline)}/month`}
      />

      <div className="mx-auto mt-8 max-w-[560px]">{cta}</div>
      <div className="mx-auto mt-4 flex max-w-[560px] flex-col gap-2">
        <Link
          href={jobsHref}
          onClick={() => {
            markCompassSearchPending();
            trackFunnelOnce("continue_free", { from: "onboard" });
          }}
          className="inline-flex h-[50px] w-full items-center justify-center rounded-xl border border-white/55 bg-transparent text-base font-semibold text-white"
        >
          Continue browsing for free
        </Link>
        <p className="text-center text-xs text-white/70">No payment required to browse.</p>
      </div>
    </div>
  );
}
