'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Compass from "../components/Compass";
import HomePreviewCard from "../components/HomePreviewCard";
import { Job } from "../types";
import { isOnNicheJob } from "../lib/nicheScope";
import { isPaidFeaturedListing, sortFeaturedJobs } from "../lib/featuredListing";
import { isPriorityListing } from "../lib/listingWindow";
import { HOME_STACK_COUNT } from "../lib/homePreview";
import { acceptHomeResponse, homeViewerTier, jobsForHomeViewer, nextHomeSync, type HomeSync } from "../lib/homeBoardSync";
import { useSupabaseAuth } from "../components/Providers";
import { authFetch } from "../lib/authFetch";
import PublicSubscriberNote from "../components/PublicSubscriberNote";
import { homeSeeAllLabel } from "../lib/boardAccess";
import EmployerFlipGrid from "../components/EmployerFlipGrid";
import { useHomeBoardMotion } from "../components/HomeBoardMotion";
import { FactsTable, FindRoleAgain, HomeFaq, LogoRow } from "../components/HomeSales";
import CompactBoardFilters, { type CompactFilterValue } from "../components/CompactBoardFilters";
import { CATEGORY_HUBS } from "../lib/categories";
import {
  COMPASS_STORAGE_KEY,
  compassPatchFromHomeFilters,
  compassRoleForCategory,
  parseCompassAnswers,
  serializeCompassAnswers,
  type CompassAnswers,
} from "../lib/compass";
import { boardQueryString, EMPTY_BOARD_FILTERS, type BoardFacets } from "../lib/boardListQuery";
import type { HiringEmployer } from "../lib/companyBoard";
import type { StoredLocationMenu } from "../lib/homeBoardCounts";
import { emptyExperienceCounts } from "../lib/experienceLevel";

const EMPTY_HOME_FILTERS: CompactFilterValue = {
  query: "",
  location: "",
  category: "All Roles",
  workMode: "All",
  seniority: "any",
  salaryMin: 0,
  salaryMax: 0,
  tools: [],
  posted: "any",
};

const HomeLiveTotalContext = createContext<
  (counts: { roles: number; companies: number; premium?: number; earlyByCategory?: Record<string, number> | null }) => void
>(() => {});

export function PublishHomeLiveTotal({
  total,
  companies,
  premium,
  earlyByCategory = null,
}: {
  total: number;
  companies: number;
  premium?: number;
  earlyByCategory?: Record<string, number> | null;
}) {
  const publish = useContext(HomeLiveTotalContext);
  useEffect(() => {
    publish({ roles: total, companies, premium, earlyByCategory });
  }, [publish, total, companies, premium, earlyByCategory]);
  return null;
}

const PENDING_SAVE_KEY = "cp_pending_save_job";

function facetsFromLocationMenu(menu: StoredLocationMenu | null | undefined): BoardFacets | null {
  if (!menu || menu.locations.length === 0) return null;
  return {
    categories: {},
    work: { Remote: 0, Hybrid: 0 },
    locations: menu.locations,
    locationDepth: menu.locationDepth,
    locationCounts: menu.locationCounts,
    locationTotal: menu.locationTotal,
    tools: [],
    toolCounts: {},
    seniority: emptyExperienceCounts(),
    salaryInRange: 0,
  };
}

