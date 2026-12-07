"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FindJobs from "../../components/FindJobs";
import { Job, UserSession } from "../../types";
import type { LockedBoardPreview } from "../../lib/boardAccess";
import { useSupabaseAuth } from "../../components/Providers";
import { authFetch } from "../../lib/authFetch";
import { acceptHomeResponse, homeViewerTier, nextHomeSync, shouldReuseBoardSsr, type HomeSync } from "../../lib/homeBoardSync";
import { rememberBoardCache, peekBoardCache } from "../../lib/jobsBoardCache";
import { JOBS_RETURN_KEY, readJobsReturnPlace } from "../../lib/jobsReturn";
import { boardFacets, boardFilterKey, boardQueryString, EMPTY_BOARD_FILTERS, filterAndSortBoard, type BoardFacets, type BoardListFilters } from "../../lib/boardListQuery";
import { boardStripStats } from "../../lib/boardStrip";
import { JobsFacetsSinkProvider } from "./JobsFacetsContext";

const STORAGE_KEY = "cp_saved_jobs";
const PENDING_SAVE_KEY = "cp_pending_save_job";

const getSaved = () => {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
};

const setSaved = (ids: string[]) => {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
};

export default function JobsClient({
  initialJobs,
  initialLocked = [],
  initialActive = 0,
  initialCatalogPremium = null,
  initialCompanies = 0,
  initialNewThisWeek = 0,
  initialTotal,
  initialCategoryTotals,
  initialFacets,
  initialQuery,
  initialLocation,
  initialCategory = "All Roles",
  initialAccess = "guest",
  initialFilterKey = "",
  children,
}: {
  initialJobs: Job[];
  initialLocked?: LockedBoardPreview[];
  initialActive?: number;
  initialCatalogPremium?: number | null;
  initialCompanies?: number;
  initialNewThisWeek?: number;
  initialTotal: number | null;
  initialCategoryTotals?: Record<string, number>;
  initialFacets?: BoardFacets;
  initialQuery: string;
  initialLocation: string;
  initialCategory?: string;
  initialAccess?: "guest" | "registered" | "paid";
  initialFilterKey?: string;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const { profile, accessToken, loading: authLoading } = useSupabaseAuth();
  const [jobs, setJobs] = useState<Job[]>(() => initialJobs || []);
  const [sourceJobs, setSourceJobs] = useState<Job[]>(() => initialJobs || []);
  const [lockedJobs, setLockedJobs] = useState<LockedBoardPreview[]>(() => initialLocked);
  const [catalogActive, setCatalogActive] = useState(initialActive);
  const [companyCount, setCompanyCount] = useState(initialCompanies);
  const [newThisWeek, setNewThisWeek] = useState(initialNewThisWeek);
  const [boardAccess, setBoardAccess] = useState<"guest" | "registered" | "paid">(initialAccess);
  const [boardTotal, setBoardTotal] = useState(initialTotal);
  const [categoryTotals, setCategoryTotals] = useState(initialCategoryTotals);
  const [facets, setFacets] = useState(initialFacets);
  const [loadingMore, setLoadingMore] = useState(false);
  const [savedJobIds, setSavedJobIds] = useState<string[]>(() => getSaved());
  const filtersRef = useRef<BoardListFilters>(
    (() => {
      if (!initialFilterKey) return EMPTY_BOARD_FILTERS;
      try {
        return { ...EMPTY_BOARD_FILTERS, ...(JSON.parse(initialFilterKey) as BoardListFilters) };
      } catch {
        return EMPTY_BOARD_FILTERS;
      }
    })(),
  );
  const requestSeq = useRef(0);
  const loadedKey = useRef(initialFilterKey);
  const catalogRef = useRef<Job[] | null>(null);
  const boardFlight = useRef<AbortController | null>(null);
  const catalogFlight = useRef<AbortController | null>(null);
  const boardSync = useRef<HomeSync>({ tier: null, request: 0 });

  const mergeFacets = useCallback((next: BoardFacets) => {
    setFacets(next);
    setCategoryTotals(next.categories);
  }, []);

  const applyCatalog = useCallback((filters: BoardListFilters) => {
    const catalog = catalogRef.current;
    if (!catalog) return false;
    const filtered = filterAndSortBoard(catalog, filters);
    const nextFacets = boardFacets(catalog, filters);
    const stats = boardStripStats(catalog);
    setJobs(filtered);
    setBoardTotal(filtered.length);
    mergeFacets(nextFacets);
    setCatalogActive(stats.active);
    setCompanyCount(stats.companies);
    setNewThisWeek(stats.newThisWeek);
    return true;
  }, [mergeFacets]);

  useLayoutEffect(() => {
    const cached = peekBoardCache(initialAccess, loadedKey.current);
    if (!cached || cached.jobs.length <= jobs.length) return;
    setJobs(cached.jobs);
    if (typeof cached.total === "number") setBoardTotal(cached.total);
  }, [initialAccess, jobs.length]);

  useEffect(() => {
    rememberBoardCache({ access: boardAccess, key: loadedKey.current, jobs, total: boardTotal });
  }, [boardAccess, jobs, boardTotal]);

  useEffect(() => {
    const loadSaved = async () => {
      if (authLoading || !accessToken) return;
      try {
        const response = await authFetch("/api/saved-jobs", {}, accessToken);
        if (!response.ok) return;
        const data = (await response.json()) as { savedJobs?: { jobId: string }[] };
        const serverSaved = data.savedJobs?.map((item) => item.jobId) || [];
        const localSaved = getSaved();
        let pending = "";
        try {
          pending = sessionStorage.getItem(PENDING_SAVE_KEY) || "";
          sessionStorage.removeItem(PENDING_SAVE_KEY);
        } catch {
          pending = "";
        }
        const merged = Array.from(new Set([...serverSaved, ...localSaved, ...(pending ? [pending] : [])]));
        setSavedJobIds(merged);
        const missing = [...localSaved, ...(pending && !serverSaved.includes(pending) ? [pending] : [])].filter(
          (id) => !serverSaved.includes(id),
        );
        if (missing.length > 0) {
          await Promise.all(
            missing.map((jobId) =>
              authFetch(
                "/api/saved-jobs",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ jobId }),
                },
                accessToken,
              ),
            ),
          );
          setSaved([]);
        }
      } catch {
        // noop
      }
    };
    loadSaved();
  }, [accessToken, authLoading]);

  const user = useMemo<UserSession>(
    () => ({
      email: profile?.email || "guest@careerspal.com",
      role: (profile?.role as UserSession["role"]) || "candidate",
      savedJobIds,
    }),
    [profile?.email, profile?.role, savedJobIds],
  );

  const syncSaved = async (jobId: string, isSaved: boolean, previous: string[]) => {
    try {
      if (!accessToken) return;
      await authFetch(
        "/api/saved-jobs",
        {
          method: isSaved ? "DELETE" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobId }),
        },
        accessToken,
      );
    } catch {
      setSavedJobIds(previous);
    }
  };

  const readPage = useCallback(async (filters: BoardListFilters, skip: number, signal?: AbortSignal) => {
    const qs = boardQueryString({ ...filters, savedIds: filters.saved ? savedJobIds : [] }, skip, 50);
    const response = accessToken
      ? await authFetch(`/api/jobs?${qs}`, { signal }, accessToken)
      : await fetch(`/api/jobs?${qs}`, { signal });
    return (await response.json()) as {
      jobs?: Job[];
      total?: number;
      access?: "guest" | "registered" | "paid";
      locked?: LockedBoardPreview[];
      companies?: number;
      newThisWeek?: number;
      catalogActive?: number;
      categoryTotals?: Record<string, number>;
      facets?: BoardFacets;
    };
  }, [accessToken, savedJobIds]);

  const beginBoardRequest = () => {
    boardFlight.current?.abort();
    const controller = new AbortController();
    boardFlight.current = controller;
    const seq = ++requestSeq.current;
    return { seq, signal: controller.signal };
  };

  const applyBoardPage = (
    seq: number,
    data: {
      jobs?: Job[];
      total?: number;
      access?: "guest" | "registered" | "paid";
      locked?: LockedBoardPreview[];
      companies?: number;
      newThisWeek?: number;
      catalogActive?: number;
      categoryTotals?: Record<string, number>;
      facets?: BoardFacets;
    },
  ) => {
    if (seq !== requestSeq.current) return;
    if (Array.isArray(data.jobs)) {
      setJobs(data.jobs);
      if (!catalogRef.current) setSourceJobs(data.jobs);
    }
    if (typeof data.total === "number") setBoardTotal(data.total);
    if (typeof data.catalogActive === "number") {
      setCatalogActive(data.catalogActive);
      if (typeof data.companies === "number") setCompanyCount(data.companies);
      if (typeof data.newThisWeek === "number") setNewThisWeek(data.newThisWeek);
    }
    if (data.categoryTotals) setCategoryTotals(data.categoryTotals);
    if (data.facets) setFacets(data.facets);
    if (Array.isArray(data.locked)) setLockedJobs(data.locked);
    if (data.access) setBoardAccess(data.access);
  };

  const ensureCatalog = () => {
    if (catalogRef.current || catalogFlight.current) return;
    const controller = new AbortController();
    catalogFlight.current = controller;
    const seq = requestSeq.current;
    void (async () => {
      try {
        let list: Job[] = [];
        let total = 1;
        let guard = 0;
        while (list.length < total && guard < 8) {
          guard += 1;
          const data = await readPage(EMPTY_BOARD_FILTERS, list.length, controller.signal);
          if (seq !== requestSeq.current) return;
          total = typeof data.total === "number" ? data.total : list.length;
          const next = Array.isArray(data.jobs) ? data.jobs : [];
          const seen = new Set(list.map((job) => job.id));
          const fresh = next.filter((job) => !seen.has(job.id));
          if (fresh.length === 0) break;
          list = [...list, ...fresh];
        }
        if (seq !== requestSeq.current || list.length === 0) return;
        catalogRef.current = list;
        setSourceJobs(list);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      } finally {
        if (catalogFlight.current === controller) catalogFlight.current = null;
      }
    })();
  };

  useEffect(() => {
    if (authLoading) return;
    const total = typeof boardTotal === "number" ? boardTotal : 0;
    const loaded = catalogRef.current?.length ?? sourceJobs.length;
    if (total > 0 && loaded < total) ensureCatalog();
  }, [authLoading, boardTotal, sourceJobs.length]);

  useEffect(() => {
    if (authLoading) return;
    const tier = homeViewerTier(accessToken, profile);
    const decision = nextHomeSync(boardSync.current, tier, initialAccess);
    const filters = filtersRef.current;
    const withSaved = { ...filters, savedIds: filters.saved ? savedJobIds : [] };
    const filterKey = boardFilterKey(withSaved);
    const reuseSsr = shouldReuseBoardSsr({
      tier,
      initialAccess,
      filterKey,
      initialFilterKey,
      initialJobCount: initialJobs.length,
      savedFilter: filters.saved,
    });
    if (reuseSsr) {
      boardSync.current = { tier, request: decision.sync.request };
      return;
    }
    boardSync.current = decision.sync;
    if (!decision.fetch) return;
    const request = decision.sync.request;
    catalogFlight.current?.abort();
    const { seq, signal } = beginBoardRequest();
    if (filters.query.trim()) ensureCatalog();
    const refresh = async () => {
      try {
        const data = await readPage(filters, 0, signal);
        if (!acceptHomeResponse(boardSync.current, request, tier) || seq !== requestSeq.current) return;
        catalogRef.current = null;
        applyBoardPage(seq, data);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    };
    void refresh();
  }, [accessToken, authLoading, initialAccess, initialFilterKey, initialJobs.length, profile, readPage, savedJobIds]);

  useEffect(() => {
    if (authLoading || initialAccess === "guest") return;
    let place: ReturnType<typeof readJobsReturnPlace> = null;
    try {
      place = readJobsReturnPlace(window.sessionStorage.getItem(JOBS_RETURN_KEY));
    } catch {
      place = null;
    }
    if (!place || place.loadedCount <= jobs.length) return;
    let cancelled = false;
    const seq = requestSeq.current;
    const fill = async () => {
      let loaded = jobs.length;
      let guard = 0;
      while (!cancelled && seq === requestSeq.current && loaded < place.loadedCount && guard < 6) {
        guard += 1;
        const data = await readPage(filtersRef.current, loaded, undefined);
        const next = Array.isArray(data.jobs) ? data.jobs : [];
        if (next.length === 0 || seq !== requestSeq.current) return;
        loaded += next.length;
        if (cancelled || seq !== requestSeq.current) return;
        setJobs((prev) => {
          const seen = new Set(prev.map((job) => job.id));
          return [...prev, ...next.filter((job) => !seen.has(job.id))];
        });
      }
    };
    fill();
    return () => {
      cancelled = true;
    };
    // Restore the pages that were already open. Later list growth must not fetch again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, authLoading, initialAccess]);

  const showMore = async (until: number) => {
    if (loadingMore || jobs.length >= until) return;
    const catalog = catalogRef.current;
    if (catalog && catalog.length > 0) {
      const filtered = filterAndSortBoard(catalog, filtersRef.current);
      const next = filtered.slice(0, Math.max(until, jobs.length));
      if (next.length > jobs.length) {
        setJobs(next);
        setBoardTotal(filtered.length);
        return;
      }
    }
    if (typeof boardTotal !== "number" || jobs.length >= boardTotal) return;
    setLoadingMore(true);
    const key = boardFilterKey(filtersRef.current);
    const controller = new AbortController();
    try {
      let list = jobs;
      let guard = 0;
      let total = boardTotal;
      const goal = Math.min(until, total);
      while (list.length < goal && guard < 3) {
        guard += 1;
        const data = await readPage(filtersRef.current, list.length, controller.signal);
        if (boardFilterKey(filtersRef.current) !== key) return;
        const next = Array.isArray(data.jobs) ? data.jobs : [];
        const seen = new Set(list.map((job) => job.id));
        const fresh = next.filter((job) => !seen.has(job.id));
        if (fresh.length === 0) {
          setBoardTotal(list.length);
          break;
        }
        list = [...list, ...fresh];
        if (typeof data.total === "number") {
          total = data.total;
          setBoardTotal(data.total);
        }
      }
      if (boardFilterKey(filtersRef.current) !== key) return;
      setJobs(list);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    } finally {
      setLoadingMore(false);
    }
  };

  const onBoardQuery = useCallback((filters: BoardListFilters) => {
    const withSaved = { ...filters, savedIds: filters.saved ? savedJobIds : [] };
    const key = boardFilterKey(withSaved);
    filtersRef.current = withSaved;
    if (key === loadedKey.current) return;
    loadedKey.current = key;
    if (applyCatalog(withSaved)) return;
    const { seq, signal } = beginBoardRequest();
    const load = async () => {
      try {
        const data = await readPage(withSaved, 0, signal);
        applyBoardPage(seq, data);
        if (withSaved.query.trim()) ensureCatalog();
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    };
    void load();
  }, [applyCatalog, readPage, savedJobIds]);

  const handleToggleBookmark = (jobId: string) => {
    if (!accessToken) {
      try {
        sessionStorage.setItem(PENDING_SAVE_KEY, jobId);
      } catch {
        // ignore
      }
      router.push(`/auth?from=${encodeURIComponent("/jobs")}`);
      return;
    }
    setSavedJobIds((prev) => {
      const isSaved = prev.includes(jobId);
      const next = isSaved ? prev.filter((id) => id !== jobId) : [...prev, jobId];
      syncSaved(jobId, isSaved, prev);
      return next;
    });
  };

  return (
    <JobsFacetsSinkProvider sink={mergeFacets}>
      <FindJobs
        jobs={jobs}
        initialQuery={initialQuery}
        initialLocationQuery={initialLocation}
        initialCategory={initialCategory}
        user={user}
        boardAccess={boardAccess}
        boardTotal={boardTotal}
        lockedJobs={lockedJobs}
        catalogActive={catalogActive}
        catalogPremium={initialCatalogPremium}
        companyCount={companyCount}
        newThisWeek={newThisWeek}
        categoryTotals={categoryTotals}
        serverFacets={facets}
        canLoadMore={typeof boardTotal === "number" && jobs.length < boardTotal}
        loadingMore={loadingMore}
        onShowMore={showMore}
        onToggleBookmark={handleToggleBookmark}
        serverFiltered
        suggestionJobs={sourceJobs}
        onBoardQuery={onBoardQuery}
      />
      {children}
    </JobsFacetsSinkProvider>
  );
}

