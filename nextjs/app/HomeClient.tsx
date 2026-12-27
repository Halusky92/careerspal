'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Compass from "../components/Compass";
import HomePreviewCard from "../components/HomePreviewCard";
import SignupPromptSeed from "../components/SignupPromptSeed";
import { useSignupPrompt } from "../components/SignupPromptProvider";
import { Job } from "../types";
import { isListedOnNicheJob } from "../lib/nicheScope";
import { isPaidFeaturedListing, sortFeaturedJobs } from "../lib/featuredListing";
import { isPriorityListing } from "../lib/listingWindow";
import { HOME_STACK_COUNT } from "../lib/homePreview";
import { acceptHomeResponse, homeViewerTier, jobsForHomeViewer, nextHomeSync, readStoredAccount, showGuestNextRole, type HomeSync } from "../lib/homeBoardSync";
import { useSupabaseAuth } from "../components/Providers";
import { authFetch } from "../lib/authFetch";
import { useHomeBoardMotion } from "../components/HomeBoardMotion";
import { FactsTable, FindRoleAgain, HomeFaq, HowYouFind, LogoRow, StartCompass } from "../components/HomeSales";
import { HomeBoardFilterProvider } from "../components/HomeCategoryChip";
import { type CompactFilterValue } from "../components/CompactBoardFilters";
import { CATEGORY_HUBS } from "../lib/categories";
import { homeSearchSuggestions, type HomeSearchSuggestion } from "../lib/homeSearch";
import { HOME_CARD_COMPASS_HREF, homeCardOpensSignupModal, homeRoleBoardHref, homeRoleTapHref } from "../lib/homeCardOpen";
import { signupPromptEntry, signupPromptWithFilters } from "../lib/signupPrompt";
import { warmPages } from "../lib/warmPage";
import { EMPTY_BOARD_FILTERS, filterAndSortBoard, type BoardFacets } from "../lib/boardListQuery";
import { jobListsUnitedStates, preferUnitedStates } from "../lib/locationFilter";
import type { HiringEmployer } from "../lib/companyBoard";
import type { StoredLocationMenu } from "../lib/homeBoardCounts";
import { emptyExperienceCounts } from "../lib/experienceLevel";
import { loadCompassBoard } from "../components/compass/compassBoard";

