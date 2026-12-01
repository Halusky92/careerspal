"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabaseAuth } from "../../components/Providers";
import { authFetch } from "../../lib/authFetch";
import { trackFunnel } from "../../lib/funnelTrack";
import { BOARD_PREMIUM_PRICE } from "../../lib/boardAccess";
import { primaryPress } from "../../lib/sitePress";

const EXAMPLES = [
  {
    title: "Senior Manager, Deal Desk",
    company: "Deepgram",
    place: "United States",
    salary: "$168k–$206k / year",
  },
  {
    title: "Revenue Operations Manager",
    company: "GitLab",
    place: "United States",
    salary: "$115k–$194k / year",
  },
  {
    title: "Product Operations Manager",
    company: "Onebrief",
    place: "United States",
    salary: "$140k–$170k / year",
  },
] as const;

const BENEFITS = [
  { title: "24h early access", text: "See new roles before a free account." },
  { title: "Faster alerts", text: "An email after each search when a role matches." },
  { title: "More saved searches", text: "More than one saved search." },
] as const;

function Check() {
  return (
    <svg viewBox="0 0 16 16" className="mx-auto h-4 w-4 text-indigo-600" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M3.5 8.2 6.4 11.1 12.5 4.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function subscriberFrom(profile: { premiumUntil?: string | null; subscriptionStatus?: string | null; role?: string | null } | null) {
  if (!profile || profile.role === "admin") return false;
  const status = profile.subscriptionStatus || "";
  const until = profile.premiumUntil ? Date.parse(profile.premiumUntil) : 0;
  return status === "active" || status === "trialing" || status === "past_due" || (Number.isFinite(until) && until > Date.now());
}

export default function UpgradePage() {
  const router = useRouter();
  const { accessToken, profile, loading } = useSupabaseAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<boolean | null>(null);
  const subscriber = subscriberFrom(profile);

  useEffect(() => {
    if (loading) return;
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
  }, [accessToken, loading]);

  const startCheckout = async () => {
    if (!accessToken) {
      router.push(`/auth?from=${encodeURIComponent("/upgrade")}`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await authFetch(
        "/api/stripe/checkout",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ purpose: "board_access" }),
        },
        accessToken,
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
  };

  const openPortal = async () => {
    if (!accessToken) {
      router.push(`/auth?from=${encodeURIComponent("/upgrade")}`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await authFetch("/api/stripe/portal", { method: "POST" }, accessToken);
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        setError(data.error || "Open billing in your account settings after the first payment.");
        setBusy(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Billing portal is not available.");
      setBusy(false);
    }
  };

  const unlockButton = (key: string) => (
    <button
      key={key}
      type="button"
      disabled={busy || loading || open !== true}
      onClick={() => void startCheckout()}
      className={`inline-flex h-11 w-full items-center justify-center rounded-lg text-sm font-semibold ${primaryPress}`}
      aria-busy={busy}
    >
      {busy ? "Redirecting…" : "Unlock Premium"}
    </button>
  );

  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:py-14">
      <div className="text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-indigo-700">CareersPal Premium</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
          Your next opportunity. Before everyone else on CareersPal.
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
          New roles for the first 24 hours, and an email after each search when a role matches your saved search.
        </p>
        <p className="mt-6 text-slate-950">
          <span className="text-5xl font-semibold tracking-tight">${BOARD_PREMIUM_PRICE}</span>
          <span className="text-sm text-slate-500"> / month</span>
        </p>
        <div className="mx-auto mt-5 max-w-sm">{open === false ? <p className="text-sm text-slate-600">Premium checkout is not open.</p> : unlockButton("top")}</div>
        <p className="mt-3 text-xs text-slate-500">Payment via Stripe · Cancel anytime</p>
        {subscriber ? (
          <button type="button" disabled={busy || loading} onClick={() => void openPortal()} className="mt-2 text-sm font-medium text-indigo-700 disabled:opacity-50">
            Manage subscription
          </button>
        ) : null}
        {error ? <p className="mt-3 text-sm text-rose-600">{error}</p> : null}
      </div>

      <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {BENEFITS.map((item) => (
          <div key={item.title} className="rounded-xl border border-slate-200 px-3 py-3 text-center">
            <p className="text-sm font-semibold text-slate-900">{item.title}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">{item.text}</p>
          </div>
        ))}
      </div>

      <div className="mt-10">
        <h2 className="text-sm font-semibold text-slate-900">A preview of the first 24 hours</h2>
        <p className="mt-1 text-sm text-slate-500">Examples only. These are not live listings.</p>
        <div className="mt-3 space-y-3">
          {EXAMPLES.map((job) => (
            <div key={job.title} className="rounded-xl border border-[#c6a15b] bg-[#fbf8f2] px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center rounded bg-[#e4c56a] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-950">
                  Premium
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Example</span>
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-950">{job.title}</p>
              <p className="text-xs text-slate-500">{job.company}</p>
              <div className="mt-2 flex items-center justify-between gap-3">
                <p className="text-xs text-slate-500">Remote · {job.place}</p>
                <p className="text-sm font-semibold text-emerald-700">{job.salary}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-10">
        <h2 className="text-sm font-semibold text-slate-900">Choose your advantage</h2>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-slate-400">
              <th className="py-2 text-left font-medium" />
              <th className="py-2 text-center font-medium">Free</th>
              <th className="rounded-t-lg bg-[#fbf8f2] py-2 text-center font-semibold text-slate-800">Premium</th>
            </tr>
          </thead>
          <tbody className="text-slate-700">
            {[
              ["Browse public jobs", "yes", "yes"],
              ["Saved searches", "1", "More than one"],
              ["Email alerts", "Tue & Fri", "After each search"],
              ["24h early access", "no", "yes"],
              ["Monthly price", "$0", `$${BOARD_PREMIUM_PRICE}`],
            ].map(([label, free, paid]) => (
              <tr key={label} className="border-t border-slate-100">
                <th className="py-2.5 text-left text-sm font-medium text-slate-800">{label}</th>
                <td className="py-2.5 text-center text-slate-600">{free === "yes" ? <Check /> : free === "no" ? "—" : free}</td>
                <td className="bg-[#fbf8f2] py-2.5 text-center font-medium text-slate-900">{paid === "yes" ? <Check /> : paid}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-5">{open === false ? null : unlockButton("bottom")}</div>
      </div>

      <p className="mt-8 text-center text-xs leading-5 text-slate-500">
        Monthly subscription. It renews automatically until you cancel. Canceling keeps Premium until the end of the paid period. A failed renewal keeps that period while Stripe retries. A refund ends Premium immediately.
      </p>
    </div>
  );
}
