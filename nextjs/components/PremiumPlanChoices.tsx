"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import { trackFunnel, trackFunnelOnce } from "../lib/funnelTrack";
import { rememberedApplyRole } from "../lib/candidateApply";
import {
  BOARD_PREMIUM_PRICE,
  BOARD_PREMIUM_YEARLY_PRICE,
  formatPremiumUsd,
  type PremiumInterval,
} from "../lib/boardAccess";
const PLANS: { interval: PremiumInterval; amount: number; cadence: string; label: string; billed: string }[] = [
  { interval: "month", amount: BOARD_PREMIUM_PRICE, cadence: "month", label: "Monthly", billed: "Billed each month." },
  { interval: "year", amount: BOARD_PREMIUM_YEARLY_PRICE, cadence: "year", label: "Yearly", billed: "Billed once a year." },
];

export default function PremiumPlanChoices({
  from,
  layout = "priced",
  tone = "default",
  columns = 2,
  className = "",
  checkoutOpen,
  signInFrom = "/upgrade",
}: {
  from: string;
  layout?: "cards" | "priced" | "inline" | "offer";
  tone?: "default" | "inverse";
  columns?: 1 | 2;
  className?: string;
  /** Known on the server for the Premium page, so the buttons are ready in the first HTML. */
  checkoutOpen?: boolean;
  /** Where email and Google sign-in return. The upgrade page stays the default. */
  signInFrom?: string;
}) {
  const router = useRouter();
  const { accessToken, loading } = useSupabaseAuth();
  const [busy, setBusy] = useState<PremiumInterval | null>(null);
  const [picked, setPicked] = useState<PremiumInterval>("year");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<boolean | null>(checkoutOpen ?? null);
  const pending = useRef<PremiumInterval | null>(null);
  const inverse = tone === "inverse";

  useEffect(() => {
    trackFunnelOnce("paywall_view", { from });
  }, [from]);

  useEffect(() => {
    if (checkoutOpen != null) return;
    let cancelled = false;
    authFetch("/api/stripe/checkout", {}, accessToken)
      .then((response) => response.json())
      .then((data: { available?: boolean }) => {
        if (!cancelled) setOpen(data.available === true);
      })
      .catch(() => {
        if (!cancelled) setOpen(false);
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
          body: JSON.stringify({ purpose: "board_access", interval, returnJobId: rememberedApplyRole() }),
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
      trackFunnel("checkout_start", { purpose: "board_access" });
      window.location.href = data.url;
    } catch {
      setError("Checkout is not available.");
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    const interval = pending.current;
    if (!interval) return;
    pending.current = null;
    if (!accessToken) {
      setBusy(null);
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
      router.push(`/auth?from=${encodeURIComponent(signInFrom)}`);
      return;
    }
    void pay(interval, accessToken);
  };

  const disabled = busy !== null || open === false;
  const grid = columns === 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2";
  const inline = layout === "inline";
  const pickedPlan = PLANS.find((plan) => plan.interval === picked) || PLANS[1];

  if (layout === "offer") {
    return (
      <div className={className}>
        <div className="mx-auto grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
          {PLANS.map((plan) => {
            const yearly = plan.interval === "year";
            const selected = picked === plan.interval;
            return (
              <button
                key={plan.interval}
                type="button"
                data-premium-plan={plan.interval}
                aria-pressed={selected}
                onClick={() => setPicked(plan.interval)}
                className={`${yearly ? "cp-plan-year" : "cp-plan-free"} flex min-h-40 w-full flex-col rounded-2xl border p-5 text-left text-[#231F33] ${selected ? "outline outline-2 outline-offset-4 outline-white" : ""}`}
              >
                <h2 className="text-lg font-semibold">{plan.label}</h2>
                <p className="mt-4 text-5xl font-bold tracking-tight text-[#0F766E]">
                  {formatPremiumUsd(plan.amount)}
                  <span className="text-base font-medium text-[#5F5A6B]"> / {plan.cadence}</span>
                </p>
                <p className="mt-3 text-sm text-[#5F5A6B]">{plan.billed}</p>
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
            className="inline-flex h-12 w-full max-w-md items-center justify-center rounded-xl bg-[#0D9488] px-6 text-sm font-semibold text-white hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy === picked ? "Redirecting…" : `Continue · ${formatPremiumUsd(pickedPlan.amount)} / ${pickedPlan.cadence}`}
          </button>
        </div>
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
          const label =
            busy === plan.interval
              ? "Redirecting…"
              : layout === "cards"
                ? `Continue ${plan.label.toLowerCase()}`
                : `${formatPremiumUsd(plan.amount)} / ${plan.cadence}`;
          const buttonClass = inline
            ? inverse
              ? "inline-flex h-8 items-center justify-center rounded-full bg-white px-3 text-xs font-semibold text-[#282241] hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
              : "inline-flex h-8 items-center justify-center rounded-full bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
            : layout === "cards"
            ? "inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#E9E5F0] text-sm font-semibold text-[#191629] hover:bg-[#F1EEF7] disabled:cursor-not-allowed disabled:opacity-60"
            : inverse
            ? "inline-flex h-11 w-full items-center justify-center rounded-lg bg-white text-sm font-semibold text-[#282241] transition-colors duration-200 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-60"
            : "inline-flex h-11 w-full items-center justify-center rounded-md bg-teal-600 text-sm font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60";
          const Item = layout === "cards" ? "div" : inline ? "span" : "div";
          return (
            <Item
              key={plan.interval}
              className={layout === "cards" ? "flex h-full flex-col rounded-2xl border border-[#BDA66B] bg-[#191629] px-4 py-4 text-left text-[#E5D69E]" : ""}
            >
              {layout === "cards" ? (
                <>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5D69E]">{plan.label}</p>
                  <p className="mt-2 text-[#E5D69E]">
                    <span className="text-4xl font-bold tracking-tight">{formatPremiumUsd(plan.amount)}</span>
                    <span className="text-sm font-medium text-[#E5D69E]/80"> / {plan.cadence}</span>
                  </p>
                  <p className="mt-1 text-xs text-[#E5D69E]/80">{plan.billed}</p>
                </>
              ) : null}
              <button
                type="button"
                data-premium-plan={plan.interval}
                disabled={disabled}
                aria-busy={busy === plan.interval}
                onClick={() => void startCheckout(plan.interval)}
                className={`${buttonClass} ${layout === "cards" ? "mt-4" : ""}`}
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
