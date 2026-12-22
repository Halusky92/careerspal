"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import HoverLink from "../../components/HoverLink";
import CompanyLogo from "../../components/CompanyLogo";
import SaveCompanyButton, { useSavedCompanies } from "../../components/SaveCompanyButton";
import WorkModeMark from "../../components/WorkModeMark";
import { CATEGORY_HUBS, getCategoryHub, type CategorySlug } from "../../lib/categories";
import {
  type BoardCompany,
  companyMatchesLocation,
  publicCompanyHost,
} from "../../lib/companyBoard";
import { locationFilterOptions } from "../../lib/locationFilter";
import AlertNewRoles from "../../components/AlertNewRoles";
import ChoiceMenu from "../../components/ChoiceMenu";

type Props = { companies: BoardCompany[] };

const CompaniesClient = ({ companies }: Props) => {
  const [query, setQuery] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [hub, setHub] = useState<"all" | CategorySlug>("all");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"roles" | "favorites" | "name" | "high" | "low">("roles");
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const savedCompanies = useSavedCompanies();
  const [open, setOpen] = useState<null | "location" | "category">(null);
  const [locationPick, setLocationPick] = useState("");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const categoryAnchor = useRef<HTMLDivElement>(null);
  const locationAnchor = useRef<HTMLDivElement>(null);
  const sheetCategoryAnchor = useRef<HTMLDivElement>(null);
  const sheetLocationAnchor = useRef<HTMLDivElement>(null);

  const locationOptions = useMemo(
    () =>
      locationFilterOptions(
        companies.map((c) => ({
          location: `${c.location} ${c.locationsBlob}`,
          remotePolicy: c.remotePolicyBlob,
        })),
      ),
    [companies],
  );

  const hubOptions = useMemo(() => {
    const present = new Set(companies.flatMap((c) => c.hubs));
    return CATEGORY_HUBS.filter((item) => present.has(item.slug));
  }, [companies]);

  const hasVerified = companies.some((c) => c.verified);
  const hasRemote = companies.some((c) => c.remote);

  const savedKey = companies
    .filter((company) => savedCompanies.isSaved(company.slug))
    .map((company) => company.slug)
    .join("\n");
  const savedCount = savedKey ? savedKey.split("\n").length : 0;

  const filtered = useMemo(() => {
    const saved = new Set(savedKey ? savedKey.split("\n") : []);
    const q = query.trim().toLowerCase();
    const next = companies.filter((c) => {
      if (showSavedOnly && !saved.has(c.slug)) return false;
      if (q && !c.name.toLowerCase().includes(q) && !publicCompanyHost(c.website).includes(q)) return false;
      if (locationQuery.trim() && !companyMatchesLocation(c, locationQuery)) return false;
      if (hub !== "all" && !c.hubs.includes(hub)) return false;
      if (remoteOnly && !c.remote) return false;
      if (verifiedOnly && !c.verified) return false;
      return true;
    });
    next.sort((a, b) => {
      if (sortBy === "favorites") {
        const as = saved.has(a.slug) ? 0 : 1;
        const bs = saved.has(b.slug) ? 0 : 1;
        return as - bs || b.liveRoles - a.liveRoles || a.name.localeCompare(b.name);
      }
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "high" || sortBy === "low") {
        const av = sortBy === "high" ? a.salaryHigh : a.salaryLow;
        const bv = sortBy === "high" ? b.salaryHigh : b.salaryLow;
        if (av == null && bv == null) return a.name.localeCompare(b.name);
        if (av == null) return 1;
        if (bv == null) return -1;
        return (sortBy === "high" ? bv - av : av - bv) || a.name.localeCompare(b.name);
      }
      return b.liveRoles - a.liveRoles || a.name.localeCompare(b.name);
    });
    return next;
  }, [companies, query, locationQuery, hub, remoteOnly, verifiedOnly, sortBy, showSavedOnly, savedKey]);

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (target instanceof Element && target.closest("[data-cp-choice-menu]")) return;
      const el = target instanceof Element ? target.closest("[data-co-filter]") : null;
      if (!el) setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const clear = () => {
    setQuery("");
    setLocationQuery("");
    setHub("all");
    setRemoteOnly(false);
    setVerifiedOnly(false);
    setOpen(null);
  };

  const fieldClass =
    "h-10 w-full rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] px-3 text-left text-base text-[#231F33] outline-none placeholder:text-[#5F5A6B] focus:border-[#0D9488] focus:ring-1 focus:ring-[#0D9488] lg:text-sm";

  const Filters = ({ sheet = false }: { sheet?: boolean }) => (
    <div className="rounded-xl border border-[#D5CDE3] bg-[#F1EEF7] p-4 text-[#231F33]">
      <div className="flex items-start justify-between gap-3">
        <div className="text-sm font-semibold text-[#231F33]">Filter companies</div>
        <button type="button" onClick={clear} className="text-xs font-medium text-[#5F5A6B] hover:text-[#0F766E]">
          Clear
        </button>
      </div>

      <div className="mt-4 space-y-3">
        <div className="relative" data-co-filter ref={sheet ? sheetCategoryAnchor : categoryAnchor}>
          <div className="text-[11px] font-medium text-[#5F5A6B]">Hiring for</div>
          <button
            type="button"
            aria-expanded={open === "category"}
            onClick={() => setOpen((prev) => (prev === "category" ? null : "category"))}
            className={`mt-2 font-medium ${fieldClass} ${hub !== "all" ? "cp-filter-set border-[#0D9488]" : ""}`}
          >
            <span className={hub === "all" ? "text-[#5F5A6B]" : ""}>
              {hub === "all" ? "Any category" : getCategoryHub(hub)?.label || hub}
            </span>
          </button>
          <ChoiceMenu
            open={open === "category" && (sheet ? isFilterOpen : !isFilterOpen)}
            anchorRef={sheet ? sheetCategoryAnchor : categoryAnchor}
            onClose={() => setOpen(null)}
            maxHeight={280}
            className="overflow-hidden rounded-xl border border-[#514A68] bg-[#302B46] shadow-lg"
          >
              <button
                type="button"
                onClick={() => {
                  setHub("all");
                  setOpen(null);
                }}
                className={`w-full px-3 py-2 text-left text-sm font-medium hover:bg-[#3D3755] ${hub === "all" ? "cp-choice-on bg-[#3D3755] text-[#E2DFEB]" : "text-[#E2DFEB]"}`}
              >
                Any category
              </button>
              {hubOptions.map((item) => (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => {
                    setHub(item.slug);
                    setOpen(null);
                    setIsFilterOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-left text-sm font-medium hover:bg-[#3D3755] ${hub === item.slug ? "cp-choice-on bg-[#3D3755] text-[#E2DFEB]" : "text-[#E2DFEB]"}`}
                >
                  {item.label}
                </button>
              ))}
          </ChoiceMenu>
        </div>

        <div className="relative" data-co-filter ref={sheet ? sheetLocationAnchor : locationAnchor}>
          <div className="text-[11px] font-medium text-[#5F5A6B]">Location</div>
          <div className="relative mt-2">
            <button
              type="button"
              aria-expanded={open === "location"}
              onClick={() => {
                setOpen((prev) => (prev === "location" ? null : "location"));
                setLocationPick("");
              }}
              className={`pr-9 font-medium ${fieldClass} ${locationQuery.trim() ? "cp-filter-set border-[#0D9488]" : ""}`}
            >
              <span className={locationQuery.trim() ? "" : "text-[#5F5A6B]"}>{locationQuery.trim() || "Any location"}</span>
            </button>
            {locationQuery.trim() ? (
              <button
                type="button"
                aria-label="Clear location"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  setLocationQuery("");
                  setOpen(null);
                }}
                className="absolute right-1.5 top-1/2 z-10 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#5F5A6B] hover:bg-[#F1EEF7] hover:text-[#231F33]"
              >
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
                  <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            ) : null}
          </div>
          <ChoiceMenu
            open={open === "location" && (sheet ? isFilterOpen : !isFilterOpen)}
            anchorRef={sheet ? sheetLocationAnchor : locationAnchor}
            onClose={() => setOpen(null)}
            maxHeight={280}
            className="overflow-hidden rounded-xl border border-[#514A68] bg-[#302B46] shadow-lg"
          >
              <div className="border-b border-[#514A68] p-2">
                <input
                  value={locationPick}
                  onChange={(e) => setLocationPick(e.target.value)}
                  placeholder="City or country"
                  className="h-9 w-full rounded-lg border border-[#514A68] bg-[#302B46] px-3 text-base text-[#E2DFEB] outline-none placeholder:text-[#BDB7CD] focus:border-[#0D9488]"
                />
              </div>
              <div className="max-h-56 overflow-y-auto py-1">
                <button
                  type="button"
                  onClick={() => {
                    setLocationQuery("");
                    setOpen(null);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-[#BDB7CD] hover:bg-[#3D3755]"
                >
                  Any location
                </button>
                {locationOptions
                  .filter((item) => item.label.toLowerCase().includes(locationPick.trim().toLowerCase()))
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setLocationQuery(item.label);
                        setOpen(null);
                        setIsFilterOpen(false);
                      }}
                      className={`w-full py-2 text-left text-sm font-medium hover:bg-[#3D3755] ${item.depth === 2 ? "pl-9 pr-3" : item.depth === 1 ? "pl-6 pr-3" : "px-3"} ${locationQuery === item.label ? "cp-choice-on bg-[#3D3755] text-[#E2DFEB]" : "text-[#E2DFEB]"}`}
                    >
                      {item.label}
                    </button>
                  ))}
              </div>
          </ChoiceMenu>
        </div>

        {hasRemote && (
          <label className="flex items-center gap-2 text-sm text-[#231F33]">
            <input type="checkbox" checked={remoteOnly} onChange={(e) => setRemoteOnly(e.target.checked)} className="rounded border-[#D5CDE3] accent-[#0D9488]" />
            Hiring remote
          </label>
        )}
        {hasVerified && (
          <label className="flex items-center gap-2 text-sm text-[#231F33]">
            <input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} className="rounded border-[#D5CDE3] accent-[#0D9488]" />
            Verified only
          </label>
        )}
      </div>
    </div>
  );

  return (
    <>
        <div className="mt-2 grid grid-cols-1 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start lg:gap-4">
          <aside className="hidden lg:block">
            {Filters({})}
          </aside>

          <div className="min-w-0 max-w-xl">
            <Suspense fallback={null}>
              <AlertNewRoles kind="companies" />
            </Suspense>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-white">Companies</h2>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search companies…"
                className="h-9 w-full rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] px-3 text-base text-[#231F33] outline-none placeholder:text-[#5F5A6B] focus:border-[#0D9488] focus:ring-1 focus:ring-[#0D9488] sm:w-52 lg:text-sm"
              />
              <button
                type="button"
                onClick={() => setIsFilterOpen(true)}
                className="h-9 rounded-xl bg-[#191629] px-3 text-sm font-medium text-white lg:hidden"
              >
                Filters
              </button>
              <div className="ml-auto flex items-center gap-2">
                <label className="sr-only" htmlFor="company-sort">Sort</label>
                <select
                  id="company-sort"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as typeof sortBy)}
                  className="h-9 rounded-md border border-white/20 bg-[#191629] px-2 text-base text-white lg:text-sm"
                >
                  <option value="roles">Most roles</option>
                  <option value="favorites">Favorites</option>
                  <option value="high">Highest salary</option>
                  <option value="low">Lowest salary</option>
                  <option value="name">A–Z</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowSavedOnly((prev) => !prev)}
                  disabled={savedCount === 0}
                  aria-pressed={showSavedOnly}
                  className={`inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium ${showSavedOnly ? "border-teal-700 bg-teal-600 text-white" : "border-white/20 bg-[#191629] text-white hover:border-teal-300"} ${savedCount === 0 ? "cursor-not-allowed opacity-50" : ""}`}
                >
                  {showSavedOnly ? "Saved" : `Saved (${savedCount})`}
                </button>
              </div>
            </div>
            <p className="mt-1 text-xs text-white/70">
              {filtered.length} shown
              {hub !== "all" ? ` · ${getCategoryHub(hub)?.label}` : ""}
              {locationQuery.trim() ? ` · ${locationQuery}` : ""}
            </p>
            {filtered.length === 0 ? (
              <div className="mt-1.5 rounded-xl border border-dashed border-[#D5CDE3] bg-[#E9E5F0] p-8 text-center">
                <p className="font-semibold text-[#231F33]">No companies match</p>
                <p className="mt-1 text-sm text-[#5F5A6B]">Clear filters to see everyone currently hiring.</p>
                <button type="button" onClick={clear} className="mt-4 h-9 rounded-lg bg-[#0D9488] px-4 text-sm font-medium text-white hover:bg-[#0F766E]">
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="cp-dark-board cp-job-stack mt-1.5 max-w-xl">
                {filtered.map((c) => {
                  const roleLine = `${c.liveRoles} open ${c.liveRoles === 1 ? "role" : "roles"}`;
                  return (
                    <div key={c.id} className="cp-job-slot">
                      <div className="cp-job-card group relative rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] px-3 py-3 text-[#231F33] sm:px-4 sm:py-4">
                        <HoverLink href={`/companies/${c.slug}`} className="absolute inset-0 z-0 rounded-xl" aria-label={c.name} />
                        <SaveCompanyButton slug={c.slug} name={c.name} className="absolute right-3 top-3 z-20" />
                        <div className="pointer-events-none relative z-10 flex items-start gap-2.5">
                          <div className="relative h-9 w-9 shrink-0">
                            <div className="h-9 w-9 overflow-hidden rounded-xl border border-slate-200 bg-white">
                              <CompanyLogo
                                name={c.name}
                                logoUrl={c.logoUrl}
                                website={c.website}
                                className="h-full w-full"
                                imageClassName="h-full w-full object-contain bg-white"
                                fallbackClassName="text-[10px]"
                              />
                            </div>
                          </div>
                          <div className="min-w-0 flex-1 pr-8 text-left">
                            <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm font-medium text-[#5F5A6B]">
                              <span>{roleLine}</span>
                              {c.verified ? (
                                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold leading-4 text-emerald-800">
                                  Verified
                                </span>
                              ) : null}
                            </p>
                            <h3 className="mt-0.5 text-sm font-semibold leading-5 text-[#231F33]">{c.name}</h3>
                            {c.remote || c.hybrid || c.location ? (
                              <div className="mt-2 min-w-0 text-xs leading-4">
                                <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                                  {c.remote ? <WorkModeMark mode="Remote" className="px-2 py-0.5 text-[11px]" /> : null}
                                  {c.hybrid ? <WorkModeMark mode="Hybrid" className="px-2 py-0.5 text-[11px]" /> : null}
                                  {c.location ? <span className="text-[#5F5A6B]">{c.location}</span> : null}
                                </p>
                              </div>
                            ) : null}
                            <div className="pointer-events-none relative z-10 mt-2 flex items-end justify-between gap-2">
                              {c.salaryLabel ? (
                                <span className="min-w-0 text-base font-semibold leading-5 text-[#0F766E]">{c.salaryLabel}</span>
                              ) : (
                                <span />
                              )}
                              <HoverLink
                                href={`/companies/${c.slug}`}
                                className="pointer-events-auto inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 text-sm font-semibold text-white hover:brightness-95"
                              >
                                View
                                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                                  <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              </HoverLink>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

      {isFilterOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/30" onClick={() => setIsFilterOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-xl border border-[#D5CDE3] bg-[#F1EEF7] p-4 text-[#231F33]" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <div className="text-sm font-semibold text-[#231F33]">Filters</div>
              <button type="button" onClick={() => setIsFilterOpen(false)} className="text-sm text-[#5F5A6B]">
                Done
              </button>
            </div>
            {Filters({ sheet: true })}
          </div>
        </div>
      )}
    </>
  );
};

export default CompaniesClient;
