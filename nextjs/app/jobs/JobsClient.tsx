"use client";

import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { finishJobsNavigation } from "../../lib/jobsNavWait";
import { useRouter } from "next/navigation";
import FindJobs, { type BoardListIntro } from "../../components/FindJobs";
import { Job, UserSession } from "../../types";
import type { LockedBoardPreview } from "../../lib/boardAccess";
import { useSupabaseAuth } from "../../components/Providers";
import { authFetch } from "../../lib/authFetch";
import { paintBoardCatalog, type BoardIndexMode } from "../../lib/boardFilterIndex";
import { loadBoardIndex, peekBoardIndex } from "../../lib/boardIndexCache";
import { rememberBoardCache, peekBoardCache } from "../../lib/jobsBoardCache";
import { JOBS_RETURN_KEY, readJobsReturnPlace } from "../../lib/jobsReturn";
import { boardFacets, boardFilterKey, EMPTY_BOARD_FILTERS, filtersFromSearchParams, matchPublicBoard, type BoardFacets, type BoardListFilters } from "../../lib/boardListQuery";
import { jobMatchesBoardCategory } from "../../lib/categories";
import { publicBoardHeaderStats } from "../../lib/boardStrip";
import { JobsFacetsSinkProvider } from "./JobsFacetsContext";
import AlertNewRoles from "../../components/AlertNewRoles";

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
  initialPremiumEarly = null,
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
  filterIndex = [],
  indexMode = "card",
  indexDelivery = "embedded",
  lockedCategory = "",
  hideCategory = false,
  freezeCatalog = false,
  boardPath = "/jobs",
  boardIntro = null,
  initialSort = "relevant",
}: {
  initialJobs: Job[];
  filterIndex?: Job[];
  /** The jobs page paints first, then reads the catalog that was prefetched off the click. */
  indexDelivery?: "embedded" | "prefetch";
  indexMode?: BoardIndexMode;
  lockedCategory?: string;
  hideCategory?: boolean;
  freezeCatalog?: boolean;
  boardPath?: string;
  boardIntro?: BoardListIntro | null;
  initialSort?: "newest" | "salary" | "relevant";
  initialLocked?: LockedBoardPreview[];
  initialPremiumEarly?: Record<string, number> | null;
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
}) {
  const router = useRouter();
  const { profile, accessToken, loading: authLoading } = useSupabaseAuth();
  const [jobs, setJobs] = useState<Job[]>(() => initialJobs || []);
  const [sourceJobs, setSourceJobs] = useState<Job[]>(() => initialJobs || []);
  const [lockedJobs] = useState<LockedBoardPreview[]>(() => initialLocked);
  const [companyCount, setCompanyCount] = useState(initialCompanies);
  const [newThisWeek, setNewThisWeek] = useState(initialNewThisWeek);
  const [boardAccess, setBoardAccess] = useState<"guest" | "registered" | "paid">(initialAccess);
  const [boardTotal, setBoardTotal] = useState(initialTotal);
  const [categoryTotals, setCategoryTotals] = useState(initialCategoryTotals);
  const [facets, setFacets] = useState(initialFacets);
  const [catalogSettled, setCatalogSettled] = useState(false);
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
  const filterIndexRef = useRef(filterIndex);
  filterIndexRef.current = filterIndex;
  const seededIndex = indexDelivery === "prefetch" ? (peekBoardIndex()?.index ?? initialJobs) : filterIndex;
  const [roleCatalog, setRoleCatalog] = useState<Job[]>(() => paintBoardCatalog(seededIndex, initialJobs));
  const [indexReady, setIndexReady] = useState(() => indexDelivery !== "prefetch" || peekBoardIndex() != null);
  const descriptionIds = useRef<Set<string>>(new Set());
  const fillCardsRef = useRef<(list: Job[]) => void>(() => {});
  if (catalogRef.current == null) catalogRef.current = paintBoardCatalog(seededIndex, initialJobs);

  const mergeFacets = useCallback((next: BoardFacets) => {
    setFacets(next);
    setCategoryTotals(next.categories);
  }, []);

  const applyCatalog = useCallback((filters: BoardListFilters) => {
    const catalog = catalogRef.current;
    if (!catalog) return false;
    const filtered = matchPublicBoard(catalog, filters, Date.now(), descriptionIds.current);
    const nextFacets = boardFacets(catalog, filters);
    const stats = publicBoardHeaderStats(catalog);
    setJobs(filtered);
    setBoardTotal(filtered.length);
    mergeFacets(nextFacets);
    setCompanyCount(stats.companies);
    setNewThisWeek(stats.newThisWeek);
    return true;
  }, [mergeFacets]);

  useLayoutEffect(() => {
    if ((boardPath || "/jobs") !== "/jobs") return;
    finishJobsNavigation();
  }, [boardPath]);

  useLayoutEffect(() => {
    const apply = () => {
      const params = new URLSearchParams(window.location.search);
      const hasFilter = ["query", "q", "location", "category", "workMode", "salaryMin", "salaryMode", "seniority", "tools", "toolsMatch", "employment", "type", "sort", "tz", "posted", "verified", "saved"].some(
        (key) => (params.get(key) || "").trim(),
      );
      if (!hasFilter && !lockedCategory) return;
      const next = filtersFromSearchParams(params);
      if (lockedCategory) next.category = lockedCategory;
      const key = boardFilterKey(next);
      filtersRef.current = next;
      if (key === loadedKey.current) return;
      loadedKey.current = key;
      const catalog = catalogRef.current;
      if (!catalog || catalog.length === 0) return;
      const filtered = matchPublicBoard(catalog, next, Date.now(), descriptionIds.current);
      setJobs(filtered);
      setBoardTotal(filtered.length);
      const nextFacets = boardFacets(catalog, next);
      setFacets(nextFacets);
      setCategoryTotals(nextFacets.categories);
    };
    apply();
    window.addEventListener("popstate", apply);
    return () => window.removeEventListener("popstate", apply);
  }, [lockedCategory, initialFilterKey]);

  useLayoutEffect(() => {
    const cached = peekBoardCache(initialAccess, `${boardPath}\n${loadedKey.current}`);
    if (!cached) return;
    const filtered = matchPublicBoard(cached.jobs, filtersRef.current);
    if (filtered.length <= jobs.length) return;
    setJobs(filtered);
    setBoardTotal(filtered.length);
  }, [initialAccess, jobs.length, boardPath]);

  useEffect(() => {
    rememberBoardCache({ access: boardAccess, key: `${boardPath}\n${loadedKey.current}`, jobs, total: boardTotal });
  }, [boardAccess, jobs, boardTotal, boardPath]);

  useEffect(() => {
    const loadSaved = async () => {
      if (authLoading || !accessToken) return;
      setCatalogSettled(false);
      try {
        const response = await authFetch("/api/jobs/board-delta", {}, accessToken);
        if (!response.ok) return;
        const data = (await response.json()) as {
          access?: "guest" | "registered" | "paid";
          jobs?: Job[];
          savedJobIds?: string[];
        };
        if (data.access === "registered" || data.access === "paid") setBoardAccess(data.access);
        const extra = Array.isArray(data.jobs) ? data.jobs : [];
        if (!freezeCatalog && extra.length && catalogRef.current) {
          const seen = new Set(catalogRef.current.map((job) => job.id));
          const fresh = extra.filter((job) => {
            if (!job.id || seen.has(job.id)) return false;
            if (lockedCategory && !jobMatchesBoardCategory(job, lockedCategory)) return false;
            return true;
          });
          if (fresh.length) {
            catalogRef.current = [...catalogRef.current, ...fresh];
            setRoleCatalog(catalogRef.current);
            setSourceJobs(catalogRef.current);
            const stats = publicBoardHeaderStats(catalogRef.current);
            setCompanyCount(stats.companies);
            setNewThisWeek(stats.newThisWeek);
            const filters = filtersRef.current;
            const filtered = matchPublicBoard(catalogRef.current, filters, Date.now(), descriptionIds.current);
            setJobs(filtered);
            setBoardTotal(filtered.length);
            const nextFacets = boardFacets(catalogRef.current, filters);
            setFacets(nextFacets);
            setCategoryTotals(nextFacets.categories);
          }
        }
        const serverSaved = Array.isArray(data.savedJobIds) ? data.savedJobIds : [];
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
      } finally {
        setCatalogSettled(true);
      }
    };
    loadSaved();
  }, [accessToken, authLoading, lockedCategory, freezeCatalog, indexReady]);

  useEffect(() => {
    if (authLoading || accessToken) return;
    setCatalogSettled(true);
  }, [accessToken, authLoading]);

  useEffect(() => {
    if (indexDelivery !== "prefetch") return;
    let cancelled = false;
    const arm = (index: Job[]) => {
      if (cancelled) return;
      catalogRef.current = paintBoardCatalog(index, initialJobs);
      setRoleCatalog(catalogRef.current);
      setIndexReady(true);
    };
    const ready = peekBoardIndex();
    if (ready) {
      arm(ready.index);
      return () => {
        cancelled = true;
      };
    }
    void loadBoardIndex().then((payload) => {
      if (cancelled) return;
      if (payload) arm(payload.index);
      else setCatalogSettled(true);
    });
    return () => {
      cancelled = true;
    };
  }, [indexDelivery, initialJobs]);

  useEffect(() => {
    if (authLoading || accessToken) return;
    if (indexDelivery === "prefetch" && !indexReady) return;
    let cancelled = false;
    const apply = () => {
      if (cancelled) return;
      const index = indexDelivery === "prefetch" ? (catalogRef.current ?? initialJobs) : filterIndexRef.current;
      const base = paintBoardCatalog(index, initialJobs);
      catalogRef.current = base;
      const filters = filtersRef.current;
      const openBoard = boardFilterKey(filters) === boardFilterKey(EMPTY_BOARD_FILTERS);
      // The open jobs page already painted its first screen and its counts.
      // Scanning the whole catalog here only repeats that work on the click.
      if (indexDelivery === "prefetch" && openBoard) {
        /* eslint-disable react-hooks/set-state-in-effect */
        setRoleCatalog(base);
        setSourceJobs(base);
        const stats = publicBoardHeaderStats(base);
        setCompanyCount(stats.companies);
        setNewThisWeek(stats.newThisWeek);
        setCatalogSettled(true);
        /* eslint-enable react-hooks/set-state-in-effect */
        return;
      }
      const filtered = matchPublicBoard(base, filters, undefined, descriptionIds.current);
      // Premium rows live only in the signed-in catalog. Sign-out drops them here, before the next paint.
      /* eslint-disable react-hooks/set-state-in-effect */
      setRoleCatalog(base);
      setBoardAccess("guest");
      setSourceJobs(base);
      setJobs(filtered);
      setBoardTotal(filtered.length);
      const nextFacets = boardFacets(base, filters);
      setFacets(nextFacets);
      setCategoryTotals(nextFacets.categories);
      const stats = publicBoardHeaderStats(base);
      setCompanyCount(stats.companies);
      setNewThisWeek(stats.newThisWeek);
      setCatalogSettled(true);
      /* eslint-enable react-hooks/set-state-in-effect */
    };
    // Let the first screen paint before the full catalog is scanned.
    if (indexDelivery === "prefetch") {
      const id = window.setTimeout(apply, 0);
      return () => {
        cancelled = true;
        window.clearTimeout(id);
      };
    }
    apply();
    return () => {
      cancelled = true;
    };
  }, [accessToken, authLoading, initialJobs, indexDelivery, indexReady]);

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

  useEffect(() => {
    if (catalogRef.current) setSourceJobs(catalogRef.current);
  }, []);

  const loadDescriptionMatches = useCallback(async (filters: BoardListFilters, seq: number) => {
    const query = filters.query.trim();
    if (query.length < 2) {
      descriptionIds.current = new Set();
      applyCatalog(filters);
      return;
    }
    try {
      const response = accessToken
        ? await authFetch(`/api/jobs/description-matches?q=${encodeURIComponent(query)}`, {}, accessToken)
        : await fetch(`/api/jobs/description-matches?q=${encodeURIComponent(query)}`);
      if (seq !== requestSeq.current) return;
      const data = (await response.json()) as { ids?: string[] };
      descriptionIds.current = new Set(Array.isArray(data.ids) ? data.ids : []);
      applyCatalog(filters);
      const catalog = catalogRef.current;
      if (catalog) {
        fillCardsRef.current(matchPublicBoard(catalog, filters, Date.now(), descriptionIds.current).slice(0, 40));
      }
    } catch {
      // The title and company match is already on screen.
    }
  }, [accessToken, applyCatalog]);

  const fillVisibleCards = useCallback(async (list: Job[]) => {
    if (indexMode !== "filter" || !catalogRef.current) return;
    const missing = list.filter((job) => !Object.prototype.hasOwnProperty.call(job, "logo")).map((job) => job.id).slice(0, 40);
    if (missing.length === 0) return;
    const path = `/api/jobs/cards?ids=${missing.map((id) => encodeURIComponent(id)).join(",")}`;
    try {
      const response = accessToken ? await authFetch(path, {}, accessToken) : await fetch(path);
      if (!response.ok || !catalogRef.current) return;
      const data = (await response.json()) as { jobs?: Job[] };
      const cards = Array.isArray(data.jobs) ? data.jobs : [];
      if (cards.length === 0) return;
      const byId = new Map(cards.map((job) => [job.id, job]));
      catalogRef.current = catalogRef.current.map((job) => byId.get(job.id) || job);
      setSourceJobs(catalogRef.current);
      applyCatalog(filtersRef.current);
    } catch {
      // The filter result is already visible from the index.
    }
  }, [accessToken, applyCatalog, indexMode]);

  useEffect(() => {
    fillCardsRef.current = (list) => {
      void fillVisibleCards(list);
    };
  }, [fillVisibleCards]);

  useEffect(() => {
    let place: ReturnType<typeof readJobsReturnPlace> = null;
    try {
      place = readJobsReturnPlace(window.sessionStorage.getItem(JOBS_RETURN_KEY));
    } catch {
      place = null;
    }
    const catalog = catalogRef.current;
    if (!place || !catalog || place.loadedCount <= initialJobs.length) return;
    const filtered = matchPublicBoard(catalog, filtersRef.current, Date.now(), descriptionIds.current);
    setJobs(filtered.slice(0, place.loadedCount));
    setBoardTotal(filtered.length);
  }, [initialJobs.length]);

  const showMore = async (until: number) => {
    if (jobs.length >= until) return;
    const catalog = catalogRef.current;
    if (!catalog || catalog.length === 0) return;
    const filtered = matchPublicBoard(catalog, filtersRef.current, Date.now(), descriptionIds.current);
    const next = filtered.slice(0, Math.max(until, jobs.length));
    if (next.length <= jobs.length) return;
    setJobs(next);
    setBoardTotal(filtered.length);
    void fillVisibleCards(next.slice(jobs.length));
  };

  const onBoardQuery = useCallback((filters: BoardListFilters) => {
    const withSaved = { ...filters, savedIds: filters.saved ? savedJobIds : [] };
    const key = boardFilterKey(withSaved);
    filtersRef.current = withSaved;
    if (key === loadedKey.current) {
      // The address was already painted. A role phrase still needs description matches.
      if (withSaved.query.trim().length >= 2 && descriptionIds.current.size === 0) {
        void loadDescriptionMatches(withSaved, ++requestSeq.current);
      }
      return;
    }
    loadedKey.current = key;
    if (!withSaved.query.trim()) descriptionIds.current = new Set();
    applyCatalog(withSaved);
    const seq = ++requestSeq.current;
    if (withSaved.query.trim().length >= 2) {
      void loadDescriptionMatches(withSaved, seq);
      return;
    }
    const catalog = catalogRef.current;
    if (!catalog) return;
    const filtered = matchPublicBoard(catalog, withSaved, Date.now(), descriptionIds.current);
    void fillVisibleCards(filtered.slice(0, 40));
  }, [applyCatalog, fillVisibleCards, loadDescriptionMatches, savedJobIds]);

  const handleToggleBookmark = (jobId: string) => {
    if (!accessToken) {
      try {
        sessionStorage.setItem(PENDING_SAVE_KEY, jobId);
      } catch {
        // ignore
      }
      router.push(`/auth?from=${encodeURIComponent(boardPath || "/jobs")}`);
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
      <Suspense fallback={null}>
        <AlertNewRoles kind="jobs" />
      </Suspense>
      <FindJobs
        jobs={jobs}
        initialQuery={initialQuery}
        initialLocationQuery={initialLocation}
        initialCategory={initialCategory}
        user={user}
        boardAccess={boardAccess}
        boardTotal={boardTotal}
        lockedJobs={lockedJobs}
        premiumEarly={initialPremiumEarly}
        companyCount={companyCount}
        newThisWeek={newThisWeek}
        categoryTotals={categoryTotals}
        serverFacets={facets}
        canLoadMore={typeof boardTotal === "number" && jobs.length < boardTotal}
        loadingMore={false}
        onShowMore={showMore}
        onToggleBookmark={handleToggleBookmark}
        serverFiltered
        suggestionJobs={sourceJobs}
        onBoardQuery={onBoardQuery}
        roleCatalog={roleCatalog}
        lockedCategory={lockedCategory}
        hideCategory={hideCategory}
        boardPath={boardPath}
        boardIntro={boardIntro}
        initialSort={initialSort}
        catalogSettled={catalogSettled}
      />
    </JobsFacetsSinkProvider>
  );
}

