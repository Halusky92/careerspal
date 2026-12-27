"use client";

import React, { useLayoutEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSupabaseAuth } from "../../components/Providers";
import { useSavedCompanies } from "../../components/SaveCompanyButton";
import { authFetch } from "../../lib/authFetch";
import { CATEGORY_HUBS, parseAlertQuery, serializeAlertQuery } from "../../lib/categories";
import { ALERT_MIN_SALARIES, normalizeAlertLocations, normalizeAlertTools, type AlertToolMatch, type AlertWorkMode } from "../../lib/alertPrefs";
import { POSTING_TOOLS, toggleTool } from "../../lib/postingTools";
import AlertPlaceSearch from "../../components/AlertPlaceSearch";
import AlertCompanySearch, { type AlertCompanyChoice } from "../../components/AlertCompanySearch";
import { useAlertsSheet } from "../../components/AlertsSheet";
import { tierForPublicList } from "../../lib/boardAccess";
import {
  companiesFromAlertPicks,
  FREE_SAVED_COMPANIES,
  parseAlertCompanySlugs,
  readLocalSavedCompanies,
  writeLocalSavedCompanies,
} from "../../lib/savedCompanies";
import { alertsAuthHref, seoAlertsHref } from "../../lib/seoAlertsHref";

type AlertsClientProps = {
  initialCategory?: string | null;
  initialSheet?: "jobs" | "companies";
  companies?: AlertCompanyChoice[];
};

const HEADLINES = {
  jobs: "Your next job. Straight to your inbox.",
  companies: "Your favorite companies. Their next opportunity.",
} as const;

const SUBHEADS = {
  jobs: "Get new roles that match your preferences. No daily searching.",
  companies: "CareersPal watches the companies you save, so you don't check career pages every day.",
} as const;

function authGrantInUrl(): boolean {
  if (typeof window === "undefined") return false;
  return /access_token=|refresh_token=|code=|token_hash=/.test(`${window.location.search}${window.location.hash}`);
}

