"use client";


import React, { startTransition, useState, useMemo, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Job, UserSession } from '../types';
import { createCompanySlug, createJobSlug } from '../lib/jobs';
import { CATEGORY_HUBS, boardCategoryLabel, boardCategorySlugs, getCategoryHub, jobMatchesBoardCategory, jobMatchesHub, normalizeBoardCategory } from '../lib/categories';
import { isListedOnNicheJob } from '../lib/nicheScope';
import { useSupabaseAuth } from "./Providers";
import SignupPromptSeed from "./SignupPromptSeed";
import { useSignupPrompt } from "./SignupPromptProvider";
import { signupPromptEntry, signupPromptFromPath, signupPromptWithFilters } from "../lib/signupPrompt";
import { authFetch } from "../lib/authFetch";
import HomePreviewCard from "./HomePreviewCard";
import JobDetailPanel from "./JobDetailPanel";
import { openCandidateApply } from "../lib/candidateApply";
import { inferWorkMode } from "../lib/workMode";
import FeaturedBoardZone from "./FeaturedBoardZone";
import CompactBoardFilters, { type CompactFilterValue } from "./CompactBoardFilters";
import SearchTabsBar from "./SearchTabsBar";
import { useJobsSearchTabs } from "./useJobsSearchTabs";
import { isPaidFeaturedListing, sortFeaturedJobs } from "../lib/featuredListing";
import type { BoardFacets, BoardListFilters, BoardToolsMatch, BoardWorkMode } from "../lib/boardListQuery";
import { BOARD_OR_SPLIT, jobHasSelectedTools, jobListsAnySelectedTool, jobMatchesBoardPlaces, jobMatchesEmployment, normalizeBoardWorkMode, normalizeEmploymentList, preserveBoardCategoryOr, salaryMeetsMinimum, salaryModeLabel, visibleBoardQuery } from "../lib/boardListQuery";
import { compassCompanyCallsLine, parseCompassAnswers } from "../lib/compass";
import { readStoredCompassAnswers } from "../lib/compassStore";
import { boardFacets, filterAndSortBoard } from "../lib/boardListQuery";
import {
  emptyExperienceCounts,
  experienceLevelOf,
  EXPERIENCE_LABEL,
  EXPERIENCE_LEVELS,
  type ExperienceFilter,
} from "../lib/experienceLevel";
import { spreadCompanies } from "../lib/companySpread";
import { displayJobTitle } from "../lib/displayTitle";
import { relevanceLead, shownPostedAtMs } from "../lib/listingWindow";
import { jobMatchesLocationQuery, locationFacet, locationLabelsForJobs, locationSelectionLabel, workModeFromPlaceLabel } from "../lib/locationFilter";
import { boardCap, boardHiddenNote, boardHiddenSentences, tierForPublicList, type BoardTier, type LockedBoardPreview } from "../lib/boardAccess";
import { JOBS_RETURN_KEY, jobIdToRestore, jobRestoreAction, rememberJobsReturn, returnPlaceForJob, type JobsReturnPlace } from "../lib/jobsReturn";
import { BOARD_JOB_CLOSE_EVENT, BOARD_JOB_EVENT } from "../lib/boardJobOpen";
import { trackFunnel, trackFunnelOnce } from "../lib/funnelTrack";

function rolePageHref(job: Job) {
  return `/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`;
}

function boardQueryMatches(job: Job, query: string) {
  const parts = query
    .split(BOARD_OR_SPLIT)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (!parts.length) return true;
  const hay = `${job.title} ${job.company} ${(job.tags || []).join(" ")} ${(job.tools || []).join(" ")} ${job.keywords || ""}`.toLowerCase();
  return parts.some((part) => part.split(/\s+/).every((token) => hay.includes(token)));
}

function boardWorkMatches(job: Job, mode: BoardWorkMode) {
  if (mode === "All") return true;
  const current = inferWorkMode(job);
  if (mode === "Remote,Hybrid") return current === "Remote" || current === "Hybrid";
  return current === mode;
}

export type BoardListIntro = {
  actionHref: string;
  actionLabel: string;
  actionTone: "light" | "solid";
};

interface FindJobsProps {
  jobs: Job[];
  onSelectJob?: (job: Job) => void;
  onSelectCompany?: (companyName: string) => void;
  initialQuery?: string;
  initialLocationQuery?: string;
  initialCategory?: string;
  user?: UserSession | null;
  boardIntro?: BoardListIntro | null;
  boardAccess?: "guest" | "registered" | "paid";
  boardTotal?: number | null;
  lockedJobs?: LockedBoardPreview[];
  premiumEarly?: Record<string, number> | null;
  companyCount?: number;
  newThisWeek?: number;
  categoryTotals?: Record<string, number>;
  serverFacets?: BoardFacets | null;
  canLoadMore?: boolean;
  loadingMore?: boolean;
  onShowMore?: (until: number) => Promise<void> | void;
  onToggleBookmark: (jobId: string) => void;
  serverFiltered?: boolean;
  suggestionJobs?: Job[];
  onBoardQuery?: (filters: BoardListFilters) => void;
  roleCatalog?: Job[];
  lockedCategory?: string;
  hideCategory?: boolean;
  boardPath?: string;
  catalogSettled?: boolean;
  initialSort?: SortOption;
}

const JOBS_PER_PAGE = 40;

const SENIORITY_OPTIONS = ["any", ...EXPERIENCE_LEVELS] as const;
const TZ_OPTIONS = ["any", "eu", "us"] as const;

type SortOption = "newest" | "salary" | "relevant";
type SeniorityOption = ExperienceFilter;

const isSeniorityOption = (value: string): value is SeniorityOption =>
  (SENIORITY_OPTIONS as readonly string[]).includes(value);
type TzOption = (typeof TZ_OPTIONS)[number];

type PanelFilterSnapshot = {
  location: string;
  category: string;
  workMode: BoardWorkMode;
  salaryMin: number;
  salaryMax: number;
  salaryMode: "floor" | "reaches";
  tools: string[];
  seniority: SeniorityOption;
};

const emptyPanelFilters = (): PanelFilterSnapshot => ({
  location: "",
  category: "All Roles",
  workMode: "All",
  salaryMin: 0,
  salaryMax: 0,
  salaryMode: "floor",
  tools: [],
  seniority: "any",
});

const parseNumberParam = (value: string | null, fallback: number) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const parseCsvParam = (value: string | null) => {
  if (!value) return [];
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
};

const inferTimezoneBucket = (job: Job): Exclude<TzOption, "any"> | "unknown" => {
  const text = `${job.location || ""} ${job.remotePolicy || ""} ${(job.description || "").slice(0, 1200)}`.toLowerCase();
  const euHints = ["europe", "emea", "eu ", "uk", "gmt", "cet", "cest", "eet", "bst", "london", "berlin", "paris", "amsterdam", "dublin"];
  const usHints = ["united states", "usa", "us ", "america", "est", "edt", "pst", "pdt", "cst", "cdt", "mst", "mdt", " et", " pt", "nyc", "san francisco"];
  if (euHints.some((h) => text.includes(h))) return "eu";
  if (usHints.some((h) => text.includes(h))) return "us";
  return "unknown";
};

const getToolSignals = (job: Job) => {
  const raw = [...(job.tools || []), ...(job.tags || [])].filter(Boolean);
  const normalized = raw.map((v) => v.toLowerCase());
  return new Set(normalized);
};

/** Place counts ignore the selected place. Other filters change them, so those still scan the catalog. */
function serverPlaceMenuIsCurrent(filters: BoardListFilters, facets: BoardFacets, catalogLength: number, catalogComplete: boolean) {
  const narrowed =
    Boolean(filters.query.trim()) ||
    (Boolean(filters.category) && filters.category !== "All Roles") ||
    filters.workMode !== "All" ||
    filters.type !== "All" ||
    (filters.employment?.length || 0) > 0 ||
    filters.salaryMin > 0 ||
    filters.salaryMax > 0 ||
    filters.tools.length > 0 ||
    filters.tz !== "any" ||
    filters.seniority !== "any" ||
    filters.posted !== "any" ||
    filters.verified ||
    filters.saved;
  if (narrowed) return false;
  if (catalogComplete && catalogLength !== facets.locationTotal) return false;
  return true;
}