export default function HomeClient({
  initialJobs,
  initialLiveTotal = null,
  initialAccess = "guest",
  initialLocationMenu = null,
  subscriberCount = null,
  subscriberNote = null,
  employers = [],
  boardRest = null,
}: {
  initialJobs: Job[];
  initialLiveTotal?: number | null;
  initialAccess?: "guest" | "registered" | "paid";
  initialLocationMenu?: StoredLocationMenu | null;
  subscriberCount?: number | null;
  subscriberNote?: ReactNode;
  employers?: HiringEmployer[];
  boardRest?: ReactNode;
}) {
  const router = useRouter();
  const boardMotion = useHomeBoardMotion();
  const { accessToken, loading: authLoading, profile } = useSupabaseAuth();
  const [jobs, setJobs] = useState<Job[]>(() => initialJobs || []);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [liveTotal, setLiveTotal] = useState<number | null>(
    typeof initialLiveTotal === "number" && Number.isFinite(initialLiveTotal) ? initialLiveTotal : null,
  );
  const [filters, setFilters] = useState<CompactFilterValue>(EMPTY_HOME_FILTERS);
  const [filteredJobs, setFilteredJobs] = useState<Job[] | null>(null);
  const [filterFacets, setFilterFacets] = useState<BoardFacets | null>(() => facetsFromLocationMenu(initialLocationMenu));
  const [filterLoading, setFilterLoading] = useState(false);
  const publishCounts = useMemo(
    () => (counts: { roles: number; companies: number; premium?: number; earlyByCategory?: Record<string, number> | null }) => {
      setLiveTotal(counts.roles);
    },
    [],
  );
  const filtersActive = Boolean(
    filters.query.trim() ||
      filters.location.trim() ||
      (filters.category && filters.category !== "All Roles") ||
      filters.workMode !== "All" ||
      filters.seniority !== "any" ||
      filters.salaryMin > 0 ||
      filters.salaryMax > 0 ||
      filters.tools.length > 0 ||
      filters.posted !== "any",
  );
  const [savedJobIds, setSavedJobIds] = useState<string[]>([]);
  const syncRef = useRef<HomeSync>({ tier: null, request: 0 });
  const tier = authLoading ? initialAccess : homeViewerTier(accessToken, profile);

  useEffect(() => {
    const loadSaved = async () => {
      if (authLoading || !accessToken) return;
      try {
        const response = await authFetch("/api/saved-jobs", {}, accessToken);
        if (!response.ok) return;
        const data = (await response.json()) as { savedJobs?: { jobId: string }[] };
        const serverSaved = data.savedJobs?.map((item) => item.jobId) || [];
        let pending = "";
        try {
          pending = sessionStorage.getItem(PENDING_SAVE_KEY) || "";
          sessionStorage.removeItem(PENDING_SAVE_KEY);
        } catch {
          pending = "";
        }
        const merged = Array.from(new Set([...serverSaved, ...(pending ? [pending] : [])]));
        setSavedJobIds(merged);
        if (pending && !serverSaved.includes(pending)) {
          await authFetch(
            "/api/saved-jobs",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ jobId: pending }),
            },
            accessToken,
          );
        }
      } catch {
        // keep empty
      }
    };
    loadSaved();
  }, [accessToken, authLoading]);

  useEffect(() => {
    if (authLoading) return;
    const decision = nextHomeSync(syncRef.current, tier, initialAccess);
    syncRef.current = decision.sync;
    if (!decision.fetch) {
      setJobsLoading(false);
      return;
    }
    setJobsLoading(true);
    const request = decision.sync.request;
    const requestedTier = tier;
    const controller = new AbortController();
    const loadJobs = async () => {
      try {
        const response = requestedTier === "guest"
          ? await fetch("/api/jobs", { signal: controller.signal, credentials: "omit", cache: "no-store" })
          : await authFetch("/api/jobs", { signal: controller.signal }, accessToken);
        const data = (await response.json()) as {
          jobs?: Job[];
          total?: number;
          access?: "guest" | "registered" | "paid";
        };
        if (!acceptHomeResponse(syncRef.current, request, requestedTier)) return;
        const access = data.access === "paid" || data.access === "registered" || data.access === "guest" ? data.access : requestedTier;
        const visibleTier = syncRef.current.tier ?? requestedTier;
        if (requestedTier !== "guest" && Array.isArray(data.jobs)) {
          setJobs(visibleTier === "paid" && access === "paid" ? data.jobs : jobsForHomeViewer(data.jobs, visibleTier === "paid" ? access : visibleTier));
        }
        if (typeof data.total === "number" && Number.isFinite(data.total) && access === visibleTier) setLiveTotal(data.total);
      } catch {
        // A newer sign-in or sign-out owns the list.
      } finally {
        if (acceptHomeResponse(syncRef.current, request, requestedTier)) setJobsLoading(false);
      }
    };
    loadJobs();
    return () => controller.abort();
  }, [accessToken, authLoading, initialAccess, tier]);

  const liveJobs = useMemo(
    () =>
      jobsForHomeViewer(
        [...jobs]
          .filter((job) => isOnNicheJob(job))
          .sort((a, b) => {
            const priority = Number(isPriorityListing(b)) - Number(isPriorityListing(a));
            if (priority !== 0) return priority;
            return (b.timestamp ?? 0) - (a.timestamp ?? 0);
          }),
        tier,
      ),
    [jobs, tier],
  );
  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const boardFilters = {
        ...EMPTY_BOARD_FILTERS,
        query: filters.query,
        location: filters.location.trim(),
        category: filters.category || "All Roles",
        workMode: filters.workMode,
        seniority: filters.seniority,
        salaryMin: filters.salaryMin,
        salaryMax: filters.salaryMax,
        tools: filters.tools,
        posted: filters.posted,
      };
      const qs = boardQueryString(boardFilters, 0, filtersActive ? HOME_STACK_COUNT : 1);
      try {
        if (filtersActive) setFilterLoading(true);
        const response =
          tier === "guest"
            ? await fetch(`/api/jobs?${qs}`, { signal: controller.signal, credentials: "omit", cache: "no-store" })
            : await authFetch(`/api/jobs?${qs}`, { signal: controller.signal }, accessToken);
        if (!response.ok) return;
        const data = (await response.json()) as { jobs?: Job[]; facets?: BoardFacets };
        if (data.facets) setFilterFacets(data.facets);
        if (tier === "guest") setFilteredJobs(null);
        else if (filtersActive) setFilteredJobs(Array.isArray(data.jobs) ? data.jobs : []);
        else setFilteredJobs(null);
      } catch {
        // A newer filter owns the list.
      } finally {
        if (!controller.signal.aborted) setFilterLoading(false);
      }
    }, filtersActive ? 280 : 0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [accessToken, authLoading, filters, filtersActive, tier]);

  useEffect(() => {
    const name = (profile?.name || "").trim();
    const token = name.split(/\s+/)[0] || "";
    boardMotion?.setMotion({
      loading: jobsLoading || filterLoading,
      personalized: filtersActive || (Boolean(token) && !token.includes("@")),
    });
  }, [boardMotion, filterLoading, filtersActive, jobsLoading, profile?.name]);

  const shownJobs = useMemo(() => {
    const source = filteredJobs ?? liveJobs;
    const featured = sortFeaturedJobs(source.filter(isPaidFeaturedListing));
    const featuredIds = new Set(featured.map((job) => job.id));
    const rest = source.filter((job) => !featuredIds.has(job.id));
    return [...featured, ...rest].slice(0, HOME_STACK_COUNT);
  }, [filteredJobs, liveJobs]);

  const rememberCompass = (patch: Partial<CompassAnswers>) => {
    try {
      const current = parseCompassAnswers(localStorage.getItem(COMPASS_STORAGE_KEY));
      localStorage.setItem(COMPASS_STORAGE_KEY, serializeCompassAnswers({ ...current, ...patch }));
    } catch {
      // The search still starts when storage is blocked.
    }
  };
  const showMatches = () => {
    rememberCompass(compassPatchFromHomeFilters(filters));
    window.location.assign("/compass");
  };
  const openCategory = (slug: string) => {
    const role = compassRoleForCategory(slug);
    rememberCompass({ roles: role ? [role] : [] });
    window.location.assign("/compass");
  };

  const signedIn = tier !== "guest";
  const openJobs = shownJobs.slice(0, HOME_STACK_COUNT);
  const hasJobs = openJobs.length > 0;
  const boardKnownEmpty = !filtersActive && liveTotal === 0;
  const resultsLoading = jobsLoading || filterLoading;

  const handleToggleSave = (jobId: string) => {
    if (!accessToken) {
      try {
        sessionStorage.setItem(PENDING_SAVE_KEY, jobId);
      } catch {
        // ignore
      }
      router.push(`/auth?from=${encodeURIComponent("/")}`);
      return;
    }
    setSavedJobIds((prev) => {
      const isSaved = prev.includes(jobId);
      const next = isSaved ? prev.filter((id) => id !== jobId) : [...prev, jobId];
      void authFetch(
        "/api/saved-jobs",
        {
          method: isSaved ? "DELETE" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobId }),
        },
        accessToken,
      ).catch(() => setSavedJobIds(prev));
      return next;
    });
  };

  return (
    <HomeLiveTotalContext.Provider value={publishCounts}>
      <div className="cp-home-ground">
      <section id="home-board" className="mx-auto max-w-xl scroll-mt-20 px-4 pt-6">
        {resultsLoading ? <span className="sr-only">Loading roles</span> : null}
        {signedIn && resultsLoading && !hasJobs ? (
          <div className="cp-job-stack">
            <div className="flex justify-center py-3">
              <Compass className="h-8 w-8 text-teal-200" spinning />
            </div>
            <div className="h-16 rounded-[10px] bg-[#fffdf8]/70" />
            <div className="h-16 rounded-[10px] bg-[#fffdf8]/70" />
            <div className="h-16 rounded-[10px] bg-[#fffdf8]/70" />
          </div>
        ) : null}
        {!resultsLoading && !hasJobs && (signedIn || boardKnownEmpty) ? (
          <div className="rounded-md border border-[#c8c2dc] bg-[#fffdf8] px-4 py-6 text-center">
            <p className="text-sm font-medium text-slate-900">
              {filtersActive ? "No roles match these filters." : "No live roles right now."}
            </p>
            {filtersActive ? (
              <button
                type="button"
                onClick={() => setFilters(EMPTY_HOME_FILTERS)}
                className="mt-4 h-10 rounded-md bg-teal-600 px-4 text-sm font-medium text-white transition-colors duration-200 hover:bg-teal-700"
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => router.push("/alerts")}
                className="mt-4 h-10 rounded-md bg-teal-600 px-4 text-sm font-medium text-white transition-colors duration-200 hover:bg-teal-700"
              >
                Get alerts
              </button>
            )}
          </div>
        ) : null}
        {hasJobs ? (
          <div className={`cp-job-stack transition-opacity duration-300 ${resultsLoading ? "opacity-60" : "opacity-100"}`}>
            {openJobs.map((job) => (
              <div key={job.id} className="cp-job-slot">
                <HomePreviewCard
                  job={job}
                  layout="phone"
                  isSaved={savedJobIds.includes(job.id)}
                  onToggleSave={() => handleToggleSave(job.id)}
                />
              </div>
            ))}
          </div>
        ) : null}
        {hasJobs ? (
          <Link
            href="/compass"
            onClick={(event) => {
              event.preventDefault();
              showMatches();
            }}
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-white/90 transition-colors duration-200 hover:text-white"
          >
            {homeSeeAllLabel(true, liveTotal)}
            <span aria-hidden="true">→</span>
          </Link>
        ) : null}
      </section>
      <LogoRow employers={employers} />
      <section className="mx-auto max-w-xl scroll-mt-20 px-4 py-8">
        <p className="text-center text-base text-white/85">Operations roles, with pay on the listing.</p>
        <div className="mt-4 rounded-2xl border border-[#e7e2f2] bg-[#fffdf8] p-4">
          <CompactBoardFilters
            appearance="quiet"
            value={filters}
            onChange={setFilters}
            locations={filterFacets?.locations || []}
            locationDepth={filterFacets?.locationDepth}
            locationCounts={filterFacets?.locationCounts}
            locationTotal={filterFacets?.locationTotal}
            categoryCounts={filterFacets?.categories}
            workCounts={filterFacets?.work}
            seniorityCounts={filterFacets?.seniority}
            toolCounts={filterFacets?.toolCounts}
            onClear={() => setFilters(EMPTY_HOME_FILTERS)}
            onShowMatches={showMatches}
          />
          <div className="mt-4 min-w-0">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {CATEGORY_HUBS.map((hub) => (
                <button
                  key={hub.slug}
                  type="button"
                  onClick={() => openCategory(hub.slug)}
                  className="h-8 shrink-0 rounded-full border border-[#c8c2dc] bg-white px-3 text-sm font-medium text-slate-800 transition-colors duration-200 hover:border-teal-700/40 hover:text-teal-900"
                >
                  {hub.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
      <FactsTable />
      <FindRoleAgain />
      <HomeFaq />
      <div className="mx-auto max-w-3xl px-4 pb-8">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => router.push("/alerts")}
              className="flex h-12 items-center gap-2 rounded-md border border-[#c8c2dc] bg-white px-3 text-left transition-colors duration-200 hover:border-teal-700/30"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-200 text-slate-500">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                  <circle cx="12" cy="8" r="3.25" />
                  <path d="M5.5 19.25v-.5a4.5 4.5 0 0 1 4.5-4.5h4a4.5 4.5 0 0 1 4.5 4.5v.5" strokeLinecap="round" />
                </svg>
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800">For candidates</div>
                {subscriberNote ?? <PublicSubscriberNote count={subscriberCount} className="truncate text-[11px] leading-4 text-slate-500" />}
              </div>
            </button>
            <button
              type="button"
              onClick={() => router.push("/hire-talent")}
              className="flex h-12 items-center gap-2 rounded-md border border-[#c8c2dc] bg-white px-3 text-left transition-colors duration-200 hover:border-teal-700/30"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-200 text-slate-500">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                  <rect x="3.5" y="7.5" width="17" height="12" rx="2" />
                  <path d="M9 7.5V6.25A2.25 2.25 0 0 1 11.25 4h1.5A2.25 2.25 0 0 1 15 6.25V7.5" strokeLinecap="round" />
                  <path d="M3.5 12.5h17" />
                </svg>
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800">For employers</div>
                <div className="truncate text-[11px] leading-4 text-slate-500">Post a role</div>
              </div>
            </button>
          </div>
        {boardRest}
      </div>
      {employers.length > 0 ? (
        <div className="mx-auto max-w-6xl px-4 pb-10">
          <div className="rounded-2xl bg-[#fffdf8] px-4 py-2">
            <EmployerFlipGrid employers={employers} />
          </div>
        </div>
      ) : null}
      </div>
    </HomeLiveTotalContext.Provider>
  );
}
