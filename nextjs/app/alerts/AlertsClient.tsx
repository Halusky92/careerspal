"use client";

import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSupabaseAuth } from "../../components/Providers";
import { authFetch } from "../../lib/authFetch";
import { CATEGORY_HUBS, parseAlertQuery, serializeAlertQuery } from "../../lib/categories";
import { ALERT_MIN_SALARIES, ALERT_REGIONS, type AlertRegion, type AlertWorkMode } from "../../lib/alertPrefs";
import { POSTING_TOOLS, toggleTool } from "../../lib/postingTools";
import PublicSubscriberNoteClient from "../../components/PublicSubscriberNoteClient";
import PremiumPlanChoices from "../../components/PremiumPlanChoices";
import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "../../lib/boardAccess";
import { companyFollowPitch, FREE_COMPANY_SAVE_LIMIT } from "../../lib/savedCompanies";
import { rememberSavedCompany } from "../../components/SaveCompanyButton";

type AlertsClientProps = {
  initialCategory?: string | null;
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5F5A6B]">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Check({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <label className="flex items-center gap-2.5 py-1 text-sm text-[#231F33]">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 rounded border-[#D5CDE3] accent-[#0D9488]" />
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
  const [sheet, setSheet] = useState<"jobs" | "companies">("jobs");
  const [savedCompanies, setSavedCompanies] = useState<{ slug: string; name: string }[]>([]);
  const [companiesLoaded, setCompaniesLoaded] = useState(false);
  const [companiesError, setCompaniesError] = useState(false);
  const [companyPlan, setCompanyPlan] = useState<"unknown" | "free" | "paid">("unknown");

  useLayoutEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("sheet") === "companies") setSheet("companies");
    if (initialCategory) return;
    const raw = params.get("category") || params.get("query");
    if (raw) setSelected(parseAlertQuery(raw));
  }, [initialCategory]);

  useEffect(() => {
    if (loading) return;
    if (!accessToken) {
      setSavedCompanies([]);
      setCompanyPlan("unknown");
      setCompaniesError(false);
      setCompaniesLoaded(true);
      return;
    }
    let cancel = false;
    void authFetch("/api/saved-companies", { cache: "no-store" }, accessToken)
      .then(async (response) => {
        if (cancel) return;
        if (!response.ok) {
          setCompaniesError(true);
          setCompaniesLoaded(true);
          return;
        }
        const body = (await response.json()) as { savedCompanies?: { slug?: string; name?: string }[]; paid?: boolean };
        if (cancel) return;
        setSavedCompanies(
          (body.savedCompanies || [])
            .map((row) => ({ slug: (row.slug || "").trim(), name: (row.name || "").trim() }))
            .filter((row) => row.slug),
        );
        setCompanyPlan(body.paid === true ? "paid" : body.paid === false ? "free" : "unknown");
        setCompaniesError(false);
        setCompaniesLoaded(true);
      })
      .catch(() => {
        if (!cancel) setCompaniesLoaded(true);
      });
    return () => {
      cancel = true;
    };
  }, [accessToken, loading]);

  const unsaveCompany = async (slug: string) => {
    if (!accessToken) return;
    const previous = savedCompanies;
    setSavedCompanies((current) => current.filter((company) => company.slug !== slug));
    rememberSavedCompany(slug, false);
    const response = await authFetch(
      "/api/saved-companies",
      { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug }) },
      accessToken,
    );
    if (!response.ok) {
      setSavedCompanies(previous);
      rememberSavedCompany(slug, true);
    }
  };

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

  const sheets = [
    { id: "jobs" as const, label: "Jobs" },
    { id: "companies" as const, label: "Companies" },
  ];

  return (
    <div>
      <div className="flex items-end gap-1 pl-3" role="tablist" aria-label="Alert sheets">
        {sheets.map((item) => {
          const active = sheet === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`alert-tab-${item.id}`}
              aria-selected={active}
              aria-controls="alert-sheet"
              onClick={() => setSheet(item.id)}
              className={[
                "rounded-t-lg border px-4 pb-2 pt-1.5 text-sm font-semibold",
                active
                  ? "relative z-10 -mb-px border-[#D5CDE3] border-b-[#F1EEF7] bg-[#F1EEF7] text-[#231F33]"
                  : "mb-px border-[#C4BDD2] bg-[#D9D3E4] text-[#5F5A6B] hover:bg-[#E4DFEC]",
              ].join(" ")}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    <div id="alert-sheet" role="tabpanel" aria-labelledby={`alert-tab-${sheet}`} className="rounded-lg border border-[#D5CDE3] bg-[#F1EEF7] px-5 py-6 text-[#231F33] sm:px-7">
      {sheet === "companies" ? (
        <div className="space-y-6">
          <p className="rounded-xl border border-[#0F766E] bg-[#E7F6F2] px-4 py-3 text-sm font-semibold leading-6 text-[#231F33]">
            {companyFollowPitch(formatPremiumUsd(BOARD_PREMIUM_PRICE), formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE))}
          </p>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5F5A6B]">Email address</span>
            {hasSession ? (
              <p className="mt-2 text-sm text-[#231F33]">{profile?.email}</p>
            ) : (
              <p className="mt-2 text-sm text-[#231F33]">Create an account to get this email.</p>
            )}
          </label>
          <Section title="Saved companies">
            <p className="mb-2 text-xs leading-5 text-[#5F5A6B]">The heart on a company card saves it. New roles from these companies use this alert.</p>
            {!hasSession ? (
              <p className="text-sm text-[#231F33]">Sign in to see the companies you saved.</p>
            ) : !companiesLoaded ? (
              <p className="text-sm text-[#5F5A6B]">Loading…</p>
            ) : companiesError ? (
              <p className="text-sm text-[#5F5A6B]">Could not load followed companies.</p>
            ) : savedCompanies.length === 0 ? (
              <p className="text-sm text-[#231F33]">None saved yet.</p>
            ) : (
              <div className="grid grid-cols-1">
                {savedCompanies.map((company) => (
                  <Check
                    key={company.slug}
                    checked
                    onChange={() => void unsaveCompany(company.slug)}
                    label={company.name || company.slug}
                  />
                ))}
              </div>
            )}
          </Section>
          <div>
            {hasSession ? (
              <Link
                href={
                  companyPlan === "free" && savedCompanies.length >= FREE_COMPANY_SAVE_LIMIT ? "/upgrade" : "/companies"
                }
                className="inline-flex h-11 w-full items-center justify-center rounded-md bg-[#0D9488] text-sm font-semibold text-white hover:bg-[#0F766E]"
              >
                Save a company
              </Link>
            ) : (
              <Link
                href="/auth?from=%2Falerts%3Fsheet%3Dcompanies"
                className="inline-flex h-11 w-full items-center justify-center rounded-md bg-[#0D9488] text-sm font-semibold text-white hover:bg-[#0F766E]"
              >
                Create an account
              </Link>
            )}
            <PremiumPlanChoices from="alerts" layout="priced" className="mx-auto mt-3 max-w-md" />
            <PublicSubscriberNoteClient className="mt-2 text-center text-xs text-[#5F5A6B]" />
            <p className="mt-3 text-center text-xs text-[#5F5A6B]">Unsubscribe anytime from the email.</p>
          </div>
        </div>
      ) : (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubscribe();
        }}
        className="space-y-6"
      >
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5F5A6B]">Email address</span>
          {hasSession ? (
            <p className="mt-2 text-sm text-[#231F33]">{profile?.email}</p>
          ) : (
            <p className="mt-2 text-sm text-[#231F33]">Create an account to get this email.</p>
          )}
        </label>

        <Section title="Locations">
          <p className="mb-2 text-xs leading-5 text-[#5F5A6B]">Anywhere, Europe / EMEA, the United States, or Asia. One region per alert.</p>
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
          <p className="mt-1 text-xs text-[#5F5A6B]">Leave both clear to include remote and hybrid.</p>
        </Section>

        <Section title="Salary">
          <p className="text-sm font-medium text-[#231F33]">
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
            className="mt-2 w-full accent-[#0D9488]"
          />
          <p className="mt-1 text-xs leading-5 text-[#5F5A6B]">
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
          <p className="mb-1 text-xs text-[#5F5A6B]">Optional. The role must already list every tool you check.</p>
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
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-[#0D9488] text-sm font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save alert"}
            </button>
          ) : (
            <Link
              href="/auth?from=%2Falerts"
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-[#0D9488] text-sm font-semibold text-white hover:bg-[#0F766E]"
            >
              Create an account
            </Link>
          )}
          <p className="mt-3 text-center text-xs leading-5 text-[#5F5A6B]">
            A free account gets one email a week, on Tuesday. Premium is {formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month or {formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year and sends instant matches from these saved filters. Those emails stop when the membership ends.
          </p>
          <PremiumPlanChoices from="alerts" layout="priced" className="mx-auto mt-3 max-w-md" />
          <PublicSubscriberNoteClient className="mt-2 text-center text-xs text-[#5F5A6B]" />
          {hasSession ? (
            <Link href="/account?tab=alerts" className="mt-2 block text-center text-sm font-medium text-[#0F766E] hover:underline">
              Manage in account
            </Link>
          ) : null}
          {saveMsg ? (
            <p className={`mt-3 text-center text-sm ${status === "error" ? "text-rose-700" : "text-emerald-800"}`}>{saveMsg}</p>
          ) : null}
          <p className="mt-3 text-center text-xs text-[#5F5A6B]">Unsubscribe anytime from the email.</p>
        </div>
      </form>
      )}
    </div>
    </div>
  );
}