const EMPTY_HOME_FILTERS: CompactFilterValue = {
  query: "",
  location: "",
  category: "All Roles",
  workMode: "All",
  seniority: "any",
  salaryMin: 0,
  salaryMax: 0,
  tools: [],
  employment: [],
  toolsMatch: "all",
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
  searchJobs = [],
  initialLiveTotal = null,
  initialAccess = "guest",
  initialLocationMenu = null,
  employers = [],
  directory = null,
  boardRest = null,
}: {
  initialJobs: Job[];
  /** Roles already read for the homepage. Search and chips filter this set. */
  searchJobs?: Job[];
  initialLiveTotal?: number | null;
  initialAccess?: "guest" | "registered" | "paid";
  initialLocationMenu?: StoredLocationMenu | null;
  employers?: HiringEmployer[];
  directory?: ReactNode;
  boardRest?: ReactNode;
}) {
  const router = useRouter();
  const boardMotion = useHomeBoardMotion();
  const { accessToken, loading: authLoading, profile, user } = useSupabaseAuth();
  const [rememberedAccount] = useState(readStoredAccount);
  const [jobs, setJobs] = useState<Job[]>(() => initialJobs || []);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [liveTotal, setLiveTotal] = useState<number | null>(
    typeof initialLiveTotal === "number" && Number.isFinite(initialLiveTotal) ? initialLiveTotal : null,
  );
  const [filters, setFilters] = useState<CompactFilterValue>(EMPTY_HOME_FILTERS);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [filterFacets, setFilterFacets] = useState<BoardFacets | null>(() => facetsFromLocationMenu(initialLocationMenu));
  void filterFacets;
  void setFilterFacets;
  const searchBox = useRef<HTMLDivElement>(null);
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
  const { openPrompt } = useSignupPrompt();
  const homePrompt = useMemo(
    () =>
      signupPromptWithFilters(signupPromptEntry({ source: "home" }), {
        query: filters.query,
        location: filters.location,
        category: filters.category,
        workMode: filters.workMode,
        seniority: filters.seniority,
        salaryMin: filters.salaryMin,
      }),
    [filters.category, filters.location, filters.query, filters.salaryMin, filters.seniority, filters.workMode],
  );

  useEffect(() => {
    void loadCompassBoard();
  }, []);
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
          .filter((job) => isListedOnNicheJob(job))
          .sort((a, b) => {
            const country = Number(jobListsUnitedStates(b)) - Number(jobListsUnitedStates(a));
            if (country !== 0) return country;
            const priority = Number(isPriorityListing(b)) - Number(isPriorityListing(a));
            if (priority !== 0) return priority;
            return (b.timestamp ?? 0) - (a.timestamp ?? 0);
          }),
        tier,
      ),
    [jobs, tier],
  );
  const searchPool = useMemo(() => {
    const byId = new Map<string, Job>();
    for (const job of searchJobs) {
      if (job?.id) byId.set(job.id, job);
    }
    for (const job of jobs) {
      if (job?.id) byId.set(job.id, job);
    }
    return jobsForHomeViewer(
      [...byId.values()].filter((job) => isListedOnNicheJob(job)),
      tier,
    );
  }, [jobs, searchJobs, tier]);

  const suggestions = useMemo(
    () => homeSearchSuggestions(searchPool, filters.query, { companies: employers.map((employer) => employer.name) }),
    [employers, filters.query, searchPool],
  );

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!searchBox.current?.contains(event.target as Node)) setSuggestOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  useEffect(() => {
    const name = (profile?.name || "").trim();
    const token = name.split(/\s+/)[0] || "";
    boardMotion?.setMotion({
      loading: jobsLoading,
      personalized: filtersActive || (Boolean(token) && !token.includes("@")),
    });
  }, [boardMotion, filtersActive, jobsLoading, profile?.name]);

  const shownJobs = useMemo(() => {
    const source = filtersActive
      ? filterAndSortBoard(searchPool, {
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
        })
      : liveJobs;
    const featured = sortFeaturedJobs(source.filter(isPaidFeaturedListing));
    const featuredIds = new Set(featured.map((job) => job.id));
    const rest = source.filter((job) => !featuredIds.has(job.id));
    const stacked = [...featured, ...rest].slice(0, HOME_STACK_COUNT);
    return filters.location.trim() ? stacked : preferUnitedStates(stacked);
  }, [filters, filtersActive, liveJobs, searchPool]);

  const openCategory = (slug: string) => {
    setFilters((current) => ({ ...current, category: slug }));
    setSuggestOpen(false);
  };
  const pickSuggestion = (item: HomeSearchSuggestion) => {
    if (item.kind === "category" && item.categorySlug) {
      setFilters((current) => ({ ...current, category: item.categorySlug || current.category, query: "" }));
    } else {
      setFilters((current) => ({ ...current, query: item.label }));
    }
    setSuggestOpen(false);
  };

  const signedIn = tier !== "guest";
  const hasAccount = rememberedAccount || signedIn || Boolean(user || accessToken || profile?.email);
  const openJobs = shownJobs.slice(0, HOME_STACK_COUNT);
  const warmIds = openJobs.map((job) => job.id).join("\n");
  useEffect(() => {
    const ids = warmIds ? warmIds.split("\n") : [];
    warmPages(router, ["/jobs", HOME_CARD_COMPASS_HREF, ...ids.map((id) => homeRoleBoardHref(id, filters.category))]);
  }, [router, warmIds, filters.category]);
  const hasJobs = openJobs.length > 0;
  const boardKnownEmpty = !filtersActive && liveTotal === 0;
  const resultsLoading = jobsLoading;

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

  const openHomeCard = (jobId: string) => {
    const signedInNow = !authLoading
      ? tier !== "guest" || Boolean(accessToken || profile?.email || user)
      : Boolean(accessToken || profile?.email || user || rememberedAccount);
    if (homeCardOpensSignupModal(signedInNow)) {
      openPrompt(homePrompt);
      return;
    }
    router.push(homeRoleTapHref({ jobId, category: filters.category, signedIn: signedInNow }));
  };

  const suggestionKind = { title: "Title", company: "Company", category: "Category" } as const;

  return (
    <HomeLiveTotalContext.Provider value={publishCounts}>
      <HomeBoardFilterProvider category={filters.category} openCategory={openCategory}>
      <div>
      <section id="home-board" className="scroll-mt-20 overflow-x-clip bg-[#282241] pb-10 pt-16">
      <div className="mx-auto max-w-xl px-4">
        <p className="mb-3 text-center text-sm text-white">Your next career move starts here.</p>
        <form
          className="flex min-w-0 gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setSuggestOpen(false);
            const field = document.getElementById("home-search");
            if (field instanceof HTMLInputElement) field.blur();
          }}
        >
          <div ref={searchBox} className="relative min-w-0 flex-1">
            <label className="sr-only" htmlFor="home-search">Search roles</label>
            <input
              id="home-search"
              type="text"
              enterKeyHint="search"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggestOpen && suggestions.length > 0}
              aria-controls="home-search-suggestions"
              value={filters.query}
              autoComplete="off"
              onChange={(event) => {
                setFilters({ ...filters, query: event.target.value });
                setSuggestOpen(true);
              }}
              onFocus={() => setSuggestOpen(true)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setSuggestOpen(false);
              }}
              placeholder="Job title, keyword, or company"
              className="cp-home-search h-12 w-full rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] px-4 pr-10 text-base text-[#231F33] outline-none placeholder:text-[#5F5A6B]"
            />
            {filters.query ? (
              <button
                type="button"
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#5F5A6B] hover:bg-[#E9E5F0] hover:text-[#231F33]"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setFilters((current) => ({ ...current, query: "" }));
                  setSuggestOpen(false);
                }}
              >
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                </svg>
              </button>
            ) : null}
            {suggestOpen && suggestions.length > 0 ? (
              <ul
                id="home-search-suggestions"
                role="listbox"
                className="cp-choice-menu absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] py-1 shadow-[0_12px_32px_rgba(35,31,51,0.18)]"
              >
                {suggestions.map((item) => (
                  <li key={`${item.kind}:${item.label}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={false}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm text-white hover:bg-[#F1EEF7]"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pickSuggestion(item)}
                    >
                      <span className="truncate">{item.label}</span>
                      <span className="shrink-0 text-xs text-[#5F5A6B]">{suggestionKind[item.kind]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <button type="submit" className="h-12 shrink-0 rounded-xl bg-[#0D9488] px-5 text-sm font-semibold text-white hover:bg-[#0F766E]">
            Search
          </button>
        </form>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {CATEGORY_HUBS.map((hub) => {
            const selected = filters.category === hub.slug;
            return (
            <button
              key={hub.slug}
              type="button"
              aria-pressed={selected}
              onClick={() => openCategory(hub.slug)}
              className={`h-9 shrink-0 rounded-full border px-3 text-sm font-medium text-white transition-colors duration-200 ${selected ? "border-[#0D9488] bg-[#0D9488]" : "border-white/25 bg-[#191629] hover:border-white/50"}`}
            >
              {hub.label}
            </button>
            );
          })}
        </div>
        {resultsLoading ? <span className="sr-only">Loading roles</span> : null}
        {signedIn && resultsLoading && !hasJobs ? (
          <div className="cp-job-stack mt-5">
            <div className="flex justify-center py-3">
              <Compass className="h-8 w-8 text-teal-700" spinning />
            </div>
            <div className="h-16 rounded-2xl bg-[#191629]" />
            <div className="h-16 rounded-2xl bg-[#191629]" />
            <div className="h-16 rounded-2xl bg-[#191629]" />
          </div>
        ) : null}
        {!resultsLoading && !hasJobs && (signedIn || boardKnownEmpty || filtersActive) ? (
          <div className="mt-5 rounded-2xl border border-white/20 bg-[#191629] px-4 py-6 text-center">
            <p className="text-sm font-medium text-white">
              {filtersActive ? "No roles match these filters." : "No live roles right now."}
            </p>
            {filtersActive ? (
              <button
                type="button"
                onClick={() => setFilters(EMPTY_HOME_FILTERS)}
                className="mt-4 h-10 rounded-xl bg-teal-600 px-4 text-sm font-medium text-white transition-colors duration-200 hover:bg-teal-700"
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => router.push("/alerts")}
                className="mt-4 h-10 rounded-xl bg-teal-600 px-4 text-sm font-medium text-white transition-colors duration-200 hover:bg-teal-700"
              >
                Get alerts
              </button>
            )}
          </div>
        ) : null}
        {hasJobs ? (
          <div className={`cp-job-stack mt-5 transition-opacity duration-300 ${resultsLoading ? "opacity-60" : "opacity-100"}`}>
            {openJobs.map((job) => (
              <div key={job.id} className="cp-job-slot">
                <HomePreviewCard
                  job={job}
                  layout="phone"
                  isSaved={savedJobIds.includes(job.id)}
                  onToggleSave={() => handleToggleSave(job.id)}
                  onOpen={() => openHomeCard(job.id)}
                />
              </div>
            ))}
          </div>
        ) : null}
        <div className="mt-6 flex flex-col items-center gap-3 text-center">
          {showGuestNextRole(authLoading, hasAccount) ? (
            <Link
              href="/onboard"
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-700"
            >
              <Compass className="h-5 w-5" />
              Find your dream job
            </Link>
          ) : null}
          <Link
            href="/jobs"
            className="inline-flex h-12 items-center rounded-xl bg-teal-600 px-6 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-700"
          >
            Browse all jobs
          </Link>
        </div>
      </div>
      </section>
      <HowYouFind />
      <FactsTable />
      <FindRoleAgain />
      <LogoRow employers={employers} />
      <section className="bg-[#302943] px-4 py-10" aria-label="Who CareersPal is for">
      <div className="mx-auto max-w-3xl">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => router.push("/alerts")}
              className="cp-teal-halo flex min-h-[5.5rem] flex-col items-center justify-center gap-1 rounded-2xl bg-[#191629] px-4 py-4 text-center"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#0D9488] text-[#6ee7b7]">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                  <circle cx="12" cy="8" r="3.25" />
                  <path d="M5.5 19.25v-.5a4.5 4.5 0 0 1 4.5-4.5h4a4.5 4.5 0 0 1 4.5 4.5v.5" strokeLinecap="round" />
                </svg>
              </span>
              <span className="text-sm font-semibold text-white">For candidates</span>
              <span className="text-xs leading-4 text-white/90">Alert for candidates</span>
            </button>
            <button
              type="button"
              onClick={() => router.push("/hire-talent")}
              className="cp-teal-halo flex min-h-[5.5rem] flex-col items-center justify-center gap-1 rounded-2xl bg-[#191629] px-4 py-4 text-center"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#0D9488] text-[#6ee7b7]">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                  <rect x="3.5" y="7.5" width="17" height="12" rx="2" />
                  <path d="M9 7.5V6.25A2.25 2.25 0 0 1 11.25 4h1.5A2.25 2.25 0 0 1 15 6.25V7.5" strokeLinecap="round" />
                  <path d="M3.5 12.5h17" />
                </svg>
              </span>
              <span className="text-sm font-semibold text-white">For employers</span>
              <span className="text-xs leading-4 text-white/90">Post a role</span>
            </button>
          </div>
      </div>
      </section>
      <HomeFaq />
      <StartCompass />
      {directory}
      {boardRest}
      <SignupPromptSeed entry={homePrompt} />
      </div>
      </HomeBoardFilterProvider>
    </HomeLiveTotalContext.Provider>
  );
}
