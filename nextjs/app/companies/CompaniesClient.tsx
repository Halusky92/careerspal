"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import CompanyLogo from "../../components/CompanyLogo";
import EmailAlertBar from "../../components/EmailAlertBar";
import WorkModeMark from "../../components/WorkModeMark";
import { CATEGORY_HUBS, getCategoryHub, type CategorySlug } from "../../lib/categories";
import {
  type BoardCompany,
  companyMatchesLocation,
  publicCompanyHost,
} from "../../lib/companyBoard";
import { locationFilterOptions } from "../../lib/locationFilter";

type Props = { companies: BoardCompany[]; audience: "guest" | "account" | "premium" };

const CompaniesClient = ({ companies, audience }: Props) => {
  const [query, setQuery] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [hub, setHub] = useState<"all" | CategorySlug>("all");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"roles" | "name" | "high" | "low">("roles");
  const [open, setOpen] = useState<null | "location" | "category">(null);
  const [locationPick, setLocationPick] = useState("");
  const [isFilterOpen, setIsFilterOpen] = useState(false);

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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const next = companies.filter((c) => {
      if (q && !c.name.toLowerCase().includes(q) && !publicCompanyHost(c.website).includes(q)) return false;
      if (locationQuery.trim() && !companyMatchesLocation(c, locationQuery)) return false;
      if (hub !== "all" && !c.hubs.includes(hub)) return false;
      if (remoteOnly && !c.remote) return false;
      if (verifiedOnly && !c.verified) return false;
      return true;
    });
    next.sort((a, b) => {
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
  }, [companies, query, locationQuery, hub, remoteOnly, verifiedOnly, sortBy]);

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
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

  const Filters = () => (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="text-sm font-semibold text-slate-900">Filter companies</div>
        <button type="button" onClick={clear} className="text-xs font-medium text-slate-500 hover:text-slate-900">
          Clear
        </button>
      </div>

      <div className="mt-4 space-y-3">
        <div className="relative" data-co-filter>
          <div className="text-[11px] font-medium text-slate-700">Hiring for</div>
          <button
            type="button"
            onClick={() => setOpen((prev) => (prev === "category" ? null : "category"))}
            className="cp-field mt-2 w-full h-10 rounded-xl bg-white px-3 text-left text-sm font-medium text-slate-900"
          >
            <span className={hub === "all" ? "text-slate-400" : ""}>
              {hub === "all" ? "Any category" : getCategoryHub(hub)?.label || hub}
            </span>
          </button>
          {open === "category" && (
            <div className="mt-2 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setHub("all");
                  setOpen(null);
                }}
                className={`w-full text-left px-3 py-2 text-sm font-medium hover:bg-slate-50 ${hub === "all" ? "bg-indigo-50 text-indigo-700" : "text-slate-900"}`}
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
                  className={`w-full text-left px-3 py-2 text-sm font-medium hover:bg-slate-50 ${hub === item.slug ? "bg-indigo-50 text-indigo-700" : "text-slate-900"}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative" data-co-filter>
          <div className="text-[11px] font-medium text-slate-700">Location</div>
          <div className="relative mt-2">
            <button
              type="button"
              onClick={() => {
                setOpen((prev) => (prev === "location" ? null : "location"));
                setLocationPick("");
              }}
              className="cp-field w-full h-10 rounded-xl bg-white pl-3 pr-9 text-left text-sm font-medium text-slate-900"
            >
              <span className={locationQuery.trim() ? "" : "text-slate-400"}>{locationQuery.trim() || "Any location"}</span>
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
                className="absolute right-1.5 top-1/2 z-10 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
                  <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            ) : null}
          </div>
          {open === "location" && (
            <div className="absolute z-30 mt-2 w-full rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
              <div className="p-2 border-b border-slate-100">
                <input
                  value={locationPick}
                  onChange={(e) => setLocationPick(e.target.value)}
                  placeholder="City or country"
                  className="w-full h-9 rounded-lg border border-slate-200 px-3 text-sm outline-none"
                  autoFocus
                />
              </div>
              <div className="max-h-56 overflow-y-auto py-1">
                <button
                  type="button"
                  onClick={() => {
                    setLocationQuery("");
                    setOpen(null);
                  }}
                  className="w-full text-left px-3 py-2 text-sm text-slate-500 hover:bg-slate-50"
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
                      className={`w-full text-left py-2 text-sm font-medium hover:bg-slate-50 ${item.depth === 2 ? "pl-9 pr-3" : item.depth === 1 ? "pl-6 pr-3" : "px-3"} ${locationQuery === item.label ? "bg-indigo-50 text-indigo-700" : "text-slate-900"}`}
                    >
                      {item.label}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>

        {hasRemote && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={remoteOnly} onChange={(e) => setRemoteOnly(e.target.checked)} className="rounded border-slate-300" />
            Hiring remote
          </label>
        )}
        {hasVerified && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} className="rounded border-slate-300" />
            Verified only
          </label>
        )}
      </div>
    </div>
  );

  return (
    <div className="bg-[#F8F9FD] pb-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Companies</p>
            <h1 className="mt-1 text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">Companies with live roles</h1>
            <p className="mt-1 text-sm text-slate-600">
              {companies.length} compan{companies.length === 1 ? "y" : "ies"} with a live role.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link href="/post-a-job" className="inline-flex h-8 items-center rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700">
              Post a job
            </Link>
            <Link href="/jobs" className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700">
              Browse jobs
            </Link>
          </div>
        </div>

        <div className="mt-4">
          <EmailAlertBar href="/alerts" audience={audience} />
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_auto] gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search companies…"
            className="cp-field h-10 rounded-lg px-3 text-sm"
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "roles" | "name" | "high" | "low")}
            className="cp-field h-10 rounded-lg px-3 text-sm"
          >
            <option value="roles">Most roles</option>
            <option value="high">Highest salary</option>
            <option value="low">Lowest salary</option>
            <option value="name">A–Z</option>
          </select>
          <button
            type="button"
            onClick={() => setIsFilterOpen(true)}
            className="lg:hidden h-10 px-4 rounded-lg bg-slate-900 text-white text-sm font-medium"
          >
            Filters
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-[16rem_minmax(0,1fr)] gap-4">
          <aside className="hidden lg:block">
            <Filters />
          </aside>

          <div>
            <p className="text-xs text-slate-500 mb-2">
              {filtered.length} shown
              {hub !== "all" ? ` · ${getCategoryHub(hub)?.label}` : ""}
              {locationQuery.trim() ? ` · ${locationQuery}` : ""}
            </p>
            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center">
                <p className="font-medium text-slate-900">No companies match</p>
                <p className="mt-1 text-sm text-slate-500">Clear filters to see everyone currently hiring.</p>
                <button type="button" onClick={clear} className="mt-4 h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-medium">
                  Clear filters
                </button>
              </div>
            ) : (
              <ul className="space-y-2">
                {filtered.map((c) => {
                  const host = publicCompanyHost(c.website);
                  const shortDesc = c.description.length > 140 ? `${c.description.slice(0, 140).trim()}…` : c.description;
                  const hubLabels = c.hubs
                    .map((slug) => getCategoryHub(slug)?.label)
                    .filter(Boolean)
                    .slice(0, 3);
                  return (
                    <li key={c.id}>
                      <Link
                        href={`/companies/${c.slug}`}
                        className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3.5 hover:border-indigo-200"
                      >
                        <div className="w-11 h-11 rounded-lg overflow-hidden bg-white border border-slate-200 p-0.5 shrink-0">
                          <CompanyLogo
                            name={c.name}
                            logoUrl={c.logoUrl}
                            website={c.website}
                            className="w-full h-full rounded-md overflow-hidden bg-white"
                            imageClassName="w-full h-full object-contain"
                            fallbackClassName="text-[10px]"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <div className="text-sm font-semibold text-slate-900 truncate">{c.name}</div>
                                {c.verified && (
                                  <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-emerald-700">
                                    Verified
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {c.remote ? <WorkModeMark mode="Remote" /> : null}
                                {c.hybrid ? <WorkModeMark mode="Hybrid" /> : null}
                                <span className="text-[12px] text-slate-500">
                                  {c.liveRoles} open role{c.liveRoles === 1 ? "" : "s"}
                                </span>
                                {host ? <span className="text-[12px] text-slate-400 truncate">{host}</span> : null}
                              </div>
                            </div>
                            {c.salaryLabel ? (
                              <div className="shrink-0 text-right">
                                <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Salary range</div>
                                <div className="text-sm font-semibold tabular-nums text-emerald-700">{c.salaryLabel}</div>
                              </div>
                            ) : null}
                          </div>
                          {hubLabels.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {hubLabels.map((label) => (
                                <span key={label} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600">
                                  {label}
                                </span>
                              ))}
                            </div>
                          )}
                          {shortDesc ? <p className="mt-1.5 text-[13px] text-slate-600 leading-snug line-clamp-1">{shortDesc}</p> : null}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      {isFilterOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/30" onClick={() => setIsFilterOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-2xl bg-[#F8F9FD] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <div className="text-sm font-semibold">Filters</div>
              <button type="button" onClick={() => setIsFilterOpen(false)} className="text-sm text-slate-500">
                Done
              </button>
            </div>
            <Filters />
          </div>
        </div>
      )}
    </div>
  );
};

export default CompaniesClient;