const FindJobs: React.FC<FindJobsProps> = ({
  jobs,
  onSelectJob,
  onSelectCompany,
  initialQuery = '',
  initialLocationQuery = '',
  initialCategory = 'All Roles',
  user,
  boardIntro = null,
  boardAccess,
  boardTotal,
  lockedJobs = [],
  premiumEarly: _premiumEarly = null,
  companyCount = 0,
  newThisWeek = 0,
  categoryTotals,
  serverFacets = null,
  canLoadMore = false,
  loadingMore = false,
  onShowMore,
  onToggleBookmark,
  serverFiltered = false,
  suggestionJobs,
  onBoardQuery,
  roleCatalog = [],
  lockedCategory = "",
  hideCategory = false,
  boardPath = "/jobs",
  catalogSettled = false,
  initialSort = "relevant",
}) => {
  const router = useRouter();
  const { accessToken, profile, user: authUser, loading: authLoading } = useSupabaseAuth();
  const { openPrompt } = useSignupPrompt();
  useEffect(() => {
    const read = () => {
      try {
        setCompassRaw(readStoredCompassAnswers() || "");
      } catch {
        setCompassRaw("");
      }
      setPageTab(new URLSearchParams(window.location.search).get("tab"));
    };
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, []);
  const advancedOk = true;
  const searchCap = boardAccess ? boardCap(boardAccess) : null;
  const goCompany = (companyName: string) => {
    const href = `/companies/${createCompanySlug({ name: companyName })}`;
    if (typeof window !== "undefined" && window.location.hostname === "careerspal.com") {
      window.location.assign(`https://www.careerspal.com${href}`);
      return;
    }
    router.push(href);
  };
  const [query, setQuery] = useState(initialQuery);
  const [compassRaw, setCompassRaw] = useState("");
  const [pageTab, setPageTab] = useState<string | null>(null);
  const [locationQuery, setLocationQuery] = useState(initialLocationQuery);
  const [category, setCategory] = useState(lockedCategory || initialCategory);
  const [workMode, setWorkMode] = useState<BoardWorkMode>('All');
  const [employmentType, setEmploymentType] = useState<'All' | Job['type']>('All');
  const [employment, setEmployment] = useState<string[]>([]);
  const [toolsMatch, setToolsMatch] = useState<BoardToolsMatch>("all");
  const [sortBy, setSortBy] = useState<SortOption>(initialSort);
  const [salaryMin, setSalaryMin] = useState(0);
  const [salaryMax, setSalaryMax] = useState(0);
  const [salaryMode, setSalaryMode] = useState<"floor" | "reaches">("floor");
  const [selectedTools, setSelectedTools] = useState<string[]>([]);
  const [timezone, setTimezone] = useState<TzOption>("any");
  const [seniority, setSeniority] = useState<SeniorityOption>("any");
  const [posted, setPosted] = useState<CompactFilterValue["posted"]>("any");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filterFrame, setFilterFrame] = useState<{ top: number; height: number } | null>(null);
  const [showMobileFilterBar, setShowMobileFilterBar] = useState(false);
  const [openWwrDropdown, setOpenWwrDropdown] = useState<null | "category" | "salary" | "skills" | "country" | "work" | "seniority">(null);
  const [wwrSkillQuery, setWwrSkillQuery] = useState("");
  const [wwrLocationQuery, setWwrLocationQuery] = useState("");
  const [showTitleSuggestions, setShowTitleSuggestions] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [unavailableJobId, setUnavailableJobId] = useState<string | null>(null);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);
  const [urlUpdateTick, setUrlUpdateTick] = useState(0);
  const initialJobIdRef = useRef<string | null>(null);
  const restoredJobIdRef = useRef<string | null>(null);
  const loadRequestRef = useRef(0);
  const restoredByScrollRef = useRef(false);
  const pauseLoadRef = useRef(false);
  const returnPlaceRef = useRef<JobsReturnPlace | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const boardPrompt = useMemo(() => {
    const base = signupPromptFromPath(boardPath || "/jobs") || signupPromptEntry({ source: "jobs" });
    return signupPromptWithFilters(base, {
      query,
      location: locationQuery,
      category: lockedCategory || category,
      workMode,
      seniority,
      salaryMin,
    });
  }, [boardPath, category, locationQuery, lockedCategory, query, salaryMin, seniority, workMode]);
  const suppressUrlUpdateRef = useRef(false);
  const phoneJobHistoryRef = useRef(false);
  const closeJobInfoRef = useRef(() => {});
  const skipJobHistoryWriteRef = useRef(false);
  const pendingUrlUpdateRef = useRef(false);
  const titleRef = useRef<HTMLDivElement>(null);
  const filterScrollRef = useRef<HTMLDivElement>(null);
  const showAllLock = useRef(false);
  const [showFilterTopShadow, setShowFilterTopShadow] = useState(false);
  const [showFilterBottomShadow, setShowFilterBottomShadow] = useState(false);
  const [panelReady, setPanelReady] = useState(false);
  const [appliedPanel, setAppliedPanel] = useState<PanelFilterSnapshot>(() => ({
    ...emptyPanelFilters(),
    location: initialLocationQuery.trim(),
    category: lockedCategory || initialCategory || "All Roles",
  }));
  const [applyingPanel, setApplyingPanel] = useState(false);
  
  // Pagination State
  const [visibleCount, setVisibleCount] = useState(JOBS_PER_PAGE);
  const [featuredOpen, setFeaturedOpen] = useState(false);

  useEffect(() => {
    if (!isFilterOpen || typeof window === "undefined") return;
    const openedHeight = window.visualViewport?.height ?? window.innerHeight;
    const fit = () => {
      const viewport = window.visualViewport;
      const height = viewport?.height ?? window.innerHeight;
      // The keyboard shrinks the visible area. Following that crush makes the whole dialog jump.
      if (height < openedHeight - 80) return;
      setFilterFrame({
        top: viewport?.offsetTop ?? 0,
        height,
      });
    };
    const y = window.scrollY;
    const body = document.body;
    body.style.position = "fixed";
    body.style.top = `-${y}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    fit();
    window.visualViewport?.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("scroll", fit);
    return () => {
      window.visualViewport?.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("scroll", fit);
      body.style.position = "";
      body.style.top = "";
      body.style.left = "";
      body.style.right = "";
      body.style.width = "";
      setFilterFrame(null);
      window.scrollTo(0, y);
    };
  }, [isFilterOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const update = () => {
      const phone = window.matchMedia("(max-width: 1023px)").matches;
      setShowMobileFilterBar(phone && window.scrollY > 240 && !isFilterOpen);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [isFilterOpen]);

  const workModes: Array<'All' | 'Remote' | 'Hybrid'> = ['All', 'Remote', 'Hybrid'];
  const employmentTypes: Array<'All' | Job['type']> = ['All', 'Full-time', 'Contract', 'Part-time', 'Freelance', 'Internship', 'Temporary'];
  const salaryFloors = [
    { label: 'Any', value: 0 },
    { label: '$60k+', value: 60000 },
    { label: '$80k+', value: 80000 },
    { label: '$100k+', value: 100000 },
    { label: '$120k+', value: 120000 },
  ];

  const seenQuery = useRef(initialQuery);
  useEffect(() => {
    if (seenQuery.current === initialQuery) return;
    seenQuery.current = initialQuery;
    setQuery(initialQuery);
  }, [initialQuery]);

  const seenLocation = useRef(initialLocationQuery);
  useEffect(() => {
    if (seenLocation.current === initialLocationQuery) return;
    seenLocation.current = initialLocationQuery;
    const moved = workModeFromPlaceLabel(initialLocationQuery);
    if (moved === "Remote" || moved === "Hybrid") setWorkMode(moved);
    if (moved) {
      setLocationQuery("");
      return;
    }
    setLocationQuery(initialLocationQuery);
  }, [initialLocationQuery]);

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlQuery = params.get("query");
    const urlLocation = params.get("location");
    const urlCategory = params.get("category");
    const urlWorkMode = params.get("workMode");
    const urlType = params.get("type");
    const urlSort = params.get("sort");
    const urlSalaryMin = params.get("salaryMin");
    const urlSalaryMax = params.get("salaryMax");
    const urlTools = params.get("tools");
    const urlTz = params.get("tz");
    const urlSeniority = params.get("seniority");
    const urlPosted = params.get("posted");
    const urlVerified = params.get("verified");
    const urlSaved = params.get("saved");
    const urlJobId = params.get("jobId");

    if (typeof urlQuery === "string" && urlQuery !== query) setQuery(urlQuery);
    const movedPlace = typeof urlLocation === "string" ? workModeFromPlaceLabel(urlLocation) : null;
    if (movedPlace) {
      setLocationQuery("");
      if (!urlWorkMode && (movedPlace === "Remote" || movedPlace === "Hybrid")) setWorkMode(movedPlace);
    } else if (typeof urlLocation === "string" && urlLocation !== locationQuery) {
      setLocationQuery(urlLocation);
    }
    if (lockedCategory) setCategory(lockedCategory);
    else if (urlCategory) setCategory(normalizeBoardCategory(urlCategory));
    const parsedWork = normalizeBoardWorkMode(urlWorkMode);
    if (parsedWork !== "All") setWorkMode(parsedWork);
    if (urlType && employmentTypes.includes(urlType as any)) setEmploymentType(urlType as any);
    setEmployment(normalizeEmploymentList(params.get("employment") || ""));
    setToolsMatch(params.get("toolsMatch") === "any" ? "any" : "all");
    if (urlSort && (urlSort === "newest" || urlSort === "salary" || urlSort === "relevant")) setSortBy(urlSort);
    setSalaryMin(Math.max(0, parseNumberParam(urlSalaryMin, 0)));
    setSalaryMax(Math.max(0, parseNumberParam(urlSalaryMax, 0)));
    setSalaryMode(params.get("salaryMode") === "reaches" ? "reaches" : "floor");
    setSelectedTools(parseCsvParam(urlTools).slice(0, 8));
    if (urlTz && (urlTz === "any" || urlTz === "eu" || urlTz === "us")) setTimezone(urlTz);
    if (urlSeniority && isSeniorityOption(urlSeniority)) setSeniority(urlSeniority);
    if (urlPosted === "1" || urlPosted === "3" || urlPosted === "7") setPosted(urlPosted);
    setVerifiedOnly(urlVerified === "1");
    setShowSavedOnly(urlSaved === "1");
    let storedReturn: string | null = null;
    try {
      storedReturn = window.sessionStorage.getItem(JOBS_RETURN_KEY);
    } catch {
      storedReturn = null;
    }
    const place = returnPlaceForJob(urlJobId, storedReturn);
    returnPlaceRef.current = place;
    const restoreId = jobIdToRestore(urlJobId, storedReturn);
    if (restoreId) initialJobIdRef.current = restoreId;
    if (place && place.visibleCount > JOBS_PER_PAGE) setVisibleCount(place.visibleCount);

    const panelLocation = movedPlace ? "" : typeof urlLocation === "string" ? urlLocation : "";
    const panelCategory = lockedCategory
      ? lockedCategory
      : urlCategory
        ? normalizeBoardCategory(urlCategory)
        : "All Roles";
    const parsedPanelWork = normalizeBoardWorkMode(urlWorkMode);
    const panelWork =
      parsedPanelWork !== "All"
        ? parsedPanelWork
        : movedPlace === "Remote" || movedPlace === "Hybrid"
          ? movedPlace
          : "All";
    const panelSeniority =
      urlSeniority && isSeniorityOption(urlSeniority) ? urlSeniority : "any";
    setAppliedPanel({
      location: panelLocation,
      category: panelCategory,
      workMode: panelWork,
      salaryMin: Math.max(0, parseNumberParam(urlSalaryMin, 0)),
      salaryMax: Math.max(0, parseNumberParam(urlSalaryMax, 0)),
      salaryMode: params.get("salaryMode") === "reaches" ? "reaches" : "floor",
      tools: parseCsvParam(urlTools).slice(0, 8),
      seniority: panelSeniority,
    });

    setPanelReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.sessionStorage.getItem(JOBS_RETURN_KEY);
    } catch {
      stored = null;
    }
    const params = new URLSearchParams(window.location.search);
    const urlJobId = params.get("jobId");
    const place = returnPlaceForJob(urlJobId, stored);
    const restoreId = jobIdToRestore(urlJobId, stored);
    if (restoreId) initialJobIdRef.current = restoreId;
    if (!place) {
      returnPlaceRef.current = null;
      document.documentElement.classList.remove("cp-restore-jobs");
      return;
    }
    document.documentElement.classList.add("cp-restore-jobs");
    returnPlaceRef.current = place;
    if (place.visibleCount > JOBS_PER_PAGE) {
      setVisibleCount((current) => Math.max(current, place.visibleCount));
    }
  }, []);

  useLayoutEffect(() => {
    const place = returnPlaceRef.current;
    if (!place || place.scrollY <= 0) return;
    if (place.visibleCount > visibleCount) return;
    const jobId = initialJobIdRef.current || place.jobId;
    if (jobId && !rowRefs.current[jobId]) return;
    if (place.scrollY > window.innerHeight && document.documentElement.scrollHeight < place.scrollY + 200) return;
    const top = place.scrollY;
    window.scrollTo({ top, left: 0, behavior: "instant" });
    if (Math.abs(window.scrollY - top) > 80) return;
    restoredByScrollRef.current = true;
    pauseLoadRef.current = true;
    returnPlaceRef.current = null;
    document.documentElement.classList.remove("cp-restore-jobs");
    try {
      window.sessionStorage.removeItem(JOBS_RETURN_KEY);
    } catch {
      // the address still has the job id
    }
  }, [jobs, visibleCount]);

  useEffect(() => {
    const timer = window.setTimeout(() => document.documentElement.classList.remove("cp-restore-jobs"), 200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const reset = () => {
      window.scrollTo({ left: 0, top: window.scrollY });
      document.documentElement.scrollLeft = 0;
    };
    reset();
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const boardSearchParams = () => {
    const params = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
    const setOrDelete = (key: string, value: string | null) => {
      if (value && value.trim()) params.set(key, value);
      else params.delete(key);
    };
    const panel = serverFiltered ? appliedPanel : null;
    const urlLocation = panel ? panel.location : locationQuery;
    const urlCategory = panel ? panel.category : category;
    const urlWorkMode = panel ? panel.workMode : workMode;
    const urlSalaryMin = panel ? panel.salaryMin : salaryMin;
    const urlSalaryMax = panel ? panel.salaryMax : salaryMax;
    const urlSalaryMode = panel ? panel.salaryMode : salaryMode;
    const urlTools = panel ? panel.tools : selectedTools;
    const urlSeniority = panel ? panel.seniority : seniority;
    setOrDelete("query", query.trim() || null);
    setOrDelete("location", urlLocation.trim() || null);
    if (lockedCategory) params.delete("category");
    else setOrDelete("category", urlCategory !== "All Roles" ? urlCategory : null);
    setOrDelete("workMode", urlWorkMode !== "All" ? urlWorkMode : null);
    setOrDelete("type", employmentType !== "All" ? employmentType : null);
    setOrDelete("employment", employmentType === "All" && employment.length ? employment.join(",") : null);
    setOrDelete("toolsMatch", toolsMatch === "any" ? "any" : null);
    setOrDelete("sort", sortBy !== "relevant" ? sortBy : null);
    setOrDelete("salaryMin", urlSalaryMin > 0 ? String(urlSalaryMin) : null);
    setOrDelete("salaryMode", urlSalaryMin > 0 ? urlSalaryMode : null);
    setOrDelete("salaryMax", urlSalaryMax > 0 ? String(urlSalaryMax) : null);
    setOrDelete("tools", urlTools.length > 0 ? urlTools.join(",") : null);
    setOrDelete("tz", timezone !== "any" ? timezone : null);
    setOrDelete("seniority", urlSeniority !== "any" ? urlSeniority : null);
    setOrDelete("posted", posted !== "any" ? posted : null);
    setOrDelete("verified", verifiedOnly ? "1" : null);
    setOrDelete("saved", showSavedOnly ? "1" : null);
    const activeJobId = detailOpen ? (selectedJobId || initialJobIdRef.current) : selectedJobId ? null : initialJobIdRef.current;
    setOrDelete("jobId", activeJobId);
    return params;
  };

  const rememberBoardPlace = () => {
    const jobId = (selectedJobId || initialJobIdRef.current || "").trim();
    if (!jobId || typeof window === "undefined") return;
    const params = boardSearchParams();
    params.set("jobId", jobId);
    rememberJobsReturn({
      jobId,
      scrollY: window.scrollY,
      visibleCount,
      loadedCount: jobs.length,
      search: params.toString(),
    });
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!panelReady) return;
    if (skipJobHistoryWriteRef.current) {
      skipJobHistoryWriteRef.current = false;
      return;
    }
    if (suppressUrlUpdateRef.current) {
      pendingUrlUpdateRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      const hadJobId = new URLSearchParams(window.location.search).get("jobId");
      const params = boardSearchParams();
      const activeJobId = params.get("jobId");
      const qs = params.toString();
      const path = boardPath || "/jobs";
      const nextUrl = qs ? `${path}?${qs}` : path;
      const here = `${window.location.pathname}${window.location.search}`;
      if (here === nextUrl) return;
      // Avoid Next.js navigation on every keystroke (it can steal focus from inputs).
      // Still keeps a shareable URL for the current filter state.
      const phone = window.matchMedia("(max-width: 1023px)").matches;
      try {
        if (phone && activeJobId && !hadJobId) {
          window.history.pushState({ cpJobInfo: true }, "", nextUrl);
          phoneJobHistoryRef.current = true;
          return;
        }
        window.history.replaceState(null, "", nextUrl);
      } catch {
        router.replace(nextUrl, { scroll: false });
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    query,
    locationQuery,
    category,
    workMode,
    employmentType,
    employment,
    toolsMatch,
    sortBy,
    salaryMin,
    salaryMax,
    salaryMode,
    selectedTools,
    timezone,
    seniority,
    posted,
    verifiedOnly,
    showSavedOnly,
    selectedJobId,
    detailOpen,
    expandedJobId,
    isDesktop,
    urlUpdateTick,
    router,
    serverFiltered,
    appliedPanel,
    panelReady,
    lockedCategory,
    boardPath,
  ]);

  const listPanel = serverFiltered ? appliedPanel : null;
  const listCategory = listPanel?.category ?? category;
  const listLocation = listPanel?.location ?? locationQuery;
  const listWorkMode = listPanel?.workMode ?? workMode;
  const listSalaryMin = listPanel?.salaryMin ?? salaryMin;
  const listSalaryMax = listPanel?.salaryMax ?? salaryMax;
  const listTools = listPanel?.tools ?? selectedTools;
  const listSeniority = listPanel?.seniority ?? seniority;

  const filtersNarrow =
    listCategory !== "All Roles" ||
    query.trim() !== "" ||
    listLocation.trim() !== "" ||
    listWorkMode !== "All" ||
    employmentType !== "All" ||
    employment.length > 0 ||
    listSalaryMin > 0 ||
    listSalaryMax > 0 ||
    listTools.length > 0 ||
    timezone !== "any" ||
    listSeniority !== "any" ||
    verifiedOnly ||
    showSavedOnly;

  // The server already matched the whole board. This list grows as the reader moves down.
  useEffect(() => {
    if (returnPlaceRef.current || restoredByScrollRef.current || initialJobIdRef.current || restoredJobIdRef.current) return;
    setExpandedJobId(null);
    if (serverFiltered || !filtersNarrow) setVisibleCount(JOBS_PER_PAGE);
  }, [
    filtersNarrow,
    query,
    listLocation,
    listCategory,
    sortBy,
    listWorkMode,
    employmentType,
    employment,
    listSalaryMin,
    listSalaryMax,
    listTools,
    timezone,
    listSeniority,
    verifiedOnly,
    showSavedOnly,
    serverFiltered,
  ]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    try {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    } catch {
      // Safari fallback
      mq.addListener(update);
      return () => mq.removeListener(update);
    }
  }, []);

  // Copy the open role across the desktop/mobile breakpoint only.
  // Doing it on every expanded change pinned a closed mobile card back open.
  const wasDesktopRef = useRef(isDesktop);
  useEffect(() => {
    if (wasDesktopRef.current === isDesktop) return;
    wasDesktopRef.current = isDesktop;
    if (isDesktop) {
      if (expandedJobId) setSelectedJobId(expandedJobId);
      return;
    }
    if (selectedJobId) setExpandedJobId(selectedJobId);
  }, [isDesktop, expandedJobId, selectedJobId]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (titleRef.current && !titleRef.current.contains(target)) {
        setShowTitleSuggestions(false);
      }
      const el = target instanceof Element ? target.closest("[data-wwr-filter]") : null;
      if (!el) setOpenWwrDropdown(null);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenWwrDropdown(null);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  useEffect(() => {
    const target = filterScrollRef.current;
    if (!target) return;

    const updateShadows = () => {
      const { scrollTop, clientHeight, scrollHeight } = target;
      setShowFilterTopShadow(scrollTop > 4);
      setShowFilterBottomShadow(scrollTop + clientHeight < scrollHeight - 4);
    };

    updateShadows();
    target.addEventListener('scroll', updateShadows);
    window.addEventListener('resize', updateShadows);

    return () => {
      target.removeEventListener('scroll', updateShadows);
      window.removeEventListener('resize', updateShadows);
    };
  }, []);

  const parseSalaryRange = (salary: string) => {
    if (/\b(?:sgd|hkd|inr|eur|gbp|cad|aud|nzd|chf|jpy|sek|nok|dkk|pln|czk)\b|€|£|ca\$|a\$/i.test(salary) && !/\busd\b|us\$/i.test(salary)) {
      return { min: 0, max: 0 };
    }
    const normalized = salary.toLowerCase().replace(/,/g, '');
    const isHourly =
      normalized.includes('/hr') || normalized.includes('per hour') || normalized.includes('hour');
    const matches = [...normalized.matchAll(/\$?\s?(\d+(?:\.\d+)?)(k)?/g)];
    const values = matches
      .map((match) => {
        const raw = parseFloat(match[1]);
        if (Number.isNaN(raw)) return null;
        const isThousands = Boolean(match[2]) || normalized.includes('k');
        return isThousands ? raw * 1000 : raw;
      })
      .filter((value): value is number => value !== null);
    if (values.length === 0) return { min: 0, max: 0 };
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (isHourly) {
      min *= 2080;
      max *= 2080;
    }
    return { min, max };
  };

  const getSalaryValue = (salary: string) => parseSalaryRange(salary).max;
  const formatSalaryFloor = (value: number) => {
    if (!value) return 'Any';
    return `$${Math.round(value / 1000)}k+`;
  };

  // Helper to determine salary competitiveness
  const getSalaryLevel = (salary: string) => {
    const val = getSalaryValue(salary);
    if (val > 140000) return { label: 'Top 5%', color: 'bg-emerald-500', width: '95%' };
    if (val > 110000) return { label: 'High', color: 'bg-indigo-500', width: '75%' };
    if (val > 80000) return { label: 'Market', color: 'bg-teal-500', width: '50%' };
    return { label: 'Entry', color: 'bg-slate-300', width: '30%' };
  };

  const loadedCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = { "All Roles": jobs.length };
    CATEGORY_HUBS.forEach((hub) => {
      counts[hub.slug] = jobs.filter((j) => jobMatchesHub(j, hub)).length;
    });
    return counts;
  }, [jobs]);
  const listComplete = typeof boardTotal !== "number" || jobs.length >= boardTotal;
  const categoryCounts = listComplete || !categoryTotals ? loadedCategoryCounts : categoryTotals;
  const lockedCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    CATEGORY_HUBS.forEach((hub) => {
      counts[hub.slug] = lockedJobs.filter((job) => jobMatchesHub(job, hub)).length;
    });
    return counts;
  }, [lockedJobs]);

  const typeCounts = useMemo(() => {
    return jobs.reduce<Record<string, number>>((acc, job) => {
      acc[job.type] = (acc[job.type] || 0) + 1;
      return acc;
    }, {});
  }, [jobs]);

  const savedIds = useMemo(() => new Set(user?.savedJobIds || []), [user?.savedJobIds]);
  const savedCount = savedIds.size;

  const panelDraftDirty = useMemo(() => {
    if (!serverFiltered) return false;
    return (
      appliedPanel.location !== locationQuery.trim() ||
      appliedPanel.category !== category ||
      appliedPanel.workMode !== workMode ||
      appliedPanel.salaryMin !== salaryMin ||
      appliedPanel.salaryMax !== salaryMax ||
      appliedPanel.seniority !== seniority ||
      [...appliedPanel.tools].sort().join("\0") !== [...selectedTools].sort().join("\0")
    );
  }, [
    serverFiltered,
    appliedPanel,
    locationQuery,
    category,
    workMode,
    salaryMin,
    salaryMax,
    seniority,
    selectedTools,
  ]);

  const draftBoardFilters = useMemo<BoardListFilters>(
    () => ({
      query,
      location: locationQuery.trim(),
      category,
      workMode,
      type: employmentType,
      employment: employmentType === "All" ? employment : [],
      sort: sortBy,
      salaryMin,
      salaryMax,
      salaryMode,
      tools: selectedTools,
      toolsMatch,
      tz: timezone,
      seniority,
      posted,
      verified: verifiedOnly,
      saved: showSavedOnly,
      savedIds: showSavedOnly ? Array.from(savedIds) : [],
    }),
    [
      query,
      locationQuery,
      category,
      workMode,
      employmentType,
      employment,
      toolsMatch,
      sortBy,
      salaryMin,
      salaryMax,
      salaryMode,
      selectedTools,
      timezone,
      seniority,
      posted,
      verifiedOnly,
      showSavedOnly,
      savedIds,
    ],
  );

  const facetCatalog = useMemo(
    () => (suggestionJobs && suggestionJobs.length > 0 ? suggestionJobs : jobs),
    [suggestionJobs, jobs],
  );

  const facetCatalogComplete = useMemo(() => {
    if (facetCatalog.length === 0) return false;
    if (typeof boardTotal !== "number") return true;
    return facetCatalog.length >= boardTotal;
  }, [facetCatalog.length, boardTotal]);

  const draftMatchCount = useMemo(() => {
    if (!serverFiltered) return null;
    const serverCounts = serverFacets?.categories;
    const sameTools = [...appliedPanel.tools].sort().join("\0") === [...selectedTools].sort().join("\0");
    const categoryOnly =
      serverCounts &&
      appliedPanel.category !== category &&
      appliedPanel.location === locationQuery.trim() &&
      appliedPanel.workMode === workMode &&
      appliedPanel.salaryMin === salaryMin &&
      appliedPanel.salaryMax === salaryMax &&
      appliedPanel.seniority === seniority &&
      sameTools;
    if (categoryOnly && serverCounts) {
      const slugs = boardCategorySlugs(category);
      if (slugs.length === 0) return serverCounts["All Roles"] || 0;
      return slugs.reduce((sum, slug) => sum + (serverCounts[slug] || 0), 0);
    }
    if (!facetCatalogComplete) {
      if (!panelDraftDirty && typeof boardTotal === "number") return boardTotal;
      if (facetCatalog.length === 0) return null;
      return null;
    }
    return filterAndSortBoard(facetCatalog, draftBoardFilters).length;
  }, [
    serverFiltered,
    serverFacets,
    appliedPanel,
    category,
    locationQuery,
    workMode,
    salaryMin,
    salaryMax,
    seniority,
    selectedTools,
    facetCatalog,
    facetCatalogComplete,
    draftBoardFilters,
    panelDraftDirty,
    boardTotal,
  ]);

  const applyPanelFilters = useCallback(() => {
    if (!serverFiltered) {
      setIsFilterOpen(false);
      return;
    }
    setOpenWwrDropdown(null);
    setIsFilterOpen(false);
    if (!panelDraftDirty) {
      return;
    }
    setApplyingPanel(true);
    setAppliedPanel({
      location: locationQuery.trim(),
      category,
      workMode,
      salaryMin,
      salaryMax,
      salaryMode,
      tools: [...selectedTools],
      seniority,
    });
  }, [serverFiltered, locationQuery, category, workMode, salaryMin, salaryMax, salaryMode, selectedTools, seniority, panelDraftDirty]);

  useEffect(() => {
    if (!applyingPanel) return;
    setApplyingPanel(false);
  }, [jobs, applyingPanel]);

  useEffect(() => {
    if (!serverFiltered || !onBoardQuery || !panelReady) return;
    const handle = window.setTimeout(() => {
      onBoardQuery({
        query,
        location: appliedPanel.location,
        category: appliedPanel.category,
        workMode: appliedPanel.workMode,
        type: employmentType,
        employment: employmentType === "All" ? employment : [],
        sort: sortBy,
        salaryMin: appliedPanel.salaryMin,
        salaryMax: appliedPanel.salaryMax,
        salaryMode: appliedPanel.salaryMode,
        tools: appliedPanel.tools,
        toolsMatch,
        tz: timezone,
        seniority: appliedPanel.seniority,
        posted,
        verified: verifiedOnly,
        saved: showSavedOnly,
        savedIds: showSavedOnly ? Array.from(savedIds) : [],
      });
    }, 0);
    return () => window.clearTimeout(handle);
  }, [
    serverFiltered,
    onBoardQuery,
    query,
    appliedPanel,
    employmentType,
    employment,
    toolsMatch,
    sortBy,
    timezone,
    posted,
    verifiedOnly,
    showSavedOnly,
    savedIds,
    panelReady,
  ]);
  const filteredAndSorted = useMemo(() => {
    if (serverFiltered) return jobs;
    let result = jobs.filter(j => {
      if (!isListedOnNicheJob(j)) return false;
      const matchesQuery = boardQueryMatches(j, query);
      const matchesLocation = jobMatchesBoardPlaces(j, locationQuery);
      const matchesCat = jobMatchesBoardCategory(j, category);
      const matchesWorkMode = boardWorkMatches(j, workMode);
      const matchesEmployment =
        (employmentType === "All" || jobMatchesEmployment(j, [employmentType])) &&
        (employment.length === 0 || jobMatchesEmployment(j, employment));
      const salaryRange = parseSalaryRange(j.salary);
      const matchesSaved = !showSavedOnly || savedIds.has(j.id);
      const useSalaryMin = advancedOk ? salaryMin : 0;
      const useSalaryMax = advancedOk ? salaryMax : 0;
      const useTools = advancedOk ? selectedTools : [];
      const useTz = advancedOk ? timezone : "any";
      const useSeniority = advancedOk ? seniority : "any";
      const useVerified = advancedOk && verifiedOnly;
      const matchesSalaryMin = salaryMeetsMinimum(j.salary, useSalaryMin, salaryMode);
      const matchesSalaryMax = useSalaryMax === 0 || salaryRange.min <= useSalaryMax;
      const matchesTools = toolsMatch === "any" ? jobListsAnySelectedTool(j, useTools) : jobHasSelectedTools(j, useTools);
      const bucket = inferTimezoneBucket(j);
      const matchesTz = useTz === "any" ? true : bucket === useTz || bucket === "unknown";
      const inferredSeniority = experienceLevelOf(j);
      const matchesSeniority = useSeniority === "any" ? true : inferredSeniority === useSeniority;
      const postedAt = shownPostedAtMs(j);
      const postedDays = posted === "any" ? 0 : Number(posted);
      const matchesPosted =
        posted === "any" ||
        (postedAt != null && Date.now() - postedAt >= 0 && Date.now() - postedAt < postedDays * 24 * 60 * 60 * 1000);
      const matchesVerified = !useVerified || Boolean(j.companyVerified);

      return (
        matchesQuery &&
        matchesLocation &&
        matchesCat &&
        matchesWorkMode &&
        matchesEmployment &&
        matchesSalaryMin &&
        matchesSalaryMax &&
        matchesSaved &&
        matchesTools &&
        matchesTz &&
        matchesSeniority &&
        matchesPosted &&
        matchesVerified
      );
    });

    result = result.sort((a, b) => {
      if (sortBy === 'salary') {
        return getSalaryValue(b.salary) - getSalaryValue(a.salary);
      }

      if (sortBy === "relevant") {
        const lead = relevanceLead(a, b);
        if (lead != null) return lead;
        const q = query.trim().toLowerCase();
        const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
        const score = (job: Job) => {
          const base = job.matchScore ?? 0;
          if (tokens.length === 0) return base;
          const hay = `${job.title} ${job.company} ${(job.tags || []).join(" ")} ${(job.tools || []).join(" ")}`.toLowerCase();
          const hit = tokens.reduce((acc, t) => (hay.includes(t) ? acc + 10 : acc), 0);
          const toolBonus = selectedTools.reduce((acc, t) => {
            const low = t.toLowerCase();
            const signals = getToolSignals(job);
            if (low === "make") return acc + (signals.has("make") || signals.has("make.com") ? 6 : 0);
            return acc + (signals.has(low) ? 6 : 0);
          }, 0);
          const seniorityBonus =
            seniority !== "any" && experienceLevelOf(job) === seniority ? 6 : 0;
          return base + hit + toolBonus + seniorityBonus;
        };
        const scored = score(b) - score(a);
        if (scored !== 0) return scored;
      }
      
      // Secondary Sort: Date (Newest First) if weights are equal and not sorting by salary
      const timeA = a.timestamp ?? 0;
      const timeB = b.timestamp ?? 0;
      return timeB - timeA;
    });
    
    return result;
  }, [
    jobs,
    query,
    locationQuery,
    category,
    sortBy,
    workMode,
    employmentType,
    employment,
    toolsMatch,
    salaryMin,
    salaryMax,
    salaryMode,
    selectedTools,
    timezone,
    seniority,
    posted,
    verifiedOnly,
    showSavedOnly,
    advancedOk,
    serverFiltered,
  ]);

  const FEATURED_ZONE_CAP = 4;
  const listedJobs = useMemo(() => {
    if (searchCap == null) return filteredAndSorted;
    return filteredAndSorted.slice(0, searchCap);
  }, [filteredAndSorted, searchCap]);
  const featuredJobs = useMemo(
    () => sortFeaturedJobs(listedJobs.filter(isPaidFeaturedListing)),
    [listedJobs],
  );
  const boardJobs = useMemo(() => {
    const rows = listedJobs.filter((job) => !isPaidFeaturedListing(job));
    return sortBy === "relevant" ? spreadCompanies(rows) : rows;
  }, [listedJobs, sortBy]);
  useEffect(() => {
    if (serverFiltered || !filtersNarrow || isFilterOpen) return;
    if (returnPlaceRef.current || initialJobIdRef.current || restoredJobIdRef.current) return;
    setVisibleCount(Math.max(boardJobs.length, JOBS_PER_PAGE));
  }, [serverFiltered, filtersNarrow, boardJobs.length, isFilterOpen]);
  const showSearchLimitCta =
    searchCap != null &&
    ((typeof boardTotal === "number" && boardTotal > searchCap) || filteredAndSorted.length > listedJobs.length) &&
    boardJobs.length <= visibleCount;
  const matchingLocked = useMemo(() => {
    if (searchCap == null) return [];
    const q = query.trim().toLowerCase();
    return lockedJobs.filter((job) => {
      if (q) {
        const hay = `${job.title} ${job.company} ${job.category}`.toLowerCase();
        if (!q.split(/\s+/).filter(Boolean).every((token) => hay.includes(token))) return false;
      }
      if (listLocation.trim() && !jobMatchesLocationQuery(job, listLocation)) return false;
      if (!jobMatchesBoardCategory(job, listCategory)) return false;
      return true;
    });
  }, [lockedJobs, searchCap, query, listLocation, listCategory]);
  const lockedShown = matchingLocked.slice(0, 2);
  const lockedMore = matchingLocked.length - lockedShown.length;
  const hiddenNote = boardHiddenNote(boardAccess, boardTotal);
  const hiddenSentences = hiddenNote ? boardHiddenSentences(hiddenNote) : null;
  useEffect(() => {
    if (!showSearchLimitCta) return;
    trackFunnelOnce("search_limit_reached", { access: boardAccess || "none", matching: filteredAndSorted.length });
  }, [showSearchLimitCta, boardAccess, filteredAndSorted.length]);
  const visibleFeatured = featuredOpen ? featuredJobs : featuredJobs.slice(0, FEATURED_ZONE_CAP);

  const localSearchItems = useMemo(() => {
    const source = suggestionJobs && suggestionJobs.length > 0 ? suggestionJobs : jobs;
    const seen = new Set<string>();
    const items: Array<{ id: string; label: string; hint: string }> = [];
    const push = (label: string, hint: string) => {
      const trimmed = label.trim();
      const key = `${hint}:${trimmed.toLowerCase()}`;
      if (!trimmed || seen.has(key)) return;
      seen.add(key);
      items.push({ id: key, label: trimmed, hint });
    };
    for (const job of source) {
      if (job.title) push(job.title, "Role");
      if (job.company) push(job.company, "Company");
      for (const tool of job.tools || []) push(tool, "Tool");
    }
    return items;
  }, [suggestionJobs, jobs]);

  const locationSuggestions = useMemo(() => {
    if (!locationQuery.trim() || locationQuery.length < 1) return [];
    const lowQuery = locationQuery.toLowerCase();
    return locationLabelsForJobs(jobs)
      .filter((label) => label.toLowerCase().includes(lowQuery))
      .slice(0, 6);
  }, [locationQuery, jobs]);

  const showMoreJobs = async () => {
    if (showAllLock.current) return;
    showAllLock.current = true;
    const next = visibleCount + JOBS_PER_PAGE;
    const missing = Math.max(0, next - boardJobs.length);
    try {
      if (missing > 0 && canLoadMore) await onShowMore?.(jobs.length + missing);
    } finally {
      setVisibleCount(next);
      showAllLock.current = false;
    }
  };

  const handleApply = async (job: Job) => {
    if (!accessToken && openPrompt()) return;
    await openCandidateApply({
      jobId: job.id,
      accessToken,
      navigate: (href) => router.push(href),
      onNotice: (message) => alert(message),
    });
  };

  const handleSaveSearch = async () => {
    if (!query.trim() && !locationQuery.trim()) return;
    setIsSaving(true);
    setSavedNotice('');
    const fullQuery = locationQuery.trim() ? `${query} @ ${locationQuery}` : query;
    try {
      if (!accessToken) {
        setSavedNotice('Sign in to save alerts');
        return;
      }
      const response = await authFetch(
        '/api/alerts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: fullQuery }),
        },
        accessToken,
      );
      const payload = (await response.json()) as { existing?: boolean };
      if (response.ok) {
        await authFetch(
          "/api/subscribers",
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ preference: query.trim() || "All" }),
          },
          accessToken,
        );
        setSavedNotice(payload.existing ? 'Alert already saved' : 'Alert saved');
      } else if (response.status === 403) {
        setSavedNotice('Free accounts can save one search. Upgrade for more.');
      } else {
        setSavedNotice('Sign in to save alerts');
      }
    } catch {
      setSavedNotice('Unable to save alert');
    } finally {
      setIsSaving(false);
    }
  };

  const clearField = (label: string, clear: () => void) => (
    <button
      type="button"
      aria-label={label}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        preserveFilterPosition(() => {
          clear();
          setOpenWwrDropdown(null);
        });
      }}
      className="cp-hitbox absolute right-1.5 top-1/2 z-10 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
    >
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
        <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </button>
  );

  const clearAllFilters = () => {
    const keptCategory = lockedCategory || "All Roles";
    setQuery('');
    setLocationQuery('');
    setCategory(keptCategory);
    setWorkMode('All');
    setEmploymentType('All');
    setSortBy("relevant");
    setSalaryMin(0);
    setSalaryMax(0);
    setSalaryMode("floor");
    setSelectedTools([]);
    setTimezone("any");
    setSeniority("any");
    setPosted("any");
    setVerifiedOnly(false);
    setShowSavedOnly(false);
    setShowTitleSuggestions(false);
    if (serverFiltered) {
      setApplyingPanel(true);
      setAppliedPanel({ ...emptyPanelFilters(), category: keptCategory });
    }
  };

  const activeFilterChips = useMemo(
    () => {
      const chips: Array<{ label: string; onClear: () => void }> = [];
      if (visibleBoardQuery(query).trim()) {
        const pretty = visibleBoardQuery(query).split(BOARD_OR_SPLIT).map((item) => item.trim()).filter(Boolean).join(", ");
        const display = pretty.length > 26 ? `${pretty.slice(0, 26)}…` : pretty;
        chips.push({ label: `Search: ${display}`, onClear: () => setQuery('') });
      }
      if (locationQuery.trim()) {
        const places = locationQuery.split(BOARD_OR_SPLIT).map((item) => item.trim()).filter(Boolean);
        const display = places.length > 1 ? locationSelectionLabel(places) : places[0] || locationQuery.trim();
        chips.push({ label: `Location: ${display}`, onClear: () => setLocationQuery('') });
      }
      if (!lockedCategory && category !== 'All Roles') {
        const labels = boardCategorySlugs(category).map((slug) => getCategoryHub(slug)?.label || slug);
        chips.push({ label: labels.join(", "), onClear: () => setCategory('All Roles') });
      }
      if (workMode !== 'All') chips.push({ label: workMode === "Remote,Hybrid" ? "Remote, Hybrid" : workMode, onClear: () => setWorkMode('All') });
      if (employmentType !== "All") chips.push({ label: employmentType, onClear: () => setEmploymentType("All") });
      else {
        for (const label of employment) {
          chips.push({
            label,
            onClear: () => {
              const next = employment.filter((item) => item !== label);
              if (next.length === 1) {
                setEmploymentType(next[0] as Job["type"]);
                setEmployment([]);
                return;
              }
              setEmployment(next);
            },
          });
        }
      }
      if (salaryMin > 0) chips.push({ label: salaryModeLabel(salaryMin, salaryMode), onClear: () => { setSalaryMin(0); setSalaryMode("floor"); } });
      if (salaryMax > 0) chips.push({ label: `Max ${formatSalaryFloor(salaryMax)}`, onClear: () => setSalaryMax(0) });
      if (selectedTools.length > 0) chips.push({ label: `Tools: ${selectedTools.join(", ")}`, onClear: () => setSelectedTools([]) });
      if (timezone !== "any") chips.push({ label: timezone === "eu" ? "EU-friendly" : "US-friendly", onClear: () => setTimezone("any") });
      if (seniority !== "any") chips.push({ label: EXPERIENCE_LABEL[seniority], onClear: () => setSeniority("any") });
      if (posted !== "any") {
        const postedLabel = posted === "1" ? "Today" : posted === "3" ? "Last 3 days" : "Last 7 days";
        chips.push({ label: postedLabel, onClear: () => setPosted("any") });
      }
      if (verifiedOnly) chips.push({ label: "Verified only", onClear: () => setVerifiedOnly(false) });
      if (showSavedOnly) chips.push({ label: 'Saved', onClear: () => setShowSavedOnly(false) });
      return chips;
    },
    [query, locationQuery, category, lockedCategory, workMode, employmentType, employment, salaryMin, salaryMax, salaryMode, selectedTools, timezone, seniority, posted, verifiedOnly, showSavedOnly],
  );

  const scrollToJob = (jobId: string, behavior: ScrollBehavior = "smooth") => {
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      const el = rowRefs.current[jobId];
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ block: "center", behavior });
      }
    });
  };

  useEffect(() => {
    const initial = initialJobIdRef.current;
    if (!initial) return;
    const place = returnPlaceRef.current;
    if (place && place.visibleCount > visibleCount) return;
    if (roleCatalog.some((job) => job.id === initial) || jobs.some((job) => job.id === initial)) {
      setSelectedJobId(initial);
      setDetailOpen(true);
      setUnavailableJobId(null);
      setExpandedJobId(initial);
      restoredJobIdRef.current = initial;
      if (!restoredByScrollRef.current) {
        window.setTimeout(() => scrollToJob(initial, "instant"), 0);
      }
      initialJobIdRef.current = null;
      returnPlaceRef.current = null;
      return;
    }
    if (catalogSettled) {
      setSelectedJobId(initial);
      setDetailOpen(true);
      setUnavailableJobId(initial);
      restoredJobIdRef.current = initial;
      initialJobIdRef.current = null;
      returnPlaceRef.current = null;
      return;
    }
    const action = jobRestoreAction({
      jobId: initial,
      loadedIds: filteredAndSorted.map((job) => job.id),
      catalogIds: roleCatalog.map((job) => job.id),
      boardTotal: typeof boardTotal === "number" ? boardTotal : null,
      catalogSettled,
    });
    if (action.type === "load") {
      if (onShowMore && loadRequestRef.current !== action.until) {
        loadRequestRef.current = action.until;
        void onShowMore(action.until);
      }
      return;
    }
    if (action.type !== "open") {
      if (action.type === "drop") {
        setSelectedJobId(initial);
        setDetailOpen(true);
        setUnavailableJobId(initial);
        restoredJobIdRef.current = initial;
        initialJobIdRef.current = null;
        returnPlaceRef.current = null;
      }
      return;
    }

    const idx = boardJobs.findIndex((j) => j.id === initial);
    if (idx >= 0 && idx + 1 > visibleCount) {
      setVisibleCount(Math.min(boardJobs.length, idx + 1));
      return;
    }
    if (featuredJobs.some((j) => j.id === initial) && featuredJobs.length > FEATURED_ZONE_CAP && !featuredOpen) {
      setFeaturedOpen(true);
      return;
    }

    // Returning from the role page should look like the card is still open:
    // the row stays highlighted and the side panel stays on that role.
    setSelectedJobId(initial);
    setDetailOpen(true);
    setUnavailableJobId(null);
    setExpandedJobId(initial);
    restoredJobIdRef.current = initial;

    if (!restoredByScrollRef.current) {
      window.setTimeout(() => scrollToJob(initial, "instant"), 0);
    }
    initialJobIdRef.current = null;
    returnPlaceRef.current = null;
  }, [filteredAndSorted, boardJobs, featuredJobs, featuredOpen, isDesktop, visibleCount, jobs.length, roleCatalog, boardTotal, catalogSettled, onShowMore]);

  const closeJobInfo = () => {
    setDetailOpen(false);
    setSelectedJobId(null);
    setExpandedJobId(null);
    setUnavailableJobId(null);
    initialJobIdRef.current = null;
    restoredJobIdRef.current = null;
    returnPlaceRef.current = null;
    try {
      window.sessionStorage.removeItem(JOBS_RETURN_KEY);
    } catch {
      // closing still clears the open role
    }
    if (phoneJobHistoryRef.current) {
      phoneJobHistoryRef.current = false;
      skipJobHistoryWriteRef.current = true;
      window.history.back();
      return;
    }
    try {
      const params = new URLSearchParams(window.location.search);
      if (!params.has("jobId")) return;
      params.delete("jobId");
      const qs = params.toString();
      const path = boardPath || "/jobs";
      window.history.replaceState(null, "", qs ? `${path}?${qs}` : path);
    } catch {
      // the panel is already closed in state
    }
  };
  closeJobInfoRef.current = closeJobInfo;

  useEffect(() => {
    if (!detailOpen) return;
    const onBoardClick = (event: MouseEvent) => {
      if (window.matchMedia("(max-width: 1023px)").matches) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[role='dialog']")) return;
      if (target.closest(".cp-job-card")) return;
      if (!target.closest(".cp-jobs-board")) return;
      setDetailOpen(false);
    };
    document.addEventListener("click", onBoardClick);
    return () => document.removeEventListener("click", onBoardClick);
  }, [detailOpen]);

  useEffect(() => {
    const onPop = () => {
      phoneJobHistoryRef.current = false;
      const params = new URLSearchParams(window.location.search);
      const urlQuery = params.get("query");
      const urlLocation = params.get("location");
      const urlCategory = params.get("category");
      const urlWorkMode = params.get("workMode");
      const urlType = params.get("type");
      const urlSort = params.get("sort");
      const urlSalaryMin = params.get("salaryMin");
      const urlSalaryMax = params.get("salaryMax");
      const urlTools = params.get("tools");
      const urlTz = params.get("tz");
      const urlSeniority = params.get("seniority");
      const urlPosted = params.get("posted");
      setQuery(typeof urlQuery === "string" ? urlQuery : "");
      const movedPlace = typeof urlLocation === "string" ? workModeFromPlaceLabel(urlLocation) : null;
      if (movedPlace) {
        setLocationQuery("");
        if (!urlWorkMode && (movedPlace === "Remote" || movedPlace === "Hybrid")) setWorkMode(movedPlace);
      } else {
        setLocationQuery(typeof urlLocation === "string" ? urlLocation : "");
      }
      if (lockedCategory) setCategory(lockedCategory);
      else setCategory(urlCategory ? normalizeBoardCategory(urlCategory) : "All Roles");
      const parsedWork = normalizeBoardWorkMode(urlWorkMode);
      setWorkMode(parsedWork !== "All" ? parsedWork : movedPlace === "Remote" || movedPlace === "Hybrid" ? movedPlace : "All");
      setEmploymentType(urlType && employmentTypes.includes(urlType as Job["type"]) ? (urlType as Job["type"]) : "All");
      setEmployment(normalizeEmploymentList(params.get("employment") || ""));
      setToolsMatch(params.get("toolsMatch") === "any" ? "any" : "all");
      setSortBy(urlSort === "newest" || urlSort === "salary" || urlSort === "relevant" ? urlSort : initialSort);
      setSalaryMin(Math.max(0, parseNumberParam(urlSalaryMin, 0)));
      setSalaryMax(Math.max(0, parseNumberParam(urlSalaryMax, 0)));
      setSalaryMode(params.get("salaryMode") === "reaches" ? "reaches" : "floor");
      setSelectedTools(parseCsvParam(urlTools).slice(0, 8));
      setTimezone(urlTz === "eu" || urlTz === "us" ? urlTz : "any");
      setSeniority(urlSeniority && isSeniorityOption(urlSeniority) ? urlSeniority : "any");
      setPosted(urlPosted === "1" || urlPosted === "3" || urlPosted === "7" ? urlPosted : "any");
      setVerifiedOnly(params.get("verified") === "1");
      setShowSavedOnly(params.get("saved") === "1");
      setPageTab(params.get("tab"));
      const panelLocation = movedPlace ? "" : typeof urlLocation === "string" ? urlLocation : "";
      const panelCategory = lockedCategory
        ? lockedCategory
        : urlCategory
          ? normalizeBoardCategory(urlCategory)
          : "All Roles";
      const panelWork =
        parsedWork !== "All"
          ? parsedWork
          : movedPlace === "Remote" || movedPlace === "Hybrid"
            ? movedPlace
            : "All";
      setAppliedPanel({
        location: panelLocation,
        category: panelCategory,
        workMode: panelWork,
        salaryMin: Math.max(0, parseNumberParam(urlSalaryMin, 0)),
        salaryMax: Math.max(0, parseNumberParam(urlSalaryMax, 0)),
        salaryMode: params.get("salaryMode") === "reaches" ? "reaches" : "floor",
        tools: parseCsvParam(urlTools).slice(0, 8),
        seniority: urlSeniority && isSeniorityOption(urlSeniority) ? urlSeniority : "any",
      });
      const id = (params.get("jobId") || "").trim();
      if (!id) {
        setDetailOpen(false);
        setSelectedJobId(null);
        setExpandedJobId(null);
        setUnavailableJobId(null);
        initialJobIdRef.current = null;
        restoredJobIdRef.current = null;
        returnPlaceRef.current = null;
        try {
          window.sessionStorage.removeItem(JOBS_RETURN_KEY);
        } catch {
          // the list is already the current page
        }
        return;
      }
      initialJobIdRef.current = id;
      setSelectedJobId(id);
      setDetailOpen(true);
      setUnavailableJobId(null);
    };
    const onBoardJob = (event: Event) => {
      const jobId = (event as CustomEvent<{ jobId?: string }>).detail?.jobId?.trim();
      if (!jobId) return;
      phoneJobHistoryRef.current = true;
      setSelectedJobId(jobId);
      setExpandedJobId(null);
      setDetailOpen(true);
      setUnavailableJobId(null);
    };
    const onCloseBoardJob = () => {
      phoneJobHistoryRef.current = false;
      closeJobInfoRef.current();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener(BOARD_JOB_EVENT, onBoardJob);
    window.addEventListener(BOARD_JOB_CLOSE_EVENT, onCloseBoardJob);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener(BOARD_JOB_EVENT, onBoardJob);
      window.removeEventListener(BOARD_JOB_CLOSE_EVENT, onCloseBoardJob);
    };
  }, []);

  const handleSelectJobId = (jobId: string) => {
    if (!jobId) return;
    const idx = boardJobs.findIndex((j) => j.id === jobId);
    if (idx >= 0 && idx + 1 > visibleCount) {
      setVisibleCount(Math.min(boardJobs.length, idx + 1));
    }
    if (featuredJobs.some((j) => j.id === jobId) && featuredJobs.length > FEATURED_ZONE_CAP) {
      setFeaturedOpen(true);
    }
    if (selectedJobId === jobId && detailOpen) {
      closeJobInfo();
      return;
    }
    setSelectedJobId(jobId);
    setExpandedJobId(null);
    setDetailOpen(true);
    setUnavailableJobId(null);
  };

  useEffect(() => {
    if (!detailOpen || !selectedJobId || !catalogSettled) return;
    const found = jobs.some((job) => job.id === selectedJobId) || roleCatalog.some((job) => job.id === selectedJobId);
    setUnavailableJobId(found ? null : selectedJobId);
  }, [catalogSettled, detailOpen, jobs, roleCatalog, selectedJobId]);

  const flushUrlUpdate = () => {
    if (typeof window === "undefined") return;
    if (!pendingUrlUpdateRef.current) return;
    pendingUrlUpdateRef.current = false;
    setUrlUpdateTick((x) => x + 1);
  };

  const preserveFilterPosition = (apply: () => void) => {
    if (typeof window === "undefined") {
      apply();
      return;
    }
    if (isFilterOpen) {
      startTransition(apply);
      return;
    }
    const pageY = window.scrollY;
    const filterY = filterScrollRef.current?.scrollTop ?? null;
    startTransition(apply);
    window.requestAnimationFrame(() => {
      if (filterY !== null && filterScrollRef.current) {
        filterScrollRef.current.scrollTop = filterY;
      }
      // Extra safety: keep page position stable as well.
      window.scrollTo({ top: pageY, left: 0, behavior: "instant" as ScrollBehavior });
    });
  };

  const facet = useMemo(() => {
    if (
      serverFiltered &&
      serverFacets &&
      serverPlaceMenuIsCurrent(draftBoardFilters, serverFacets, facetCatalog.length, facetCatalogComplete)
    ) {
      return {
        counts: serverFacets.categories,
        locations: serverFacets.locations,
        locationDepth: serverFacets.locationDepth || {},
        locationCounts: serverFacets.locationCounts || {},
        locationTotal: serverFacets.locationTotal || 0,
        workCounts: serverFacets.work,
        toolCounts: serverFacets.toolCounts || {},
        seniority: serverFacets.seniority || emptyExperienceCounts(),
        salaryInRange: serverFacets.salaryInRange || 0,
        toolJobs: [] as Job[],
      };
    }
    if (serverFiltered && facetCatalogComplete && facetCatalog.length > 0) {
      const f = boardFacets(facetCatalog, draftBoardFilters);
      const localCategories = f.categories;
      const serverCategories = serverFacets?.categories;
      const counts =
        serverCategories && (serverCategories["All Roles"] || 0) > (localCategories["All Roles"] || 0)
          ? serverCategories
          : localCategories;
      return {
        counts,
        locations: f.locations,
        locationDepth: f.locationDepth || {},
        locationCounts: f.locationCounts || {},
        locationTotal: f.locationTotal || 0,
        workCounts: f.work,
        toolCounts: f.toolCounts || {},
        seniority: f.seniority || emptyExperienceCounts(),
        salaryInRange: f.salaryInRange || 0,
        toolJobs: [] as Job[],
      };
    }
    if (serverFiltered && serverFacets) {
      return {
        counts: serverFacets.categories,
        locations: serverFacets.locations,
        locationDepth: serverFacets.locationDepth || {},
        locationCounts: serverFacets.locationCounts || {},
        locationTotal: serverFacets.locationTotal || 0,
        workCounts: serverFacets.work,
        toolCounts: serverFacets.toolCounts || {},
        seniority: serverFacets.seniority || emptyExperienceCounts(),
        salaryInRange: serverFacets.salaryInRange || 0,
        toolJobs: [] as Job[],
      };
    }
    const match = (job: Job, skip: "category" | "location" | "work" | null) => {
      if (!isListedOnNicheJob(job)) return false;
      if (!boardQueryMatches(job, query)) return false;
      if (skip !== "location" && !jobMatchesBoardPlaces(job, locationQuery)) return false;
      if (skip !== "category" && !jobMatchesBoardCategory(job, category)) return false;
      if (skip !== "work" && !boardWorkMatches(job, workMode)) return false;
      if (employmentType !== "All" && !jobMatchesEmployment(job, [employmentType])) return false;
      if (employment.length > 0 && !jobMatchesEmployment(job, employment)) return false;
      if (showSavedOnly && !savedIds.has(job.id)) return false;
      if (advancedOk && selectedTools.length > 0 && !(toolsMatch === "any" ? jobListsAnySelectedTool(job, selectedTools) : jobHasSelectedTools(job, selectedTools))) return false;
      return true;
    };
    const categoryPool = jobs.filter((job) => match(job, "category"));
    const counts: Record<string, number> = { "All Roles": categoryPool.length };
    CATEGORY_HUBS.forEach((hub) => {
      counts[hub.slug] = categoryPool.filter((job) => jobMatchesHub(job, hub)).length;
    });
    const workPool = jobs.filter((job) => match(job, "work"));
    const locationPool = jobs.filter((job) => match(job, "location"));
    const places = locationFacet(locationPool);
    const locations = places.options.map((item) => item.label);
    const locationDepth = Object.fromEntries(places.options.map((item) => [item.label, item.depth]));
    const locationCounts = places.counts;
    const locationTotal = locationPool.length;
    const toolJobs = jobs.filter((job) => match(job, null));
    const toolCounts: Record<string, number> = {};
    for (const job of toolJobs) {
      for (const raw of [...(job.tools || []), ...(job.tags || [])]) {
        const label = raw.trim();
        if (!label) continue;
        toolCounts[label] = (toolCounts[label] || 0) + 1;
      }
    }
    const seniority = emptyExperienceCounts();
    for (const job of toolJobs) {
      const level = experienceLevelOf(job);
      if (level !== "unknown") seniority[level] += 1;
    }
    return {
      counts,
      locations,
      locationDepth,
      locationCounts,
      locationTotal,
      workCounts: {
        Remote: workPool.filter((job) => inferWorkMode(job) === "Remote").length,
        Hybrid: workPool.filter((job) => inferWorkMode(job) === "Hybrid").length,
      },
      toolCounts,
      seniority,
      salaryInRange: 0,
      toolJobs,
    };
  }, [
    jobs,
    query,
    locationQuery,
    category,
    workMode,
    employmentType,
    employment,
    toolsMatch,
    showSavedOnly,
    savedIds,
    advancedOk,
    selectedTools,
    serverFiltered,
    serverFacets,
    facetCatalog,
    facetCatalogComplete,
    draftBoardFilters,
  ]);

  const categoryOptions = CATEGORY_HUBS.map((hub) => hub.slug);
  const selectedCategories = boardCategorySlugs(category);
  const categorySummary = (() => {
    if (selectedCategories.length === 0) return "";
    const first = getCategoryHub(selectedCategories[0])?.label || selectedCategories[0];
    if (selectedCategories.length === 1) return first;
    return `${first} +${selectedCategories.length - 1}`;
  })();

  const skillsSummary = useMemo(() => {
    if (selectedTools.length === 0) return "";
    if (selectedTools.length === 1) return selectedTools[0];
    return `${selectedTools[0]} +${selectedTools.length - 1}`;
  }, [selectedTools]);

  const panelShowJobsLabel = serverFiltered
    ? draftMatchCount != null
      ? `Show ${draftMatchCount} ${draftMatchCount === 1 ? "job" : "jobs"}`
      : "Show jobs"
    : null;

  const compactValue: CompactFilterValue = {
    query: visibleBoardQuery(query),
    location: locationQuery,
    category,
    workMode,
    seniority,
    salaryMin,
    salaryMax,
    salaryMode,
    tools: selectedTools,
    employment: employmentType !== "All" ? [employmentType] : employment,
    toolsMatch,
    posted,
  };

  const applyCompact = (next: CompactFilterValue) => {
    // The search field is controlled. A transition leaves it on the previous
    // value while the next key is typed, so the query has to update immediately.
    setQuery(preserveBoardCategoryOr(query, next.query));
    setSelectedTools(next.tools.slice(0, 8));
    preserveFilterPosition(() => {
      const nextCategory = lockedCategory || normalizeBoardCategory(next.category);
      setLocationQuery(next.location);
      setCategory(nextCategory);
      setWorkMode(next.workMode);
      setSeniority(next.seniority);
      setSalaryMin(next.salaryMin);
      setSalaryMax(next.salaryMax);
      setSalaryMode(next.salaryMode || "floor");
      setPosted(next.posted);
      if (serverFiltered) {
        setAppliedPanel((current) => ({
          ...current,
          location: next.location.trim(),
          category: nextCategory,
          workMode: next.workMode,
          salaryMin: next.salaryMin,
          salaryMax: next.salaryMax,
          salaryMode: next.salaryMode || "floor",
          tools: next.tools.slice(0, 8),
          seniority: next.seniority,
        }));
      }
    });
  };

  const signedIn = !authLoading && Boolean(accessToken);
  const accountTier: BoardTier = !signedIn
    ? "guest"
    : boardAccess === "paid"
      ? "paid"
      : tierForPublicList({
          signedIn: true,
          role: profile?.role,
          premiumUntil: profile?.premiumUntil,
          subscriptionStatus: profile?.subscriptionStatus,
        });

  const applySearchFilters = useCallback((filters: CompactFilterValue) => {
    const nextCategory = lockedCategory || normalizeBoardCategory(filters.category);
    setQuery(filters.query);
    setLocationQuery(filters.location);
    setCategory(nextCategory);
    setWorkMode(filters.workMode);
    setSeniority(filters.seniority);
    setSalaryMin(filters.salaryMin);
    setSalaryMax(filters.salaryMax);
    setSalaryMode(filters.salaryMode || "floor");
    setSelectedTools(filters.tools.slice(0, 8));
    const listed = normalizeEmploymentList(filters.employment || []);
    if (listed.length === 1) {
      setEmploymentType(listed[0] as Job["type"]);
      setEmployment([]);
    } else if (listed.length > 1) {
      setEmploymentType("All");
      setEmployment(listed);
    } else {
      setEmploymentType("All");
      setEmployment([]);
    }
    setToolsMatch(filters.toolsMatch === "any" ? "any" : "all");
    setPosted(filters.posted);
    if (serverFiltered) {
      setAppliedPanel({
        location: filters.location.trim(),
        category: nextCategory,
        workMode: filters.workMode,
        salaryMin: filters.salaryMin,
        salaryMax: filters.salaryMax,
        salaryMode: filters.salaryMode || "floor",
        tools: filters.tools.slice(0, 8),
        seniority: filters.seniority,
      });
    }
  }, [lockedCategory, serverFiltered]);

  const searchTabs = useJobsSearchTabs({
    enabled: (boardPath || "/jobs") === "/jobs" && !lockedCategory && signedIn,
    tier: accountTier,
    accessToken,
    userId: authUser?.id || null,
    current: { ...compactValue, query },
    apply: applySearchFilters,
  });
  const compassAnswers = useMemo(() => (compassRaw ? parseCompassAnswers(compassRaw) : null), [compassRaw]);
  const compassTab = searchTabs.active != null ? searchTabs.active === "compass" : pageTab === "compass";
  const companyCalls = (job: Job) => (compassTab && compassAnswers ? compassCompanyCallsLine(job, compassAnswers) : "");

  const matchingCount = filteredAndSorted.length;
  const listedCount = serverFiltered && typeof boardTotal === "number" ? boardTotal : matchingCount;
  const roleWord = listedCount === 1 ? "role" : "roles";
  const alertsHref = useMemo(() => {
    const params = new URLSearchParams();
    if (category && category !== "All Roles") params.set("category", category);
    else if (query.trim()) params.set("query", query.trim());
    if (locationQuery.trim()) params.set("location", locationQuery.trim());
    if (workMode === "Remote" || workMode === "Hybrid") params.set("workMode", workMode);
    if (salaryMin > 0) params.set("salaryMin", String(salaryMin));
    if (selectedTools.length) params.set("tools", selectedTools.join(","));
    const qs = params.toString();
    return qs ? `/alerts?${qs}` : "/alerts";
  }, [category, locationQuery, query, salaryMin, selectedTools, workMode]);
  const showRolesLabel = `Show ${listedCount} ${roleWord}`;
  const activeSummary = activeFilterChips
    .map((chip) => chip.label.replace(/^Search: |^Location: |^Tools: |^Seniority: /, ""))
    .join(" · ");
  // On /jobs the sort shares the tab row, so the filter card starts with the first job card.
  const jobsBoardRow = (boardPath || "/jobs") === "/jobs" && !boardIntro;
  const sortControls = (
    <div className="flex shrink-0 items-center gap-2">
      <label className="sr-only" htmlFor="board-sort">Sort</label>
      <select
        id="board-sort"
        value={sortBy}
        onChange={(event) => setSortBy(event.target.value as typeof sortBy)}
        className="h-9 rounded-md border border-white/20 bg-[#191629] px-2 text-base text-white lg:text-sm"
      >
        <option value="relevant">Most relevant</option>
        <option value="newest">Newest</option>
        <option value="salary">Highest salary</option>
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
  );

  return (
    <div className="cp-jobs-board cp-dark-board overflow-x-clip bg-[#282241]">
      <SignupPromptSeed entry={boardPrompt} />
      <div className="mx-auto max-w-6xl px-4 pb-4 pt-1 sm:px-6 sm:pt-2">
        {jobsBoardRow ? (
          <div className="mb-3 flex max-w-xl flex-wrap items-end gap-x-3 gap-y-2 lg:max-w-[calc(13.75rem+1rem+36rem)] lg:flex-nowrap">
            {searchTabs.show ? (
              <SearchTabsBar
                embedded
                tabs={searchTabs.tabs}
                active={searchTabs.active}
                canAdd={searchTabs.canAdd}
                onSelect={searchTabs.select}
                onAdd={searchTabs.add}
              />
            ) : null}
            <div className="ml-auto">{sortControls}</div>
          </div>
        ) : searchTabs.show ? (
          <SearchTabsBar
            tabs={searchTabs.tabs}
            active={searchTabs.active}
            canAdd={searchTabs.canAdd}
            onSelect={searchTabs.select}
            onAdd={searchTabs.add}
          />
        ) : null}
        <div className="lg:grid lg:grid-cols-[13.75rem_minmax(0,1fr)] lg:items-start lg:gap-4">
        <aside className="relative z-20 mb-4 lg:sticky lg:top-16 lg:mb-0">
          <CompactBoardFilters
            value={compactValue}
            onChange={applyCompact}
            locations={facet.locations}
            locationDepth={facet.locationDepth}
            locationCounts={facet.locationCounts}
            locationTotal={facet.locationTotal}
            categoryCounts={facet.counts}
            workCounts={facet.workCounts}
            seniorityCounts={facet.seniority}
            toolCounts={facet.toolCounts}
            onClear={clearAllFilters}
            hideCategory={hideCategory || Boolean(lockedCategory)}
          />
          {searchTabs.canSave ? (
            <button
              type="button"
              onClick={searchTabs.save}
              disabled={!searchTabs.dirty || searchTabs.saving}
              className="mt-2 h-9 w-full rounded-md bg-[#0D9488] text-sm font-medium text-white hover:bg-[#0F766E] disabled:cursor-default disabled:bg-[#E9E5F0] disabled:text-[#5F5A6B]"
            >
              {searchTabs.saving ? "Saving" : searchTabs.dirty ? "Save" : "Saved"}
            </button>
          ) : null}
        </aside>
        <div className="min-w-0 max-w-xl">
          {jobsBoardRow ? null : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              {boardIntro ? (
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-white">Jobs</h2>
                  <Link
                    href={boardIntro.actionHref}
                    className={
                      boardIntro.actionTone === "solid"
                        ? "inline-flex h-9 shrink-0 items-center rounded-lg bg-[#0F766E] px-3 text-sm font-medium text-white hover:bg-[#0D9488]"
                        : "inline-flex h-9 shrink-0 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 hover:border-slate-300"
                    }
                  >
                    {boardIntro.actionLabel}
                  </Link>
                </div>
              ) : (
                <h2 className="text-lg font-semibold text-white">Jobs</h2>
              )}
              {sortControls}
            </div>
          )}
          {activeSummary ? <p className="mt-1 truncate text-xs text-white/70 lg:hidden">{activeSummary}</p> : null}

          <div className={`cp-job-stack min-w-0 [overflow-anchor:none]${jobsBoardRow ? "" : " mt-1.5"}`}>
            <FeaturedBoardZone count={featuredJobs.length}>
                {visibleFeatured.map((job) => {
                  const isSaved = user?.savedJobIds?.includes(job.id);
                  return (
                    <div
                      key={job.id}
                      ref={(el) => {
                        rowRefs.current[job.id] = el;
                      }}
                      data-job-id={job.id}
                      className="cp-job-slot"
                    >
                      <HomePreviewCard
                        job={job}
                        layout="phone"
                        note={companyCalls(job)}
                        href={rolePageHref(job)}
                        isSaved={Boolean(isSaved)}
                        selected={job.id === selectedJobId}
                        onToggleSave={() => onToggleBookmark(job.id)}
                        onOpen={() => handleSelectJobId(job.id)}
                      />
                    </div>
                  );
                })}
                {featuredJobs.length > FEATURED_ZONE_CAP && (
                  <button
                    type="button"
                    onClick={() => setFeaturedOpen((open) => !open)}
                    className="w-full h-9 rounded-lg bg-[#F1EEF7] border border-[#D5CDE3] text-[#231F33] text-sm font-medium hover:bg-[#E9E5F0]"
                  >
                    {featuredOpen
                      ? "Show fewer featured"
                      : `Show all featured (${featuredJobs.length})`}
                  </button>
                )}
              </FeaturedBoardZone>

            {featuredJobs.length > 0 && boardJobs.length > 0 && (
              <p className="pt-1 px-1 text-[11px] font-medium uppercase tracking-wide text-white/60">All roles</p>
            )}

            {boardJobs.slice(0, visibleCount).map((job) => {
              const isSaved = user?.savedJobIds?.includes(job.id);

              return (
                <div
                  key={job.id}
                  ref={(el) => {
                    rowRefs.current[job.id] = el;
                  }}
                  data-job-id={job.id}
                  className="cp-job-slot"
                >
                  <HomePreviewCard
                    job={job}
                    layout="phone"
                    note={companyCalls(job)}
                    href={rolePageHref(job)}
                    isSaved={Boolean(isSaved)}
                    selected={job.id === selectedJobId}
                    onToggleSave={() => onToggleBookmark(job.id)}
                    onOpen={() => handleSelectJobId(job.id)}
                  />
                </div>
              );
            })}

            {(!filtersNarrow || serverFiltered) && (boardJobs.length > visibleCount || canLoadMore) && (
              <div className="pt-3 pb-2">
                <button
                  type="button"
                  onClick={showMoreJobs}
                  disabled={loadingMore}
                  className="h-11 w-full rounded-md border border-white/20 bg-[#191629] text-sm font-medium text-white hover:border-teal-300 disabled:opacity-60"
                >
                  {loadingMore ? "Loading jobs" : "Show more jobs"}
                </button>
              </div>
            )}

            {lockedShown.length > 0 ? (
              <div className="space-y-3">
                {lockedShown.map((job) => {
                  const href = boardAccess === "guest" ? `/auth?from=${encodeURIComponent(boardPath || "/jobs")}` : "/upgrade?feature=search";
                  const label = boardAccess === "guest" ? "Create a free account" : "See Premium";
                  return (
                    <div key={job.id} className="relative overflow-hidden rounded-xl border border-[#D5CDE3] bg-[#E9E5F0]">
                      <div className="pointer-events-none select-none px-4 py-4 opacity-60 blur-[1.5px]" aria-hidden="true">
                        <div className="text-[15px] font-bold text-slate-900">{displayJobTitle(job.title)}</div>
                        <div className="mt-1 text-sm text-slate-600">
                          {job.company}
                          <span className="text-slate-300"> · </span>
                          {job.location}
                        </div>
                      </div>
                      <Link
                        href={href}
                        onClick={(event) => {
                          trackFunnel(boardAccess === "guest" ? "signup_started" : "premium_click", { from: "locked_job" });
                          if (boardAccess === "guest" && openPrompt(boardPrompt)) event.preventDefault();
                        }}
                        aria-label={label}
                        className="absolute inset-0 flex items-center justify-center bg-white/50"
                      >
                        <span className="inline-flex items-center gap-2 rounded-lg border border-[#D5CDE3] bg-[#F1EEF7] px-3 py-2 text-sm font-medium text-[#231F33] shadow-sm">
                          {label}
                        </span>
                      </Link>
                    </div>
                  );
                })}
                <div className="rounded-xl border border-dashed border-[#D5CDE3] bg-[#E9E5F0] px-4 py-4 text-center">
                  <p className="text-sm font-medium text-[#231F33]">
                    {boardAccess === "guest"
                      ? "A free account gets one email on Tuesday."
                      : "Instant alerts from saved filters go out until the membership ends. Every live role stays on the board."}
                  </p>
                  <p className="mt-1 text-sm text-[#5F5A6B]">
                    {boardAccess === "guest"
                      ? "Premium sends instant matches from saved filters, and those stop when the membership ends."
                      : "Compass keeps one saved search. The board itself stays open."}
                  </p>
                  {boardAccess === "guest" ? (
                    <Link
                      href={`/auth?from=${encodeURIComponent(boardPath || "/jobs")}`}
                      onClick={(event) => {
                        trackFunnel("signup_started", { from: "search_limit" });
                        if (openPrompt(boardPrompt)) event.preventDefault();
                      }}
                      className="mt-3 inline-flex h-10 items-center rounded-lg bg-teal-600 px-4 text-sm font-medium text-white hover:bg-teal-700"
                    >
                      Create a free account
                    </Link>
                  ) : (
                    <Link
                      href="/upgrade?feature=search"
                      onClick={() => trackFunnel("premium_click", { from: "search_limit" })}
                      className="mt-3 inline-flex h-10 items-center rounded-lg bg-teal-600 px-4 text-sm font-medium text-white hover:bg-teal-700"
                    >
                      See Premium
                    </Link>
                  )}
                </div>
              </div>
            ) : showSearchLimitCta ? (
              <div className="mt-2 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] px-4 py-4">
                <p className="text-sm text-[#5F5A6B] leading-relaxed">
                  {boardAccess === "guest"
                    ? "A free account gets one email on Tuesday. Premium sends instant matches from saved filters, and those stop when the membership ends."
                    : "Instant alerts from saved filters go out until the membership ends. Every live role stays on the board."}
                </p>
                {boardAccess === "guest" ? (
                  <Link
                    href={`/auth?from=${encodeURIComponent(boardPath || "/jobs")}`}
                    onClick={(event) => {
                      trackFunnel("signup_started", { from: "search_limit" });
                      if (openPrompt(boardPrompt)) event.preventDefault();
                    }}
                    className="mt-3 inline-flex h-10 items-center rounded-lg bg-teal-600 px-4 text-sm font-medium text-white hover:bg-teal-700"
                  >
                    Create a free account
                  </Link>
                ) : (
                  <Link
                    href="/upgrade?feature=search"
                    onClick={() => trackFunnel("premium_click", { from: "search_limit" })}
                    className="mt-3 inline-flex h-10 items-center rounded-lg bg-teal-600 px-4 text-sm font-medium text-white hover:bg-teal-700"
                  >
                    See Premium
                  </Link>
                )}
              </div>
            ) : null}

            {filteredAndSorted.length === 0 && catalogSettled && (
              <div className="bg-[#E9E5F0] py-8 rounded-xl text-center border border-dashed border-[#D5CDE3]">
                <p className="text-sm font-medium text-[#5F5A6B]">No matches</p>
                <p className="mt-2 text-base font-semibold text-[#231F33]">
                  {showSavedOnly ? "No saved roles yet." : "No roles match your current filters."}
                </p>
                <p className="mt-2 text-[#5F5A6B] font-medium">
                  Try fewer keywords or reset filters. Or get an email when a matching role is published.
                </p>
                {lockedCategory ? null : (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                  {CATEGORY_HUBS.map((hub) => (
                    <button
                      key={hub.slug}
                      onClick={() => setCategory(hub.slug)}
                      className="cp-hit relative px-3 py-1.5 rounded-full text-xs font-medium text-[#231F33] border border-[#D5CDE3] bg-[#F1EEF7] hover:border-[#0F766E]"
                    >
                      {hub.label}
                    </button>
                  ))}
                </div>
                )}
                <div className="mt-6 flex items-center justify-center gap-3">
                  <button
                    onClick={clearAllFilters}
                    className="h-10 px-4 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-black"
                  >
                    Reset filters
                  </button>
                  <Link
                    href="/alerts"
                    prefetch
                    className="inline-flex h-10 items-center px-4 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 text-sm font-medium hover:bg-indigo-100"
                  >
                    Get email alerts
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
        </div>
      </div>
      {detailOpen && selectedJobId ? (
        <JobDetailPanel
          job={jobs.find((job) => job.id === selectedJobId) || roleCatalog.find((job) => job.id === selectedJobId) || null}
          allJobs={jobs}
          unavailable={unavailableJobId === selectedJobId}
          onClose={closeJobInfo}
          onApply={handleApply}
          onSelectJobId={handleSelectJobId}
          onToggleSave={onToggleBookmark}
          isSaved={(id) => Boolean(user?.savedJobIds?.includes(id))}
          roleCatalog={roleCatalog}
          onLeaveBoard={rememberBoardPlace}
        />
      ) : null}
    </div>
  );
};

export default FindJobs;
