"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { warmPage } from "../lib/warmPage";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import { trackFunnel, trackFunnelOnce } from "../lib/funnelTrack";
import { rememberedApplyRole } from "../lib/candidateApply";
import {
  BOARD_PREMIUM_PRICE,
  BOARD_PREMIUM_QUARTERLY_PRICE,
  BOARD_PREMIUM_YEARLY_PRICE,
  formatPremiumUsd,
  premiumPlanMonthlyEquivalent,
  premiumPlanSavePercent,
  type PremiumInterval,
} from "../lib/boardAccess";
import {
  PREMIUM_PLAN_ORDER,
  premiumBilledCopy,
  premiumPlanCadence,
  premiumPlanLabel,
  premiumRenewCopy,
} from "../lib/premiumCatalog";

type PlanChoice = { interval: PremiumInterval; amount: number; cadence: string; label: string; billed: string };

const LIVE_PLANS: PlanChoice[] = [
  {
    interval: "year",
    amount: BOARD_PREMIUM_YEARLY_PRICE,
    cadence: "year",
    label: "Annual",
    billed: premiumBilledCopy("year", Math.round(BOARD_PREMIUM_YEARLY_PRICE * 100)),
  },
  {
    interval: "quarter",
    amount: BOARD_PREMIUM_QUARTERLY_PRICE,
    cadence: "3 months",
    label: "Quarterly",
    billed: premiumBilledCopy("quarter", Math.round(BOARD_PREMIUM_QUARTERLY_PRICE * 100)),
  },
  {
    interval: "month",
    amount: BOARD_PREMIUM_PRICE,
    cadence: "month",
    label: "Monthly",
    billed: "Billed monthly.",
  },
];

function isPremiumInterval(value: string | undefined): value is PremiumInterval {
  return value === "month" || value === "quarter" || value === "year";
}

function sortPlans(plans: PlanChoice[]) {
  return [...plans].sort((a, b) => PREMIUM_PLAN_ORDER.indexOf(a.interval) - PREMIUM_PLAN_ORDER.indexOf(b.interval));
}

function plansFromCheckout(rows: Array<{ interval?: string; unitAmount?: number }> | undefined): PlanChoice[] {
  if (!Array.isArray(rows) || rows.length === 0) return LIVE_PLANS;
  const next: PlanChoice[] = [];
  for (const row of rows) {
    if (!isPremiumInterval(row.interval)) continue;
    if (typeof row.unitAmount !== "number") continue;
    next.push({
      interval: row.interval,
      amount: row.unitAmount / 100,
      cadence: premiumPlanCadence(row.interval),
      label: premiumPlanLabel(row.interval),
      billed:
        row.interval === "month"
          ? "Billed monthly."
          : premiumBilledCopy(row.interval, row.unitAmount),
    });
  }
  return next.length ? sortPlans(next) : LIVE_PLANS;
}

function planGridClass(count: number, columns: 1 | 2) {
  if (columns === 1) return "grid-cols-1";
  if (count >= 3) return "grid-cols-1 sm:grid-cols-3";
  return "grid-cols-1 sm:grid-cols-2";
}

