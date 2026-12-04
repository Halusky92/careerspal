"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useSupabaseAuth } from "../../components/Providers";
import { authFetch } from "../../lib/authFetch";
import { parseAlertQuery, serializeAlertQuery } from "../../lib/categories";
import { ALERT_MIN_SALARIES, ALERT_REGIONS, ALERT_WORK_MODES, type AlertRegion, type AlertWorkMode } from "../../lib/alertPrefs";
import AlertCategoryPicker from "../../components/AlertCategoryPicker";
import AlertToolPicker from "../../components/AlertToolPicker";
import PublicSubscriberNote from "../../components/PublicSubscriberNote";
import PremiumPlanChoices from "../../components/PremiumPlanChoices";
import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "../../lib/boardAccess";

type AlertsClientProps = {
  initialCategory?: string | null;
  subscriberCount?: number | null;
};

const FACTS = [
  "Tuesday and Friday, after a role is public.",
  "No account required.",
  `Premium: ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month or ${formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year. An email after each search, including the first 24 hours.`,
];

function Fact({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white" aria-hidden>
        <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M3.5 8.2 6.4 11.1 12.5 4.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span>{children}</span>
    </li>
  );
}

export default function AlertsClient({ initialCategory, subscriberCount = null }: AlertsClientProps) {
  const { profile, accessToken, loading } = useSupabaseAuth();
  const [email, setEmail] = useState("");
  const [selected, setSelected] = useState<string[]>(() => parseAlertQuery(initialCategory));
  const [minSalary, setMinSalary] = useState(0);
  const [region, setRegion] = useState<AlertRegion>("anywhere");
  const [workMode, setWorkMode] = useState<AlertWorkMode>("any");
  const [tools, setTools] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [status, setStatus] = useState<"idle" | "ok" | "error">("idle");

  const query = useMemo(() => serializeAlertQuery(selected), [selected]);
  const hasSession = Boolean(profile?.email);
  const selectClass = "mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800";

  const handleSubscribe = async () => {
    setSaving(true);
    setSaveMsg("");
    setStatus("idle");
    try {
      const targetEmail = hasSession ? profile?.email || "" : email.trim();
      if (!targetEmail) {
        setStatus("error");
        setSaveMsg("Enter an email address.");
        return;
      }

      if (hasSession && accessToken) {
        await authFetch(
          "/api/alerts",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query, minSalary, region, workMode, tools }),
          },
          accessToken,
        );
      }

      const response = await fetch("/api/alerts/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: targetEmail,
          categories: selected,
          minSalary,
          region,
          workMode,
          tools,
        }),
      });
      const payload = (await response.json()) as { error?: string; existing?: boolean; pendingConfirm?: boolean };
      if (!response.ok) {
        setStatus("error");
        setSaveMsg(payload.error || "Unable to subscribe right now.");
        return;
      }
      setStatus("ok");
      setSaveMsg(payload.pendingConfirm ? "Check your inbox to confirm." : payload.existing ? "Preferences saved." : "You’re subscribed.");
    } catch {
      setStatus("error");
      setSaveMsg("Unable to subscribe right now.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-sm sm:px-7 sm:py-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-700">Email alerts</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">New roles by email</h1>
      <ul className="mt-4 space-y-2 text-sm text-slate-700">
        {FACTS.map((fact) => (
          <Fact key={fact}>
            {fact}
            {fact.startsWith("Premium:") ? (
              <>
                {" "}
                <Link
                  href="/upgrade"
                  className="font-medium text-indigo-700 underline decoration-indigo-200 underline-offset-2 hover:text-indigo-900"
                >
                  See Premium
                </Link>
              </>
            ) : null}
          </Fact>
        ))}
      </ul>
      <PremiumPlanChoices from="alerts" layout="priced" className="mt-4 max-w-md" />
      <PublicSubscriberNote count={subscriberCount} className="mt-3 text-xs text-slate-500" />

      <div className="mt-6 space-y-5">
        <AlertCategoryPicker selected={selected} onChange={setSelected} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Minimum salary</span>
            <select value={minSalary} onChange={(event) => setMinSalary(Number(event.target.value))} className={selectClass}>
              {ALERT_MIN_SALARIES.map((amount) => (
                <option key={amount} value={amount}>
                  {amount === 0 ? "Any listed salary" : `$${Math.round(amount / 1000)}k+ a year`}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Region</span>
            <select value={region} onChange={(event) => setRegion(event.target.value as AlertRegion)} className={selectClass}>
              {ALERT_REGIONS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Work mode</span>
            <select
              value={workMode}
              onChange={(event) => setWorkMode(event.target.value as AlertWorkMode)}
              className={selectClass}
            >
              {ALERT_WORK_MODES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <AlertToolPicker selected={tools} onChange={setTools} label="Tools, optional" />

        {loading ? (
          <p className="text-sm text-slate-600">Loading…</p>
        ) : (
          <div className="space-y-3">
            {hasSession ? (
              <p className="text-sm text-slate-600">Goes to {profile?.email}.</p>
            ) : (
              <input
                id="alert-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="Your email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400"
              />
            )}
            <button
              type="button"
              onClick={handleSubscribe}
              disabled={saving || (!hasSession && !email.trim())}
              className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? "Saving…" : hasSession ? "Save alert" : "Get email alerts"}
            </button>
            {hasSession ? (
              <Link href="/account?tab=alerts" className="block text-center text-sm font-medium text-indigo-700 hover:text-indigo-800">
                Manage in account
              </Link>
            ) : null}
          </div>
        )}

        {saveMsg ? (
          <p className={`text-sm ${status === "error" ? "text-rose-700" : "text-emerald-800"}`}>{saveMsg}</p>
        ) : null}

        <p className="text-center text-xs text-slate-500">Unsubscribe anytime from the email.</p>
      </div>
    </div>
  );
}
