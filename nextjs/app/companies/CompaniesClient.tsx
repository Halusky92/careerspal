"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import CompanyLogo from "../../components/CompanyLogo";
import { CATEGORY_HUBS, getCategoryHub, type CategorySlug } from "../../lib/categories";
import {
  type BoardCompany,
  companyMatchesLocation,
  publicCompanyHost,
} from "../../lib/companyBoard";
import { locationFilterOptions } from "../../lib/locationFilter";

type Props = { companies: BoardCompany[] };

const CompaniesClient = ({ companies }: Props) => {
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

  const fieldClass =
    "h-10 w-full rounded-xl border border-[#E6DAB5] bg-[#FBF8EE] px-3 text-left text-sm text-[#29243B] outline-none placeholder:text-[#706653] focus:border-[#0D9488] focus:ring-1 focus:ring-[#0D9488]";

  const Filters = () => (
    <div className="rounded-xl border border-[#E6DAB5] bg-[#F7F1DE] p-4 text-[#29243B]">
      <div className="flex items-start justify-between gap-3">
        <div className="text-sm font-semibold text-[#29243B]">Filter companies</div>
        <button type="button" onClick={clear} className="text-xs font-medium text-[#706653] hover:text-[#0F766E]">
          Clear
        </button>
      </div>

      <div className="mt-4 space-y-3">
        <div className="relative" data-co-filter>
          <div className="text-[11px] font-medium text-[#706653]">Hiring for</div>
          <button
            type="button"
            aria-expanded={open === "category"}
            onClick={() => setOpen((prev) => (prev === "category" ? null : "category"))}
            className={`mt-2 font-medium ${fieldClass} ${open === "category" || hub !== "all" ? "border-[#0D9488] ring-1 ring-[#0D9488]" : ""}`}
          >
            <span className={hub === "all" ? "text-[#706653]" : ""}>
              {hub === "all" ? "Any category" : getCategoryHub(hub)?.label || hub}
            </span>
          </button>
          {open === "category" && (
            <div className="mt-2 overflow-hidden rounded-xl border border-[#E6DAB5] bg-[#FBF8EE] shadow-lg">
              <button
                type="button"
                onClick={() => {
                  setHub("all");
                  setOpen(null);
                }}
                className={`w-full px-3 py-2 text-left text-sm font-medium hover:bg-[#F5EDCF] ${hub === "all" ? "bg-[#F5EDCF] text-[#0F766E]" : "text-[#29243B]"}`}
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
                  className={`w-full px-3 py-2 text-left text-sm font-medium hover:bg-[#F5EDCF] ${hub === item.slug ? "bg-[#F5EDCF] text-[#0F766E]" : "text-[#29243B]"}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative" data-co-filter>
          <div className="text-[11px] font-medium text-[#706653]">Location</div>
          <div className="relative mt-2">
            <button
              type="button"
              aria-expanded={open === "location"}
              onClick={() => {
                setOpen((prev) => (prev === "location" ? null : "location"));
                setLocationPick("");
              }}
              className={`pr-9 font-medium ${fieldClass} ${open === "location" || locationQuery.trim() ? "border-[#0D9488] ring-1 ring-[#0D9488]" : ""}`}
            >
              <span className={locationQuery.trim() ? "" : "text-[#706653]"}>{locationQuery.trim() || "Any location"}</span>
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
                className="absolute right-1.5 top-1/2 z-10 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#706653] hover:bg-[#F5EDCF] hover:text-[#29243B]"
              >
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
                  <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            ) : null}
          </div>
          {open === "location" && (
            <div className="absolute z-30 mt-2 w-full overflow-hidden rounded-xl border border-[#E6DAB5] bg-[#FBF8EE] shadow-lg">
              <div className="border-b border-[#E6DAB5] p-2">
                <input
                  value={locationPick}
                  onChange={(e) => setLocationPick(e.target.value)}
                  placeholder="City or country"
                  className="h-9 w-full rounded-lg border border-[#E6DAB5] bg-[#FBF8EE] px-3 text-sm text-[#29243B] outline-none placeholder:text-[#706653] focus:border-[#0D9488]"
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
                  className="w-full px-3 py-2 text-left text-sm text-[#706653] hover:bg-[#F5EDCF]"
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
                      className={`w-full py-2 text-left text-sm font-medium hover:bg-[#F5EDCF] ${item.depth === 2 ? "pl-9 pr-3" : item.depth === 1 ? "pl-6 pr-3" : "px-3"} ${locationQuery === item.label ? "bg-[#F5EDCF] text-[#0F766E]" : "text-[#29243B]"}`}
                    >
                      {item.label}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>

        {hasRemote && (
          <label className="flex items-center gap-2 text-sm text-[#29243B]">
            <input type="checkbox" checked={remoteOnly} onChange={(e) => setRemoteOnly(e.target.checked)} className="rounded border-[#E6DAB5] accent-[#0D9488]" />
            Hiring remote
          </label>
        )}
        {hasVerified && (
          <label className="flex items-center gap-2 text-sm text-[#29243B]">
            <input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} className="rounded border-[#E6DAB5] accent-[#0D9488]" />
            Verified only
          </label>
        )}
      </div>
    </div>
  );

  return (
    <>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_auto] gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search companies…"
            className={fieldClass}
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "roles" | "name" | "high" | "low")}
            className={fieldClass}
          >
            <option value="roles">Most roles</option>
            <option value="high">Highest salary</option>
            <option value="low">Lowest salary</option>
            <option value="name">A–Z</option>
          </select>
          <button
            type="button"
            onClick={() => setIsFilterOpen(true)}
            className="h-10 rounded-xl bg-[#191629] px-4 text-sm font-medium text-white lg:hidden"
          >
            Filters
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 lg:grid-cols-[16rem_minmax(0,1fr)] gap-4">
          <aside className="hidden lg:block">
            <Filters />
          </aside>

          <div>
            <p className="mb-3 text-xs text-white/70">
              {filtered.length} shown
              {hub !== "all" ? ` · ${getCategoryHub(hub)?.label}` : ""}
              {locationQuery.trim() ? ` · ${locationQuery}` : ""}
            </p>
            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E0D4AC] bg-[#F5EDCF] p-8 text-center">
                <p className="font-semibold text-[#29243B]">No companies match</p>
                <p className="mt-1 text-sm text-[#706653]">Clear filters to see everyone currently hiring.</p>
                <button type="button" onClick={clear} className="mt-4 h-9 rounded-lg bg-[#0D9488] px-4 text-sm font-medium text-white hover:bg-[#0F766E]">
                  Clear filters
                </button>
              </div>
            ) : (
              <ul className="space-y-3">
                {filtered.map((c) => {
                  const host = publicCompanyHost(c.website);
                  const hubLabels = c.hubs
                    .map((slug) => getCategoryHub(slug)?.label)
                    .filter(Boolean)
                    .slice(0, 3);
                  const meta = [`${c.liveRoles} open role${c.liveRoles === 1 ? "" : "s"}`, host].filter(Boolean).join(" · ");
                  return (
                    <li key={c.id}>
                      <Link
                        href={`/companies/${c.slug}`}
                        unstable_dynamicOnHover
                        className="flex items-start gap-3.5 rounded-xl border border-[#E0D4AC] bg-[#F5EDCF] px-4 py-4 text-[#29243B] shadow-[0_2px_8px_rgba(41,36,59,0.06)] transition duration-200 hover:-translate-y-px hover:bg-[#F8F1D8] hover:shadow-[0_8px_18px_rgba(41,36,59,0.12)] sm:px-5 sm:py-5"
                      >
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#E6DAB5] bg-white">
                          <CompanyLogo
                            name={c.name}
                            logoUrl={c.logoUrl}
                            website={c.website}
                            className="h-full w-full overflow-hidden bg-white"
                            imageClassName="h-full w-full object-contain bg-white"
                            fallbackClassName="text-[10px]"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <span className="text-base font-semibold text-[#29243B]">{c.name}</span>
                                {c.verified ? (
                                  <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold leading-4 text-emerald-800">
                                    Verified
                                  </span>
                                ) : null}
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {c.remote ? (
                                  <span className="inline-flex shrink-0 items-center rounded-full border border-[#C9E6DC] bg-[#E8F6F1] px-2 py-0.5 text-[11px] font-semibold leading-4 text-[#0F766E]">
                                    Remote
                                  </span>
                                ) : null}
                                {c.hybrid ? (
                                  <span className="inline-flex shrink-0 items-center rounded-full border border-[#D3D8E0] bg-[#E6EAF0] px-2 py-0.5 text-[11px] font-semibold leading-4 text-[#4E5968]">
                                    Hybrid
                                  </span>
                                ) : null}
                              </div>
                              {meta ? <p className="mt-1 text-xs text-[#706653]">{meta}</p> : null}
                            </div>
                            {c.salaryLabel ? (
                              <p className="shrink-0 text-right text-lg font-semibold tabular-nums leading-6 text-[#0F766E]">{c.salaryLabel}</p>
                            ) : null}
                          </div>
                          {hubLabels.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {hubLabels.map((label) => (
                                <span key={label} className="rounded-full border border-[#E6DAB5] bg-[#F8F3DF] px-2 py-0.5 text-[11px] font-medium text-[#5E5137]">
                                  {label}
                                </span>
                              ))}
                            </div>
                          ) : null}
                          {c.description ? <p className="mt-2 line-clamp-2 text-sm leading-5 text-[#706653]">{c.description}</p> : null}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

      {isFilterOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/30" onClick={() => setIsFilterOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-xl border border-[#E6DAB5] bg-[#F7F1DE] p-4 text-[#29243B]" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <div className="text-sm font-semibold text-[#29243B]">Filters</div>
              <button type="button" onClick={() => setIsFilterOpen(false)} className="text-sm text-[#706653]">
                Done
              </button>
            </div>
            <Filters />
          </div>
        </div>
      )}
    </>
  );
};

export default CompaniesClient;