export default function PremiumPlanChoices({
  from,
  layout = "priced",
  tone = "default",
  columns = 2,
  className = "",
  checkoutOpen,
  signInFrom = "/upgrade",
  cancelTo = "/upgrade",
  applyGreen = false,
  compact = false,
  initialPlans,
}: {
  from: string;
  layout?: "cards" | "priced" | "inline" | "offer" | "pass" | "upgrade";
  tone?: "default" | "inverse";
  columns?: 1 | 2;
  className?: string;
  /** About page only. Same green as Apply, without changing other Premium buttons. */
  applyGreen?: boolean;
  /** Compass onboarding only. Same prices and checkout, smaller cards. */
  compact?: boolean;
  /** Known on the server for the Premium page, so the buttons are ready in the first HTML. */
  checkoutOpen?: boolean;
  /** Where email and Google sign-in return. The upgrade page stays the default. */
  signInFrom?: string;
  /** Stripe cancel returns here. Only the Premium plan pages are accepted. */
  cancelTo?: string;
  initialPlans?: Array<{ interval?: string; unitAmount?: number }>;
}) {
  const router = useRouter();
  const { accessToken, loading } = useSupabaseAuth();
  const [busy, setBusy] = useState<PremiumInterval | null>(null);
  const [picked, setPicked] = useState<PremiumInterval>("year");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<boolean | null>(checkoutOpen ?? null);
  const [plans, setPlans] = useState<PlanChoice[]>(() => plansFromCheckout(initialPlans));
  const pending = useRef<PremiumInterval | null>(null);
  const inverse = tone === "inverse";

  useEffect(() => {
    trackFunnelOnce("paywall_view", { from });
  }, [from]);

  useEffect(() => {
    let cancelled = false;
    authFetch("/api/stripe/checkout", {}, accessToken)
      .then((response) => response.json())
      .then((data: { available?: boolean; plans?: Array<{ interval?: string; unitAmount?: number }> }) => {
        if (cancelled) return;
        if (checkoutOpen == null) setOpen(data.available === true);
        setPlans(plansFromCheckout(data.plans));
      })
      .catch(() => {
        if (!cancelled && checkoutOpen == null) setOpen(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, checkoutOpen]);

  const pay = useCallback(async (interval: PremiumInterval, token: string) => {
    setBusy(interval);
    setError("");
    try {
      const response = await authFetch(
        "/api/stripe/checkout",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ purpose: "board_access", interval, returnJobId: rememberedApplyRole(), cancelTo }),
        },
        token,
      );
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        setError(data.error || "Checkout is not available.");
        setBusy(null);
        return;
      }
      trackFunnel("checkout_started", { purpose: "board_access" });
      window.location.href = data.url;
    } catch {
      setError("Checkout is not available.");
      setBusy(null);
    }
  }, [cancelTo]);

  useEffect(() => {
    if (loading) return;
    const interval = pending.current;
    if (!interval) return;
    pending.current = null;
    if (!accessToken) {
      setBusy(null);
      warmPage(router, signInFrom);
      router.push(`/auth?from=${encodeURIComponent(signInFrom)}`);
      return;
    }
    void pay(interval, accessToken);
  }, [accessToken, loading, pay, router, signInFrom]);

  const startCheckout = (interval: PremiumInterval) => {
    trackFunnel("premium_click", { from });
    if (!accessToken) {
      if (loading) {
        pending.current = interval;
        setBusy(interval);
        return;
      }
      warmPage(router, signInFrom);
      router.push(`/auth?from=${encodeURIComponent(signInFrom)}`);
      return;
    }
    void pay(interval, accessToken);
  };

  const disabled = busy !== null || open === false;
  const grid = planGridClass(plans.length, columns);
  const inline = layout === "inline";
  const PLANS = plans;
  const pickedPlan = PLANS.find((plan) => plan.interval === picked) || PLANS[0];
  const monthlyAmount = PLANS.find((plan) => plan.interval === "month")?.amount || BOARD_PREMIUM_PRICE;

  if (layout === "pass") {
    return (
      <div className={className}>
        <div role="radiogroup" aria-label="Premium plan" className="mx-auto flex max-w-[440px] flex-col gap-3">
          {PLANS.map((plan) => {
            const selected = picked === plan.interval;
            const savePercent = premiumPlanSavePercent(plan.interval, monthlyAmount, plan.amount);
            return (
              <button
                key={plan.interval}
                type="button"
                role="radio"
                aria-checked={selected}
                data-premium-plan={plan.interval}
                onClick={() => setPicked(plan.interval)}
                className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-4 text-left ${selected ? "border-[#5EEAD4] bg-white/10" : "border-white/15 bg-white/5"}`}
              >
                <span>
                  <span className="block text-sm font-semibold text-white">{plan.label}</span>
                  <span className="block text-sm text-[#D6CDEA]">
                    {formatPremiumUsd(plan.amount)} / {plan.cadence}
                  </span>
                  <span className="block text-xs text-white/70">{premiumRenewCopy(plan.interval)}</span>
                </span>
                {plan.interval === "year" ? (
                  <span className="text-xs font-semibold text-[#5EEAD4]">Best value · Save {savePercent}%</span>
                ) : savePercent > 0 ? (
                  <span className="text-xs font-semibold text-[#5EEAD4]">Save {savePercent}%</span>
                ) : null}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          disabled={disabled}
          aria-busy={busy === picked}
          onClick={() => void startCheckout(picked)}
          className="mx-auto mt-4 flex h-12 w-full max-w-[440px] items-center justify-center rounded-xl bg-[#0F766E] text-base font-semibold text-white hover:bg-[#0D9488] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy === picked ? "Redirecting…" : `Continue · ${formatPremiumUsd(pickedPlan.amount)} / ${pickedPlan.cadence}`}
        </button>
        <p className="mt-2 text-center text-sm text-white/80">{premiumRenewCopy(picked)}</p>
        {open === false ? <p className="mt-3 text-center text-sm text-white/70">Premium checkout is not open.</p> : null}
        {error ? <p className="mt-3 text-center text-sm text-rose-200">{error}</p> : null}
      </div>
    );
  }

  if (layout === "cards") {
    return (
      <div className={className}>
        <div className={`grid ${grid} gap-3`}>
          {PLANS.map((plan) => {
            const yearly = plan.interval === "year";
            const selected = picked === plan.interval;
            const shown = premiumPlanMonthlyEquivalent(plan.interval, plan.amount);
            const savePercent = premiumPlanSavePercent(plan.interval, monthlyAmount, plan.amount);
            return (
              <button
                key={plan.interval}
                type="button"
                data-premium-plan={plan.interval}
                aria-pressed={selected}
                onClick={() => setPicked(plan.interval)}
                className={`cp-price-card ${yearly ? "cp-premium-year" : "cp-premium-month"} ${selected ? "is-on" : ""} ${selected && !yearly ? "cp-premium-month-on" : ""} flex h-full flex-col rounded-lg border px-6 py-6 text-left`}
              >
                <span className="flex items-center justify-between gap-2">
                  <p className="cp-price-name">{plan.label}</p>
                  {yearly ? (
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold text-white">Best value · Save {savePercent}%</span>
                  ) : savePercent > 0 ? (
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold text-white">Save {savePercent}%</span>
                  ) : null}
                </span>
                <p className="cp-price-amount">
                  {formatPremiumUsd(shown)}
                  <span className="cp-price-cadence"> / month</span>
                </p>
                <p className="mt-3 text-sm text-white">{plan.interval === "month" ? plan.billed : plan.billed}</p>
                <p className="mt-1 text-xs text-white/75">{premiumRenewCopy(plan.interval)}</p>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          disabled={disabled}
          aria-busy={busy === picked}
          onClick={() => void startCheckout(picked)}
          className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#0F766E] text-sm font-semibold text-white hover:bg-[#0D9488] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy === picked ? "Redirecting…" : `Upgrade for ${formatPremiumUsd(pickedPlan.amount)}`}
        </button>
        {open === false ? <span className="mt-3 block text-sm text-slate-600">Premium checkout is not open.</span> : null}
        {error ? <span className="mt-3 block text-sm text-rose-600">{error}</span> : null}
      </div>
    );
  }

  if (layout === "offer") {
    return (
      <div className={className}>
        <div className={`mx-auto grid ${compact ? "max-w-[560px] gap-2" : "max-w-5xl gap-4"} ${grid}`}>
          {PLANS.map((plan) => {
            const yearly = plan.interval === "year";
            const selected = picked === plan.interval;
            const shown = premiumPlanMonthlyEquivalent(plan.interval, plan.amount);
            const savePercent = premiumPlanSavePercent(plan.interval, monthlyAmount, plan.amount);
            return (
              <button
                key={plan.interval}
                type="button"
                data-premium-plan={plan.interval}
                aria-pressed={selected}
                onClick={() => setPicked(plan.interval)}
                className={`cp-price-card ${yearly ? "cp-premium-year" : "cp-premium-month"} ${selected ? "is-on" : ""} ${selected && !yearly ? "cp-premium-month-on" : ""} ${compact && yearly ? "cp-compass-year" : ""} flex w-full flex-col rounded-lg border text-left ${compact ? "min-h-0 p-3" : "min-h-44 p-6"}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <h2 className="cp-price-name">{compact ? `${plan.label} membership` : plan.label}</h2>
                  {yearly ? (
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold text-white">Best value · Save {savePercent}%</span>
                  ) : savePercent > 0 ? (
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold text-white">Save {savePercent}%</span>
                  ) : null}
                </span>
                <p className={`cp-price-amount ${compact ? "mt-2 text-[1.65rem]" : ""}`}>
                  {formatPremiumUsd(shown)}
                  <span className="cp-price-cadence"> / month</span>
                </p>
                <p className={`${compact ? "mt-1 text-xs" : "mt-3 text-sm"} text-white`}>
                  {plan.interval === "month" ? plan.billed : plan.billed}
                </p>
                <p className={`${compact ? "mt-1 text-xs" : "mt-1 text-xs"} text-white/75`}>{premiumRenewCopy(plan.interval)}</p>
              </button>
            );
          })}
        </div>
        <div className={`${compact ? "mt-3" : "mt-6"} flex justify-center`}>
          <button
            type="button"
            disabled={disabled}
            aria-busy={busy === picked}
            onClick={() => void startCheckout(picked)}
            className={`inline-flex w-full items-center justify-center rounded-lg bg-[#0D9488] px-6 font-semibold text-white hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:opacity-60 ${compact ? "h-[50px] max-w-[560px] text-base shadow-[0_0_16px_rgba(13,148,136,0.28)]" : "h-12 max-w-5xl text-sm"}`}
          >
            {busy === picked ? "Redirecting…" : compact ? `Upgrade for ${formatPremiumUsd(pickedPlan.amount)}/${pickedPlan.cadence}` : `Upgrade for ${formatPremiumUsd(pickedPlan.amount)}`}
          </button>
        </div>
        <ul className={`mx-auto flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-white/80 ${compact ? "mt-2 max-w-[560px] text-xs" : "mt-4 max-w-5xl text-sm"}`}>
          <li className="inline-flex items-center gap-2">
            <svg viewBox="0 0 20 20" className="h-4 w-4 text-[#22c55e]" aria-hidden="true">
              <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M6.5 10.2l2.2 2.2 4.8-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Cancel any time
          </li>
          <li className="inline-flex items-center gap-2">
            <svg viewBox="0 0 20 20" className="h-4 w-4 text-[#22c55e]" aria-hidden="true">
              <rect x="4" y="9" width="12" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M7 9V6.5a3 3 0 016 0V9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            Secure payment with Stripe
          </li>
        </ul>
        {open === false ? <p className="mt-3 text-center text-sm text-white/70">Premium checkout is not open.</p> : null}
        {error ? <p className="mt-3 text-center text-sm text-rose-200">{error}</p> : null}
      </div>
    );
  }

  if (layout === "upgrade") {
    const cta = `Unlock Premium – ${formatPremiumUsd(pickedPlan.amount)}/${pickedPlan.cadence}`;
    return (
      <div className={className}>
        <div className={`mx-auto grid max-w-5xl ${grid} gap-4`}>
          {PLANS.map((plan) => {
            const yearly = plan.interval === "year";
            const selected = picked === plan.interval;
            const shown = premiumPlanMonthlyEquivalent(plan.interval, plan.amount);
            const savePercent = premiumPlanSavePercent(plan.interval, monthlyAmount, plan.amount);
            return (
              <button
                key={plan.interval}
                type="button"
                data-premium-plan={plan.interval}
                aria-pressed={selected}
                onClick={() => setPicked(plan.interval)}
                className={`cp-upgrade-plan ${yearly ? "cp-upgrade-year" : "cp-upgrade-month"} ${selected ? "is-on" : ""} flex min-h-44 w-full flex-col rounded-xl border p-6 text-left`}
              >
                <span className="flex items-center justify-between gap-2">
                  <h2 className="cp-price-name">{plan.label}</h2>
                  {yearly ? (
                    <span className="rounded-full bg-[#C4B5FD] px-2.5 py-0.5 text-xs font-semibold text-[#282241]">
                      Best value · Save {savePercent}%
                    </span>
                  ) : savePercent > 0 ? (
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold text-white">Save {savePercent}%</span>
                  ) : null}
                </span>
                <p className="cp-price-amount">
                  {formatPremiumUsd(shown)}
                  <span className="cp-price-cadence"> / month</span>
                </p>
                <p className="mt-3 text-sm text-white">{plan.interval === "month" ? `${formatPremiumUsd(plan.amount)} billed monthly` : plan.billed}</p>
                <p className="mt-1 text-xs text-white/75">{premiumRenewCopy(plan.interval)}</p>
                <p className="mt-2 text-xs text-white/70">Same Premium features.</p>
              </button>
            );
          })}
        </div>
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            disabled={disabled}
            aria-busy={busy === picked}
            onClick={() => void startCheckout(picked)}
            className="inline-flex h-12 w-full max-w-5xl items-center justify-center rounded-lg bg-[#0D9488] px-6 text-sm font-semibold text-white hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy === picked ? "Redirecting…" : cta}
          </button>
        </div>
        <ul className="mx-auto mt-4 flex max-w-5xl flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-white/80">
          <li className="inline-flex items-center gap-2">
            <svg viewBox="0 0 20 20" className="h-4 w-4 text-[#22c55e]" aria-hidden="true">
              <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M6.5 10.2l2.2 2.2 4.8-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Cancel any time
          </li>
          <li className="inline-flex items-center gap-2">
            <svg viewBox="0 0 20 20" className="h-4 w-4 text-[#22c55e]" aria-hidden="true">
              <rect x="4" y="9" width="12" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M7 9V6.5a3 3 0 016 0V9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            Secure payment with Stripe
          </li>
        </ul>
        {open === false ? <p className="mt-3 text-center text-sm text-white/70">Premium checkout is not open.</p> : null}
        {error ? <p className="mt-3 text-center text-sm text-rose-200">{error}</p> : null}
      </div>
    );
  }

  const Root = inline ? "span" : "div";
  const Group = inline ? "span" : "div";
  return (
    <Root className={inline ? `inline-flex flex-wrap items-center gap-2 ${className}` : className}>
      <Group className={inline ? "contents" : `grid ${grid} gap-3`}>
        {PLANS.map((plan) => {
          const label = busy === plan.interval ? "Redirecting…" : `Upgrade for ${formatPremiumUsd(plan.amount)}`;
          const buttonClass = inline
            ? inverse
              ? "inline-flex h-8 items-center justify-center rounded-full bg-white px-3 text-xs font-semibold text-[#282241] hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
              : "inline-flex h-8 items-center justify-center rounded-full bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
            : inverse
            ? "inline-flex h-11 w-full items-center justify-center rounded-lg bg-white text-sm font-semibold text-[#282241] transition-colors duration-200 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-60"
            : applyGreen
            ? "inline-flex h-11 w-full items-center justify-center rounded-md bg-[#0F766E] text-sm font-semibold text-white hover:bg-[#0D9488] disabled:cursor-not-allowed disabled:opacity-60"
            : "inline-flex h-11 w-full items-center justify-center rounded-md bg-teal-600 text-sm font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60";
          const Item = inline ? "span" : "div";
          return (
            <Item key={plan.interval}>
              <button
                type="button"
                data-premium-plan={plan.interval}
                disabled={disabled}
                aria-busy={busy === plan.interval}
                onClick={() => void startCheckout(plan.interval)}
                className={buttonClass}
              >
                {label}
              </button>
            </Item>
          );
        })}
      </Group>
      {open === false ? (
        <span className={inline ? "text-xs text-slate-500" : `mt-3 block text-sm ${inverse ? "text-indigo-100" : "text-slate-600"}`}>
          Premium checkout is not open.
        </span>
      ) : null}
      {error ? (
        <span className={inline ? "text-xs text-rose-600" : `mt-3 block text-sm ${inverse ? "text-rose-100" : "text-rose-600"}`}>
          {error}
        </span>
      ) : null}
    </Root>
  );
}