function Section({
  title,
  children,
  className,
  bodyClassName = "mt-2",
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={className}>
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5F5A6B]">{title}</h2>
      <div className={bodyClassName}>{children}</div>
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

function Choice({
  pressed,
  onClick,
  label,
  category = false,
}: {
  pressed: boolean;
  onClick: () => void;
  label: string;
  category?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={[
        "inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium",
        pressed
          ? "border-[#0F766E] bg-[#0F766E] text-white"
          : category
            ? "border-[#C4BDD2] bg-transparent text-[#5F5A6B] hover:border-[#0F766E] hover:text-[#231F33]"
            : "border-[#D5CDE3] bg-white text-[#231F33] hover:border-[#0F766E]",
      ].join(" ")}
    >
      {category && pressed ? <span aria-hidden="true">✓</span> : null}
      {label}
    </button>
  );
}

function PlanSplit({ premium }: { premium: boolean }) {
  if (premium) {
    return (
      <p className="text-xs leading-5 text-[#5F5A6B]">
        Premium is on. Instant alerts for new matches. They stop when the membership ends.
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <div className="space-y-1 text-center text-xs leading-5 text-[#5F5A6B]">
        <p>Free: Weekly alerts every Tuesday.</p>
        <p>Premium: Instant alerts for new matches.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-md border border-[#D5CDE3] bg-white px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5F5A6B]">Free</p>
          <p className="mt-1 text-xs leading-5 text-[#231F33]">One email a week, on Tuesday.</p>
        </div>
        <div className="rounded-md border border-[#99f6e4] bg-[#f0fdfa] px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0F766E]">Premium</p>
          <p className="mt-1 text-xs leading-5 text-[#231F33]">Instant matches from these filters. They stop when the membership ends.</p>
          <Link href="/upgrade?feature=alerts" className="mt-1 inline-flex text-sm font-semibold text-[#0F766E] hover:underline">
            Premium
          </Link>
        </div>
      </div>
    </div>
  );
}

const actionClass = "inline-flex h-11 w-full items-center justify-center rounded-md bg-[#0D9488] text-sm font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60";

export default function AlertsClient({
  initialCategory = null,
  initialSheet = "jobs",
  companies: companyCatalog = [],
}: AlertsClientProps) {
  const { profile, accessToken, loading } = useSupabaseAuth();
  const saved = useSavedCompanies();
  const [selected, setSelected] = useState<string[]>(() => parseAlertQuery(initialCategory));
  const [minSalary, setMinSalary] = useState(0);
  const [locations, setLocations] = useState<string[]>([]);
  const [remoteOn, setRemoteOn] = useState(false);
  const [hybridOn, setHybridOn] = useState(false);
  const [tools, setTools] = useState<string[]>([]);
  const [toolsMatch, setToolsMatch] = useState<AlertToolMatch>("any");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [status, setStatus] = useState<"idle" | "ok" | "error">("idle");
  const [sheet, setSheet] = useState<"jobs" | "companies">(initialSheet);
  const [guestCompanies, setGuestCompanies] = useState<AlertCompanyChoice[]>([]);
  const [authReturn, setAuthReturn] = useState(false);
  const alertsSheet = useAlertsSheet();

  useLayoutEffect(() => {
    alertsSheet?.setSheet(sheet);
  }, [sheet, alertsSheet]);

  useLayoutEffect(() => {
    if (authGrantInUrl()) setAuthReturn(true);
    const params = new URLSearchParams(window.location.search);
    if (params.get("sheet") === "companies") setSheet("companies");
    const location = params.get("location");
    if (location) setLocations(normalizeAlertLocations(location));
    const toolParam = params.get("tools");
    if (toolParam) setTools(normalizeAlertTools(toolParam));
    if (params.get("toolsMatch") === "all") setToolsMatch("all");
    if (toolParam || params.get("toolsMatch") === "all") setAdvancedOpen(true);
    const work = (params.get("workMode") || "").toLowerCase();
    if (work === "remote") {
      setRemoteOn(true);
      setHybridOn(false);
    } else if (work === "hybrid") {
      setRemoteOn(false);
      setHybridOn(true);
    }
    const salary = Number(params.get("salaryMin") || params.get("minSalary"));
    if (Number.isFinite(salary) && salary > 0) setMinSalary(salary);
    const fromUrl = parseAlertCompanySlugs(params.get("companies"));
    const stored = readLocalSavedCompanies();
    const picks = companiesFromAlertPicks(fromUrl.length ? fromUrl : stored.map((row) => row.slug), companyCatalog, stored);
    if (picks.length) {
      setGuestCompanies(picks);
      writeLocalSavedCompanies(picks);
    }
    if (initialCategory) return;
    const raw = params.get("category") || params.get("query");
    if (raw) setSelected(parseAlertQuery(raw));
  }, [initialCategory, companyCatalog]);

  const workMode: AlertWorkMode = remoteOn === hybridOn ? "any" : remoteOn ? "remote" : "hybrid";
  const query = useMemo(() => serializeAlertQuery(selected), [selected]);
  const alertsReturnPath = seoAlertsHref({
    category: query,
    locations,
    workMode,
    salaryMin: minSalary,
    tools,
    toolsMatch,
    sheet,
    companies: guestCompanies.map((row) => row.slug),
  });
  const signupHref = alertsAuthHref(alertsReturnPath);
  const companiesSignupHref = alertsAuthHref(
    seoAlertsHref({
      category: query,
      locations,
      workMode,
      salaryMin: minSalary,
      tools,
      toolsMatch,
      sheet: "companies",
      companies: guestCompanies.map((row) => row.slug),
    }),
  );
  const setGuestCompanyPicks = (next: AlertCompanyChoice[]) => {
    const picks = companiesFromAlertPicks(
      next.map((row) => row.slug),
      companyCatalog,
      next,
    );
    setGuestCompanies(picks);
    writeLocalSavedCompanies(picks);
  };
  const hasSession = Boolean(profile?.email);
  const premium =
    tierForPublicList({
      signedIn: Boolean(accessToken),
      role: profile?.role,
      premiumUntil: profile?.premiumUntil,
      subscriptionStatus: profile?.subscriptionStatus,
    }) === "paid";
  const savedCompanies = saved.companies;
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
        setSaveMsg("Sign in to save this alert.");
        return;
      }
      const targetEmail = profile?.email || "";
      if (!targetEmail) {
        setStatus("error");
        setSaveMsg("Sign in to save this alert.");
        return;
      }

      await authFetch(
        "/api/alerts",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, minSalary, locations, workMode, tools, toolsMatch }),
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
            locations,
            workMode,
            tools,
            toolsMatch,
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

  const showSave = hasSession || authReturn;

  return (
    <div className="lg:flex lg:flex-col">
      <header className="shrink-0 pb-5 pt-6 text-center text-white sm:pt-8">
        <h1 className="min-h-[3.5rem] text-xl font-semibold tracking-tight sm:min-h-[4rem] sm:text-2xl">{HEADLINES[sheet]}</h1>
        <p className="mx-auto mt-2 min-h-[4.5rem] max-w-md text-sm leading-6 text-indigo-100/85">{SUBHEADS[sheet]}</p>
      </header>
      <div className="flex shrink-0 items-end gap-1 pl-3" role="tablist" aria-label="Alert sheets">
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
      <div className="grid">
      {sheet === "jobs" ? (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubscribe();
        }}
        className="col-start-1 row-start-1 space-y-5"
      >
        {hasSession ? <p className="text-sm text-[#231F33]">{profile?.email}</p> : null}

        <Section title="Location">
          <AlertPlaceSearch selected={locations} onChange={setLocations} />
        </Section>

        <Section title="Work mode">
          <div className="flex flex-wrap gap-2">
            <Choice pressed={remoteOn} onClick={() => setRemoteOn((on) => !on)} label="Remote" />
            <Choice pressed={hybridOn} onClick={() => setHybridOn((on) => !on)} label="Hybrid" />
          </div>
          <p className="mt-2 text-xs text-[#5F5A6B]">Leave both clear to include remote and hybrid.</p>
        </Section>

        <Section title="Job categories">
          <div className="flex flex-wrap gap-2">
            {CATEGORY_HUBS.map((hub) => (
              <Choice
                key={hub.slug}
                category
                pressed={allOn || selected.includes(hub.slug)}
                onClick={() => toggleCategory(hub.slug)}
                label={hub.label}
              />
            ))}
          </div>
        </Section>

        <Section title="Minimum salary">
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

        <div>
          <button
            type="button"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen((open) => !open)}
            className="text-sm font-medium text-[#0F766E] hover:underline"
          >
            Advanced filters & tools
          </button>
          {advancedOpen ? (
            <div className="mt-3 space-y-3">
              <p className="text-xs text-[#5F5A6B]">
                {toolsMatch === "all" ? "Optional. A role must list every tool you check." : "Optional. A role matches when it lists any tool you check."}
              </p>
              <div className="flex flex-wrap gap-2">
                {POSTING_TOOLS.map((tool) => (
                  <Choice
                    key={tool}
                    pressed={tools.some((item) => item.toLowerCase() === tool.toLowerCase())}
                    onClick={() => setTools(toggleTool(tools, tool))}
                    label={tool}
                  />
                ))}
              </div>
              <Check
                checked={toolsMatch === "all"}
                onChange={() => setToolsMatch((mode) => (mode === "all" ? "any" : "all"))}
                label="Match all selected tools"
              />
            </div>
          ) : null}
        </div>

        <div>
          {showSave ? (
            <button type="submit" disabled={saving || !hasSession} className={actionClass}>
              {saving ? "Saving…" : "Save alert"}
            </button>
          ) : (
            <Link href={signupHref} className={actionClass}>
              Create my free job alert
            </Link>
          )}
          <div className="mt-3">
            <PlanSplit premium={premium} />
          </div>
          {hasSession ? (
            <Link href="/account?tab=alerts" className="mt-2 block text-center text-sm font-medium text-[#0F766E] hover:underline">
              Manage in account
            </Link>
          ) : null}
          {saveMsg ? (
            <p className={`mt-3 text-center text-sm ${status === "error" ? "text-rose-700" : "text-emerald-800"}`}>{saveMsg}</p>
          ) : null}
          <p className="mt-3 text-center text-xs text-[#5F5A6B]">Unsubscribe anytime.</p>
        </div>
      </form>
      ) : (
        <div className="col-start-1 row-start-1 space-y-5">
          {hasSession ? <p className="text-sm text-[#231F33]">{profile?.email}</p> : null}
          <Section title="Saved companies">
            {!hasSession ? (
              <AlertCompanySearch catalog={companyCatalog} selected={guestCompanies} onChange={setGuestCompanyPicks} />
            ) : !saved.ready ? (
              <p className="text-sm text-[#5F5A6B]">Loading…</p>
            ) : savedCompanies.length === 0 ? (
              <p className="text-sm text-[#231F33]">None saved yet.</p>
            ) : (
              <div className="divide-y divide-[#D5CDE3]">
                {savedCompanies.map((company) => (
                  <div key={company.slug} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-[#231F33]">{company.name || company.slug}</p>
                      <p className="text-xs text-[#5F5A6B]">Following</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => saved.remove(company.slug, company.name)}
                      aria-label={`Remove ${company.name || company.slug}. This stops its alerts.`}
                      className="shrink-0 text-xs text-[#5F5A6B] hover:text-rose-600"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Section>
          <div>
            {hasSession ? (
              <Link
                href={!premium && savedCompanies.length >= FREE_SAVED_COMPANIES ? "/upgrade?feature=alerts" : "/companies"}
                className={actionClass}
              >
                Save a company
              </Link>
            ) : showSave ? (
              <button type="button" disabled className={actionClass}>
                Start following companies
              </button>
            ) : (
              <Link href={companiesSignupHref} className={actionClass}>
                Start following companies
              </Link>
            )}
            <div className="mt-3 space-y-1 text-center text-xs leading-5 text-[#5F5A6B]">
              <p>Free: follow up to 3 companies, weekly alerts.</p>
              <p>Premium: unlimited companies, instant alerts.</p>
            </div>
            <p className="mt-3 text-center text-xs text-[#5F5A6B]">Unsubscribe anytime.</p>
          </div>
        </div>
      )}
      </div>
    </div>
    </div>
  );
}
