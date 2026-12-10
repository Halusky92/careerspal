"use client";

import React, { useLayoutEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSupabaseAuth } from "../../components/Providers";
import { authFetch } from "../../lib/authFetch";
import { CATEGORY_HUBS, parseAlertQuery, serializeAlertQuery } from "../../lib/categories";
import { ALERT_MIN_SALARIES, ALERT_REGIONS, type AlertRegion, type AlertWorkMode } from "../../lib/alertPrefs";
import { POSTING_TOOLS, toggleTool } from "../../lib/postingTools";
import PublicSubscriberNoteClient from "../../components/PublicSubscriberNoteClient";
import PremiumPlanChoices from "../../components/PremiumPlanChoices";
import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "../../lib/boardAccess";

type AlertsClientProps = {
  initialCategory?: string | null;
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Check({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <label className="flex items-center gap-2.5 py-1 text-sm text-slate-800">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
      {label}
    </label>
  );
}

export default function AlertsClient({ initialCategory = null }: AlertsClientProps) {
  const { profile, accessToken, loading } = useSupabaseAuth();
  const [selected, setSelected] = useState<string[]>(() => parseAlertQuery(initialCategory));
  const [minSalary, setMinSalary] = useState(0);
  const [region, setRegion] = useState<AlertRegion>("anywhere");
  const [remoteOn, setRemoteOn] = useState(false);
  const [hybridOn, setHybridOn] = useState(false);
  const [tools, setTools] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [status, setStatus] = useState<"idle" | "ok" | "error">("idle");

  useLayoutEffect(() => {
    if (initialCategory) return;
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("category") || params.get("query");
    if (raw) setSelected(parseAlertQuery(raw));
  }, [initialCategory]);

  const workMode: AlertWorkMode = remoteOn === hybridOn ? "any" : remoteOn ? "remote" : "hybrid";
  const query = useMemo(() => serializeAlertQuery(selected), [selected]);
  const hasSession = Boolean(profile?.email);
  const allOn = selected.includes("all") || selected.length >= CATEGORY_HUBS.length;
  const salaryIndex = Math.max(0, ALERT_MIN_SALARIES.indexOf(minSalary as (typeof ALERT_MIN_SALARIES)[number]));

  const toggleCategory = (slug: string) => {
    const current = allOn ? CATEGORY_HUBS.map((hub) => hub.slug) : selected.filter((item) => item !== "all");
    const next = current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug];
    if (next.length === 0 || next.length >= CATEGORY_HUBS.length) setSelected(["all"]);
    else setSelected(next);
  };

  const handleSubscribe = async () => {
    setSaving(true);
    setSaveMsg("");
    setStatus("idle");
    try {
      if (!hasSession || !accessToken) {
        setStatus("error");
        setSaveMsg("Create an account to get alerts.");
        return;
      }
      const targetEmail = profile?.email || "";
      if (!targetEmail) {
        setStatus("error");
        setSaveMsg("Create an account to get alerts.");
        return;
      }

      await authFetch(
        "/api/alerts",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, minSalary, region, workMode, tools }),
        },
        accessToken,
      );

      const response = await authFetch(
        "/api/alerts/subscribe",
        {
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
        },
        accessToken,
      );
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
    <div className="rounded-lg border border-[#c8c2dc] bg-white px-5 py-6 shadow-[0_16px_40px_rgba(28,23,51,0.12)] sm:px-7">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubscribe();
        }}
        className="space-y-6"
      >
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Email address</span>
          {loading ? (
            <p className="mt-2 text-sm text-slate-600">Loading…</p>
          ) : hasSession ? (
            <p className="mt-2 text-sm text-slate-800">{profile?.email}</p>
          ) : (
            <p className="mt-2 text-sm text-slate-800">Create an account to get this email.</p>
          )}
        </label>

        <Section title="Locations">
          <p className="mb-2 text-xs leading-5 text-slate-500">Anywhere, Europe / EMEA, the United States, or Asia. One region per alert.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2">
            {ALERT_REGIONS.map((item) => (
              <Check key={item.id} checked={region === item.id} onChange={() => setRegion(item.id)} label={item.label} />
            ))}
          </div>
        </Section>

        <Section title="Work mode">
          <div className="grid grid-cols-2">
            <Check checked={remoteOn} onChange={() => setRemoteOn((on) => !on)} label="Remote" />
            <Check checked={hybridOn} onChange={() => setHybridOn((on) => !on)} label="Hybrid" />
          </div>
          <p className="mt-1 text-xs text-slate-500">Leave both clear to include remote and hybrid.</p>
        </Section>

        <Section title="Salary">
          <p className="text-sm font-medium text-slate-800">
            {minSalary > 0 ? `$${Math.round(minSalary / 1000)}k+ a year` : "Any listed salary"}
          </p>
          <input
            type="range"
            min={0}
            max={ALERT_MIN_SALARIES.length - 1}
            step={1}
            value={salaryIndex}
            onChange={(event) => setMinSalary(ALERT_MIN_SALARIES[Number(event.target.value)] ?? 0)}
            aria-label="Minimum salary"
            className="mt-2 w-full accent-indigo-600"
          />
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Optional. A role is included when its listed yearly pay reaches this floor. USD.
          </p>
        </Section>

        <Section title="Categories">
          <div className="grid grid-cols-1 sm:grid-cols-2">
            {CATEGORY_HUBS.map((hub) => (
              <Check
                key={hub.slug}
                checked={allOn || selected.includes(hub.slug)}
                onChange={() => toggleCategory(hub.slug)}
                label={hub.label}
              />
            ))}
          </div>
        </Section>

        <Section title="Tools">
          <p className="mb-1 text-xs text-slate-500">Optional. The role must already list every tool you check.</p>
          <div className="grid grid-cols-1 items-start sm:grid-cols-2">
            {POSTING_TOOLS.map((tool) => (
              <Check
                key={tool}
                checked={tools.some((item) => item.toLowerCase() === tool.toLowerCase())}
                onChange={() => setTools(toggleTool(tools, tool))}
                label={tool}
              />
            ))}
          </div>
        </Section>

        <div>
          {hasSession ? (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-teal-600 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save alert"}
            </button>
          ) : (
            <Link
              href="/auth?from=%2Falerts"
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-teal-600 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Create an account
            </Link>
          )}
          <p className="mt-3 text-center text-xs leading-5 text-slate-500">
            A free account gets one email a week, on Tuesday, after a role is public. Premium is {formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month or {formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year. It sends that search after each search, including the first 72 hours.
          </p>
          <PremiumPlanChoices from="alerts" layout="priced" className="mx-auto mt-3 max-w-md" />
          <PublicSubscriberNoteClient className="mt-2 text-center text-xs text-slate-500" />
          {hasSession ? (
            <Link href="/account?tab=alerts" className="mt-2 block text-center text-sm font-medium text-indigo-700 hover:text-indigo-800">
              Manage in account
            </Link>
          ) : null}
          {saveMsg ? (
            <p className={`mt-3 text-center text-sm ${status === "error" ? "text-rose-700" : "text-emerald-800"}`}>{saveMsg}</p>
          ) : null}
          <p className="mt-3 text-center text-xs text-slate-500">Unsubscribe anytime from the email.</p>
        </div>
      </form>
    </div>
  );
}
