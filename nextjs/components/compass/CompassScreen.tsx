"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import BrandMark from "../BrandMark";
import Compass from "../Compass";
import GlobeGround from "./GlobeGround";
import CompassLanternBoat from "./CompassLanternBoat";
import HomePreviewCard from "../HomePreviewCard";
import JobDetailPanel from "../JobDetailPanel";
import WelcomeFireworks from "./WelcomeFireworks";
import PremiumApplyRoleFromUrl from "../PremiumApplyRoleFromUrl";
import PremiumPlanChoices from "../PremiumPlanChoices";
import PremiumPlanCompare from "../PremiumPlanCompare";
import PremiumSalesIntro from "../PremiumSalesIntro";
import PremiumOnboardSales from "../PremiumOnboardSales";
import { useSupabaseAuth } from "../Providers";
import { authFetch } from "../../lib/authFetch";
import { resolveBoardTier } from "../../lib/boardAccess";
import { WELCOME_CONFIRM_TRIES, WELCOME_CONFIRM_WAIT_MS, rememberWelcomeSession, welcomeSessionId, welcomeUrlWithoutSecrets } from "../../lib/welcomeCheckout";
import { rememberApplyRole } from "../../lib/candidateApply";
import { rememberPremiumFeature } from "../../lib/premiumApplyJob";
import { trackFunnel, trackFunnelOnce } from "../../lib/funnelTrack";
import OnboardMultiSelect from "./OnboardMultiSelect";
import {
  COMPASS_ANY_SENIORITY,
  COMPASS_APPLIED,
  COMPASS_BLOCKERS,
  COMPASS_EVERYWHERE,
  COMPASS_FLOW,
  COMPASS_MATCH_CARDS,
  COMPASS_OPEN_KEY,
  COMPASS_PAY_KEY,
  COMPASS_SIGNUP_HANDOFF,
  COMPASS_LOOKING,
  COMPASS_PAY_BODY,
  COMPASS_PAY_HEADING,
  COMPASS_PREMIUM_BENEFITS,
  COMPASS_PREMIUM_BODY,
  COMPASS_PREMIUM_HEADING,
  COMPASS_TITLES_BODY,
  COMPASS_TITLES_HEADING,
  COMPASS_VALUE_HEADING,
  COMPASS_VALUE_PROCESS,
  COMPASS_VALUE_SUBTITLE,
  COMPASS_FINDING_HEADING,
  COMPASS_BOARD_HEADING,
  COMPASS_BOARD_HINT,
  compassValueBenefits,
  compassAccountCatalogLine,
  compassOpenRoleCount,
  COMPASS_PHASES,
  COMPASS_ROLES,
  COMPASS_SALARY_BANDS,
  COMPASS_SENIORITY,
  COMPASS_EMPLOYMENT,
  COMPASS_WORK,
  compassCheckedTitleIds,
  compassCompanyCallsLine,
  compassJobsHref,
  compassSpecificLocations,
  compassTitlesAfterRoleChange,
  compassTitlesForRoles,
  compassRoleHref,
  compassGivenName,
  compassOpenRoleLine,
  compassEmploymentRowCounts,
  compassMatchJobs,
  compassRefineLine,
  compassToolRowCounts,
  parseCompassAnswers,
  compassMatchesMoreLine,
  compassMatchesHeading,
  compassNeighbor,
  compassPayCount,
  compassPlaceChoices,
  peekCompassPlaceChoices,
  compassRoleCounts,
  compassSalaryCounts,
  compassSearchParams,
  compassSeniorityCounts,
  compassStep,
  compassThinCount,
  compassWorkCounts,
  salaryBandLabel,
  type CompassApplied,
  type CompassBlocker,
  type CompassAnswers,
  type CompassLooking,
  type CompassPlace,
  type CompassRole,
  type CompassSalary,
  type CompassSeniority,
  type CompassStepId,
  type CompassWork,
} from "../../lib/compass";
import type { Job } from "../../types";
import { useCompassAnswers } from "./useCompassAnswers";
import {
  allowCompassIntro,
  compassOnboardResumePath,
  consumeCompassIntroAllow,
  readCompassAccountPayload,
  readCompassProgress,
  readStoredCompassAnswers,
  rememberCompassName,
  rememberCompassStep,
  storedCompassName,
} from "../../lib/compassStore";
import { loadCompassBoard, peekCompassBoard, seedCompassBoard } from "./compassBoard";
import { heroCompanyLine } from "../../lib/heroProof";
import { BOARD_TOOL_GROUPS } from "../../lib/postingTools";
import { warmPage } from "../../lib/warmPage";
import { markCompassSearchPending, pushCompassSearchTab } from "../../lib/searchTabsSync";
import {
  clearSignupPromptReturn,
  compassNeighborSkipping,
  compassStepIsPrefillSkipped,
  readSignupPromptReturn,
  readSignupPromptSkip,
} from "../../lib/signupPrompt";

let stopCompassAuto: (() => void) | null = null;

const MatchSearchContext = createContext<(searching: boolean) => void>(() => {});

function readCompassAnswers() {
  try {
    return readStoredCompassAnswers() ?? "";
  } catch {
    return "";
  }
}

function subscribeCompassAnswers(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function HomeBrand() {
  return (
    <Link
      href="/"
      prefetch
      onClick={() => stopCompassAuto?.()}
      className="inline-flex items-center gap-2 text-lg font-semibold text-[#0D9488]"
    >
      <BrandMark size={36} className="h-9 w-9" />
      CareersPal
    </Link>
  );
}

function CompassHeader({ extra }: { extra?: ReactNode }) {
  return (
    <header className="cp-compass-header absolute left-0 top-0 z-40 flex items-center gap-4 px-4 pt-3 sm:px-6">
      <HomeBrand />
      {extra}
    </header>
  );
}

function PlaneMark({ className = "h-6 w-8" }: { className?: string }) {
  return (
    <svg viewBox="-22 -26 46 36" className={`${className} overflow-visible`} aria-hidden="true">
      <path d="M22 3.6C11 3.6-2 7.2-20 6.8L-12 0-20-6.8C-2-7.2 11-3.6 22-3.6Z" fill="#0D9488" stroke="#083344" strokeWidth="0.9" />
      <path d="M-3 -2 L-3 -24 L14 -2.4 Z" fill="#99f6e4" />
    </svg>
  );
}

function trackPct(index: number, total: number) {
  if (total <= 1) return 0;
  return (index / (total - 1)) * 84;
}

function boatPct(stepId: CompassStepId, index: number, total: number) {
  if (stepId === "benefits") return 84;
  if (stepId === "premium") return 93;
  if (stepId === "welcome") return 100;
  return trackPct(index, total);
}

function LaserMark({ stepId, chestOpen = false, searching = false }: { stepId: CompassStepId; chestOpen?: boolean; searching?: boolean }) {
  const index = Math.max(0, COMPASS_FLOW.findIndex((item) => item.id === stepId));
  const total = COMPASS_FLOW.length;
  const current = COMPASS_FLOW[index];
  const pct = boatPct(stepId, index, total);
  const islandPct = trackPct(Math.max(0, COMPASS_FLOW.findIndex((item) => item.id === "matches")), total);
  const dots = 8;
  return (
    <div
      className="cp-compass-laser relative flex h-14 items-end gap-3 overflow-visible pb-1"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={index + 1}
      aria-valuetext={current?.title || ""}
      aria-label={`Step ${index + 1} of ${total}`}
      aria-busy={searching || undefined}
    >
      <Compass className="mb-0.5 h-7 w-7 shrink-0 text-[#5eead4]" spinning={searching} />
      <span className={`relative h-8 min-w-0 flex-1 overflow-visible ${stepId === "premium" ? "pr-5" : ""}`}>
        <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/20" />
        <span className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-between" aria-hidden="true">
          {Array.from({ length: dots }, (_, dot) => (
            <span key={dot} className={`h-1 w-1 rounded-full ${(dot / (dots - 1)) * 84 <= pct ? "bg-[#5eead4]" : "bg-white/25"}`} />
          ))}
        </span>
        <span className="cp-compass-island pointer-events-none absolute top-1/2 z-[1]" style={{ left: `${islandPct}%` }} aria-hidden="true">
          <IslandMark />
        </span>
        <span className="cp-compass-boat pointer-events-none absolute top-1/2 z-[2] -translate-x-1/2 -translate-y-[95%]" style={{ left: `${pct}%` }} aria-hidden="true">
          <PlaneMark className="h-7 w-9" />
        </span>
        <span className={`absolute right-0 top-1/2 z-[3] -translate-y-1/2 ${stepId === "premium" ? "cp-compass-chest-pulse" : "translate-x-1/2"}`}>
          <ChestMark open={chestOpen} />
        </span>
      </span>
    </div>
  );
}

function IslandMark() {
  return (
    <svg viewBox="0 0 36 42" className="h-10 w-9 overflow-visible" aria-hidden="true">
      <ellipse cx="18" cy="36" rx="15" ry="4.5" fill="#0F766E" />
      <ellipse cx="18" cy="35" rx="11" ry="3" fill="#F6C445" />
      <path d="M18 34.2V18" stroke="#8A5A12" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M18 19.5c-7-2-12 2-14 7 6-1.5 10-1.2 14-3.2z" fill="#34D399" />
      <path d="M18 18.5c7-3 13 1 16 6-6-1-11-1.2-16-3.4z" fill="#6EE7B7" />
      <path d="M18 17.5c-3-8 3-12 6-14-2 6-3.5 9.5-6 14z" fill="#5eead4" />
    </svg>
  );
}

function OnboardCrossfade({ path, children }: { path: string; children: ReactNode }) {
  const [view, setView] = useState({ path, node: children });
  const [phase, setPhase] = useState<"in" | "out">("in");
  if (view.path !== path && phase !== "out") setPhase("out");
  useEffect(() => {
    if (phase !== "out") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => {
      setView({ path, node: children });
      setPhase("in");
    }, reduce ? 0 : 180);
    return () => window.clearTimeout(timer);
  }, [phase, path, children]);
  return <div className={phase === "out" ? "cp-onboard-out" : "cp-onboard-in"}>{phase === "out" ? view.node : children}</div>;
}

export function OnboardFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/onboard";
  const step = COMPASS_FLOW.find((item) => item.path === pathname) || COMPASS_FLOW[0];
  const [welcomeReady, setWelcomeReady] = useState(false);
  const [matching, setMatching] = useState(step.id === "matches");
  useEffect(() => {
    const onReady = () => {
      if (window.location.pathname === "/onboard/welcome") setWelcomeReady(true);
    };
    const onClear = () => setWelcomeReady(false);
    window.addEventListener("cp-welcome-ready", onReady);
    window.addEventListener("cp-welcome-clear", onClear);
    return () => {
      window.removeEventListener("cp-welcome-ready", onReady);
      window.removeEventListener("cp-welcome-clear", onClear);
    };
  }, []);
  const intro = step.id === "open";
  return (
    <MatchSearchContext.Provider value={setMatching}>
    <div data-hide-site-footer data-compass-fit data-compass-tone="dark" className="cp-onboard-frame relative z-[120] min-h-[100dvh] overflow-visible bg-[#1D1935] text-white">
      <div className="cp-onboard-globe" aria-hidden="true">
        <div className="cp-onboard-globe-spin">
          <GlobeGround turn />
        </div>
      </div>
      <CompassHeader />
      <div className={`${step.id === "premium" ? "cp-onboard-sheet " : ""}${step.id === "matches" || step.id === "benefits" || step.id === "premium" ? "cp-onboard-paywall " : ""}cp-onboard-pad relative z-10 mx-auto box-border w-full px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-24 ${step.id === "matches" || step.id === "benefits" || step.id === "premium" ? "max-w-[600px]" : "max-w-[540px]"}`}>
        <div className={`cp-onboard-column w-full${intro ? " cp-onboard-intro" : ""}${intro ? "" : " cp-onboard-pinned"}`}>
          <div className="relative overflow-visible">
            {step.id === "welcome" && welcomeReady ? <WelcomeFireworks /> : null}
            {intro ? null : <LaserMark stepId={step.id} chestOpen={welcomeReady} searching={(step.id === "matches" || step.id === "finding") && matching} />}
          </div>
          {step.id === "benefits" || intro ? <CompassLanternBoat className={intro ? "mt-1" : "mt-2"} compact={step.id === "benefits"} /> : null}
          <div className={`cp-onboard-scroll ${intro ? "mt-4" : step.id === "benefits" || step.id === "premium" || step.id === "matches" ? "mt-4" : "mt-8"}`}>
            <OnboardCrossfade path={pathname}>
              <div className="cp-onboard-copy">{children}</div>
            </OnboardCrossfade>
          </div>
        </div>
      </div>
    </div>
    </MatchSearchContext.Provider>
  );
}

function Choice({
  pressed,
  onClick,
  mark,
  count,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  mark: ReactNode;
  count?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-4 text-left text-base font-medium text-white transition-colors duration-200 ${
        pressed ? "border-[#5eead4]/70 bg-[#0F766E]/35" : "border-white/15 bg-white/5 hover:border-[#5eead4]/50"
      }`}
    >
      <span className="flex w-6 shrink-0 items-center justify-center text-center text-base leading-none text-[#5eead4]" aria-hidden="true">
        {mark}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      {count ? <span className="text-sm font-semibold tabular-nums text-[#D6CDEA]">{count}</span> : null}
    </button>
  );
}

function Actions({
  stepId,
  skipHref,
  onNext,
  onSkip,
}: {
  stepId: CompassStepId;
  skipHref?: string;
  onNext?: () => void;
  onSkip?: () => void;
}) {
  const step = compassStep(stepId);
  const answersNow = typeof window === "undefined" ? null : parseCompassAnswers(readStoredCompassAnswers());
  const skipNow = typeof window === "undefined" ? {} : readSignupPromptSkip();
  const next = step
    ? answersNow
      ? compassNeighborSkipping(stepId, 1, answersNow, skipNow)
      : compassNeighbor(stepId, 1)
    : null;
  const prev = step
    ? answersNow
      ? compassNeighborSkipping(stepId, -1, answersNow, skipNow)
      : compassNeighbor(stepId, -1)
    : null;
  if (!step) return null;
  const skip = next?.path || skipHref || "";
  const quiet = "text-sm font-medium text-white/80 hover:text-white";
  const showSkip = stepId !== "pay" && Boolean(skip);
  return (
    <div>
      {next ? (
        <Link
          href={next.path}
          onClick={() => onNext?.()}
          className="flex h-[50px] w-full items-center justify-center rounded-xl bg-[#0F766E] text-base font-semibold text-white transition-colors duration-200 hover:bg-[#0D9488]"
        >
          {step.next}
        </Link>
      ) : null}
      {prev || showSkip ? (
        <div className="mt-3 flex items-center justify-between">
          {prev ? (
            <Link href={prev.path} className={quiet}>
              Back
            </Link>
          ) : (
            <span />
          )}
          {showSkip ? (
            <Link href={skip} onClick={() => onSkip?.()} className="text-sm font-semibold text-white hover:text-[#5eead4]">
              Skip
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function clearCompassOpen() {
  try {
    sessionStorage.removeItem(COMPASS_OPEN_KEY);
  } catch {
    // A leftover job URL must not survive into the sign-in return.
  }
}

/** Registration returns to matches. A stored job URL would paint /jobs first. */
function rememberSignupHandoff() {
  clearCompassOpen();
  try {
    sessionStorage.setItem("cp_auth_from", COMPASS_SIGNUP_HANDOFF);
    localStorage.setItem("cp_auth_from", COMPASS_SIGNUP_HANDOFF);
  } catch {
    // The sign-in return still carries the same path.
  }
}

async function startMonthCheckout(jobId: string, token: string) {
  rememberApplyRole(jobId);
  try {
    const response = await authFetch(
      "/api/stripe/checkout",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ purpose: "board_access", interval: "month", returnJobId: jobId, cancelTo: "/onboard/premium" }),
      },
      token,
    );
    const data = (await response.json()) as { url?: string };
    if (response.ok && data.url) window.location.assign(data.url);
  } catch {
    // Stay on this Compass step.
  }
}

export default function CompassScreen({
  step: stepId,
  initialBoard,
  salesPreview = false,
  previewCatalog = false,
}: {
  step: CompassStepId;
  initialBoard?: Job[] | null;
  salesPreview?: boolean;
  previewCatalog?: boolean;
}) {
  const step = compassStep(stepId) || COMPASS_FLOW[0];
  const router = useRouter();
  const setMatching = useContext(MatchSearchContext);
  const { profile, accessToken, loading: authLoading, refreshProfile, signInWithGoogle, signInWithEmail } = useSupabaseAuth();
  const { answers, ready, save, accountReady } = useCompassAnswers(accessToken);
  const storedRaw = useSyncExternalStore(subscribeCompassAnswers, readCompassAnswers, () => "");
  const matchAnswers =
    (step.id === "matches" || step.id === "welcome") && !ready && storedRaw
      ? parseCompassAnswers(storedRaw)
      : answers;
  const [email, setEmail] = useState("");
  const [givenName, setGivenName] = useState("");
  const displayName = (profile?.name || "").trim() || givenName;
  const [emailNote, setEmailNote] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [places, setPlaces] = useState<Array<CompassPlace & { count?: number; value?: string }> | null>(() => {
    const cached = peekCompassBoard();
    if (!cached || cached.failed) return null;
    return peekCompassPlaceChoices(cached.jobs);
  });
  const [boardJobs, setBoardJobs] = useState<Job[] | null>(peekCompassBoard()?.jobs ?? (Array.isArray(initialBoard) ? initialBoard : null));
  const [boardFailed, setBoardFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refineOpen, setRefineOpen] = useState(false);
  const [openJobId, setOpenJobId] = useState<string | null>(null);
  const allowIntroRef = useRef(false);

  useEffect(() => {
    const saved = storedCompassName();
    if (saved) setGivenName((current) => current || saved);
  }, []);

  useEffect(() => {
    if (step.id === "open") return;
    rememberCompassStep(step.id);
    if (!accessToken || !accountReady) return;
    const timer = window.setTimeout(() => {
      void authFetch(
        "/api/account",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ compassAnswers: readCompassAccountPayload() }),
        },
        accessToken,
      ).catch(() => {
        // The device copy remains when the account cannot be updated.
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [accessToken, accountReady, step.id]);

  useEffect(() => {
    if (step.id !== "open") {
      allowIntroRef.current = false;
      return;
    }
    if (consumeCompassIntroAllow()) allowIntroRef.current = true;
    if (allowIntroRef.current) return;
    if (authLoading) return;
    if (accessToken && !accountReady) return;
    const progress = readCompassProgress();
    const answersRaw = readStoredCompassAnswers();
    const paid = resolveBoardTier({ signedIn: Boolean(accessToken), role: profile?.role, premiumUntil: profile?.premiumUntil }) === "paid";
    const next = compassOnboardResumePath({ progress, paid, answersRaw });
    if (next !== "/onboard") router.replace(next);
  }, [accessToken, accountReady, authLoading, profile?.premiumUntil, profile?.role, router, step.id]);

  useEffect(() => {
    if (!accessToken || !(profile?.name || "").trim()) return;
    rememberCompassName(profile?.name || "");
  }, [accessToken, profile?.name]);

  useEffect(() => {
    if (!accessToken || authLoading) return;
    const saved = storedCompassName();
    if (!saved || (profile?.name || "").trim()) return;
    void authFetch(
      "/api/account/name",
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: saved }) },
      accessToken,
    )
      .then(() => refreshProfile())
      .catch(() => {
        // The device copy of the name remains when the profile cannot be updated.
      });
  }, [accessToken, authLoading, profile?.name, refreshProfile]);

  useEffect(() => {
    if (step.id !== "ready") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = compassNeighbor("ready", 1);
    const timer = window.setTimeout(() => router.push(next?.path || "/onboard"), reduce ? 400 : 1700);
    const stop = () => window.clearTimeout(timer);
    stopCompassAuto = stop;
    return () => {
      stop();
      if (stopCompassAuto === stop) stopCompassAuto = null;
    };
  }, [router, step.id]);

  const boardQuery =
    step.id === "location" ? "places" : step.id === "pay" ? `pay:${answers.salaryMin ?? ""}` : compassSearchParams(answers).toString();

  useEffect(() => {
    if (Array.isArray(initialBoard) || initialBoard === null) {
      if (Array.isArray(initialBoard)) {
        seedCompassBoard(initialBoard);
        setBoardJobs(initialBoard);
        setBoardFailed(false);
      }
      return;
    }
    let live = true;
    void loadCompassBoard().then((result) => {
      if (!live) return;
      setBoardFailed(result.failed);
      if (!result.failed) setBoardJobs(result.jobs);
    });
    return () => {
      live = false;
    };
  }, [initialBoard]);

  const appliedMatch = useRef("");
  useEffect(() => {
    if (step.id !== "matches") {
      setMatching(false);
      return;
    }
    if (initialBoard === null) {
      setLoading(true);
      setMatching(true);
      return;
    }
    if (!Array.isArray(initialBoard)) {
      setMatching(!failed && total == null);
      return;
    }
    if (!ready && storedRaw === "") {
      setMatching(true);
      return;
    }
    const source = ready ? answers : parseCompassAnswers(storedRaw);
    const key = `${initialBoard.length}:${ready ? "ready" : "stored"}:${ready ? JSON.stringify(answers) : storedRaw}`;
    if (appliedMatch.current !== key) {
      appliedMatch.current = key;
      const matched = compassMatchJobs(initialBoard, source);
      setBoardJobs(initialBoard);
      setFailed(false);
      setLoading(false);
      setJobs(matched.slice(0, COMPASS_MATCH_CARDS));
      setTotal(matched.length);
    }
    setMatching(false);
  }, [answers, failed, initialBoard, ready, setMatching, step.id, storedRaw, total]);

  useEffect(() => {
    if (!ready) return;
    const needsBoard = step.id === "pay" || step.id === "location" || step.id === "matches" || step.id === "account" || step.id === "finding" || step.id === "premium";
    if (!needsBoard) return;
    if (step.id === "matches" && (Array.isArray(initialBoard) || initialBoard === null)) return;
    let cancelled = false;
    const apply = (catalog: Job[]) => {
      if (cancelled) return;
      if (step.id === "location") setPlaces(compassPlaceChoices(catalog));
      else if (step.id === "pay") {
        setCount(compassPayCount(catalog, answers.salaryMin));
        compassPlaceChoices(catalog);
      }
      else {
        const matched = compassMatchJobs(catalog, answers);
        setBoardJobs(catalog);
        setTotal(matched.length);
        setJobs(matched.slice(0, COMPASS_MATCH_CARDS));
      }
      setLoading(false);
      setFailed(false);
    };
    const cached = peekCompassBoard();
    if (cached && !cached.failed) {
      apply(cached.jobs);
      return () => {
        cancelled = true;
      };
    }
    setLoading(true);
    setFailed(false);
    void loadCompassBoard().then((result) => {
      if (cancelled) return;
      if (result.failed) {
        setFailed(true);
        setLoading(false);
        return;
      }
      apply(result.jobs);
    });
    return () => {
      cancelled = true;
    };
  }, [answers, boardQuery, ready, step.id, initialBoard]);

  const patch = (next: Partial<CompassAnswers>) => {
    save({ ...answers, ...next });
    if (accessToken) void pushCompassSearchTab(accessToken);
  };
  const patchMatches = (next: Partial<CompassAnswers>) => {
    save({ ...matchAnswers, ...next });
    if (accessToken) void pushCompassSearchTab(accessToken);
  };
  const goNext = () => {
    const next = compassNeighborSkipping(step.id, 1, answers, readSignupPromptSkip());
    if (next) router.push(next.path);
  };

  useEffect(() => {
    if (!ready) return;
    const skip = readSignupPromptSkip();
    if (!compassStepIsPrefillSkipped(step.id, answers, skip)) return;
    const next = compassNeighborSkipping(step.id, 1, answers, skip);
    if (next) router.replace(next.path);
  }, [answers, ready, router, step.id]);

  useEffect(() => {
    if (step.id !== "matches" || authLoading || !accessToken) return;
    const back = readSignupPromptReturn();
    if (!back) return;
    clearSignupPromptReturn();
    router.replace(back);
  }, [accessToken, authLoading, router, step.id]);

  const openRole = (href: string) => {
    if (accessToken) {
      warmPage(router, href);
      router.push(href);
      return;
    }
    rememberSignupHandoff();
    warmPage(router, COMPASS_SIGNUP_HANDOFF);
    router.push("/onboard/account");
  };

  const registerFrom = () => {
    rememberSignupHandoff();
    warmPage(router, COMPASS_SIGNUP_HANDOFF);
    return COMPASS_SIGNUP_HANDOFF;
  };

  const signInHref = `/auth?role=candidate&from=${encodeURIComponent(COMPASS_SIGNUP_HANDOFF)}`;
  useEffect(() => {
    if (step.id !== "account") return;
    rememberSignupHandoff();
    warmPage(router, COMPASS_SIGNUP_HANDOFF);
    warmPage(router, signInHref);
  }, [router, signInHref, step.id]);

  useEffect(() => {
    if (authLoading) return;
    const grant = typeof window !== "undefined" && /access_token=|refresh_token=|code=|token_hash=/.test(`${window.location.search}${window.location.hash}`);
    if (step.id === "matches" && !accessToken) {
      if (!grant) router.replace("/onboard/account");
      return;
    }
    if (step.id === "name" && !accessToken) router.replace("/onboard/account");
    if (step.id === "name" && accessToken && (profile?.name || "").trim()) router.replace("/onboard/matches");
    if (step.id === "account" && accessToken) {
      rememberSignupHandoff();
      warmPage(router, COMPASS_SIGNUP_HANDOFF);
      router.replace(COMPASS_SIGNUP_HANDOFF);
    }
  }, [accessToken, authLoading, profile?.name, router, step.id]);

  useEffect(() => {
    if (!accessToken) return;
    let jobId = "";
    try {
      jobId = sessionStorage.getItem(COMPASS_PAY_KEY) || "";
      if (jobId) sessionStorage.removeItem(COMPASS_PAY_KEY);
    } catch {
      return;
    }
    if (!jobId) return;
    router.replace(`/upgrade?jobId=${encodeURIComponent(jobId)}&feature=apply`);
  }, [accessToken, router]);

  const toggleWork = (id: CompassWork) => {
    const work = answers.work.includes(id) ? answers.work.filter((item) => item !== id) : [...answers.work, id];
    patch({ work });
  };

  const toggleBlocker = (id: CompassBlocker) => {
    const blockers = answers.blockers.includes(id) ? answers.blockers.filter((item) => item !== id) : [...answers.blockers, id];
    patch({ blockers });
  };

  const findMatches = () => {
    router.push("/onboard/finding");
  };

  const showMatches = () => {
    if (!accessToken) router.push("/onboard/account");
    else if (!(profile?.name || "").trim()) router.push("/onboard/name");
    else router.push("/onboard/matches");
  };

  useEffect(() => {
    if (step.id !== "finding") {
      if (step.id !== "matches") setMatching(false);
      return;
    }
    const waiting = loading || (!failed && !boardFailed && total == null);
    setMatching(waiting);
    if (failed || boardFailed || total == null) return;
    trackFunnelOnce("results_viewed", { count: String(total), zero: total === 0 ? "1" : "0" });
    if (total === 0) {
      trackFunnel("edit_filters", { from: "onboard" });
      router.push("/onboard/work");
    }
    return () => setMatching(false);
  }, [boardFailed, failed, loading, router, setMatching, step.id, total]);

  const saveGivenName = async () => {
    const trimmed = givenName.trim();
    if (trimmed) rememberCompassName(trimmed);
    if (trimmed && accessToken) {
      await authFetch(
        "/api/account/name",
        { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: trimmed }) },
        accessToken,
      );
      await refreshProfile();
    }
    router.push("/onboard/matches");
  };

  const toggleRole = (id: CompassRole) => {
    if (id === "unsure") {
      patch({ roles: answers.roles.includes("unsure") ? [] : ["unsure"], titles: [] });
      return;
    }
    const without = answers.roles.filter((item) => item !== "unsure" && item !== id);
    const roles = answers.roles.includes(id) ? without : [...without, id];
    patch({ roles, titles: compassTitlesAfterRoleChange(answers, roles) });
  };
  const toggleTitle = (id: string) => {
    const current = compassCheckedTitleIds(answers);
    const titles = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    patch({ titles });
  };

  const jobsHref = compassJobsHref(matchAnswers);
  useEffect(() => {
    if (step.id !== "matches" && step.id !== "benefits" && step.id !== "premium" && step.id !== "welcome") return;
    markCompassSearchPending();
    if (accessToken) void pushCompassSearchTab(accessToken);
  }, [accessToken, step.id]);
  useEffect(() => {
    if (step.id !== "matches") return;
    warmPage(router, jobsHref);
    warmPage(router, "/onboard/benefits");
  }, [jobsHref, router, step.id]);
  useEffect(() => {
    if (authLoading) return;
    if (step.id !== "benefits" && step.id !== "premium") return;
    if (resolveBoardTier({ signedIn: Boolean(accessToken), role: profile?.role, premiumUntil: profile?.premiumUntil }) !== "paid") return;
    markCompassSearchPending();
    if (accessToken) void pushCompassSearchTab(accessToken);
  }, [accessToken, authLoading, profile?.premiumUntil, profile?.role, step.id]);
  const visibleJobs = jobs;
  const more = total == null ? null : compassMatchesMoreLine(total, visibleJobs.length);
  const openJob = openJobId ? visibleJobs.find((job) => job.id === openJobId) || jobs.find((job) => job.id === openJobId) || null : null;
  const placeOptions = places || [];
  const selectPlace = (label: string) => {
    if (label === COMPASS_EVERYWHERE) {
      patch({ locations: [COMPASS_EVERYWHERE] });
      return;
    }
    if (answers.locations.some((item) => item.toLowerCase() === label.toLowerCase())) return;
    patch({ locations: [...compassSpecificLocations(answers.locations), label] });
    if (placeOptions.length === 1) goNext();
  };
  const removePlace = (label: string) => {
    patch({ locations: answers.locations.filter((item) => item !== label) });
  };
  const workCounts = boardJobs ? compassWorkCounts(boardJobs) : null;
  const seniorityCounts = boardJobs ? compassSeniorityCounts(boardJobs) : null;
  const salaryCounts = boardJobs ? compassSalaryCounts(boardJobs) : null;
  const roleCounts = boardJobs ? compassRoleCounts(boardJobs) : null;
  const workOptions = workCounts ? COMPASS_WORK.filter((item) => workCounts[item.id] > 0) : COMPASS_WORK;
  const seniorityOptions = seniorityCounts ? COMPASS_SENIORITY.filter((item) => seniorityCounts[item.id] > 0) : COMPASS_SENIORITY;
  const salaryOptions = salaryCounts ? COMPASS_SALARY_BANDS.filter((amount) => salaryCounts[amount] > 0) : COMPASS_SALARY_BANDS;
  const roleOptions = COMPASS_ROLES.filter((item) => item.id === "unsure" || !roleCounts || (roleCounts[item.id] || 0) > 0);
  const titleOptions = compassTitlesForRoles(answers.roles);
  const checkedTitles = new Set(compassCheckedTitleIds(answers));

  if (step.id === "open") return <OpeningScreen />;
  if (step.id === "start") return <StageScreen title={step.title} />;
  if (step.id === "benefits") return <BenefitsStep name={displayName} answers={matchAnswers} />;
  if (step.id === "welcome") {
    return (
      <WelcomeStep
        name={displayName}
        jobsHref={jobsHref}
        accessToken={accessToken}
        authLoading={authLoading}
        paid={resolveBoardTier({ signedIn: Boolean(accessToken), role: profile?.role, premiumUntil: profile?.premiumUntil }) === "paid"}
        profileReady={!authLoading && (!accessToken || Boolean(profile))}
      />
    );
  }
  if (step.id === "premium") {
    return (
      <PremiumOffer
        stepPath={step.path}
        jobsHref={jobsHref}
        matchCount={total}
        matchFailed={failed || boardFailed}
        matchReady={ready}
        matchJobs={jobs}
        salesPreview={salesPreview}
        previewCatalog={previewCatalog}
      />
    );
  }

  const matchesOnScreen = step.id === "matches" || step.id === "account";
  const specificPlaces = compassSpecificLocations(answers.locations);

  return (
        <div className={`relative ${step.id === "location" || step.id === "role" ? "cp-compass-picker" : ""} ${step.id === "matches" ? "cp-compass-can-scroll" : ""}`}>

        {step.id === "work" ? (
          <Question title={step.title} hint="Choose any that apply.">
            {workOptions.map((item) => (
              <Choice
                key={item.id}
                mark={item.mark}
                count={workCounts ? compassThinCount(workCounts[item.id]) : ""}
                pressed={answers.work.includes(item.id)}
                onClick={() => {
                  toggleWork(item.id);
                  if (workOptions.length === 1) goNext();
                }}
              >
                {item.label}
              </Choice>
            ))}
          </Question>
        ) : null}

        {step.id === "seniority" ? (
          <Question title={step.title}>
            {answers.seniority == null ? (
              <Choice
                mark="✦"
                pressed={false}
                onClick={() => {
                  patch({ seniority: null });
                  goNext();
                }}
              >
                {COMPASS_ANY_SENIORITY}
              </Choice>
            ) : null}
            {seniorityOptions.map((item) => (
              <Choice
                key={item.id}
                mark={item.mark}
                count={seniorityCounts ? compassThinCount(seniorityCounts[item.id]) : ""}
                pressed={answers.seniority === item.id}
                onClick={() => {
                  patch({ seniority: item.id as CompassSeniority });
                  goNext();
                }}
              >
                {item.label}
              </Choice>
            ))}
          </Question>
        ) : null}

        {step.id === "salary" ? (
          <Question title={step.title} hint="USD, the same floors as the jobs board.">
            {salaryOptions.map((amount) => (
              <Choice
                key={amount}
                mark="💵"
                count={salaryCounts ? compassThinCount(salaryCounts[amount]) : ""}
                pressed={answers.salaryMin === amount}
                onClick={() => {
                  patch({ salaryMin: amount as CompassSalary });
                  goNext();
                }}
              >
                {salaryBandLabel(amount)}
              </Choice>
            ))}
          </Question>
        ) : null}

        {step.id === "pay" ? (
          <div>
            <h1 className="font-semibold leading-snug text-white">{COMPASS_PAY_HEADING}</h1>
            <p className="mt-3 text-base leading-6 text-[#D6CDEA]">{COMPASS_PAY_BODY}</p>
            <p className="mt-4 text-base font-semibold leading-6 text-white">
              {failed ? (
                "The board count is unavailable right now."
              ) : !ready || loading || count == null ? (
                "Counting roles at this pay"
              ) : answers.salaryMin ? (
                <>
                  <span className="text-[#5eead4]">{count.toLocaleString("en-US")}</span>{" "}
                  {count === 1 ? "matching role lists" : "matching roles list"} ${Math.round(answers.salaryMin / 1000)}k or more.
                </>
              ) : (
                <>
                  <span className="text-[#5eead4]">{count.toLocaleString("en-US")}</span>{" "}
                  {count === 1 ? "role is" : "roles are"} on the board.
                </>
              )}
            </p>
            {loading ? <p className="sr-only">Loading the public role count</p> : null}
          </div>
        ) : null}

        {step.id === "location" ? (
          <Question title={step.title} hint="Skip or leave this empty to include every location. Choosing Everywhere does the same." fill>
            {placeOptions.length === 0 ? <p className="text-sm text-[#D6CDEA]">{failed || boardFailed ? "Places from the board are unavailable." : "Loading places from the board."}</p> : null}
            <OnboardMultiSelect
              name="Location"
              placeholder="Type a location"
              placeholderMore="Add another location..."
              selectedLabel="Selected locations"
              options={[
                ...(specificPlaces.length === 0
                  ? [{ id: COMPASS_EVERYWHERE, label: COMPASS_EVERYWHERE, icon: "globe" as const }]
                  : []),
                ...placeOptions.map((place) => ({
                  id: place.value || place.label,
                  label: place.label,
                })),
              ]}
              selected={answers.locations}
              onSelect={selectPlace}
              onRemove={removePlace}
            />
          </Question>
        ) : null}

        {step.id === "role" ? (
          <Question title={step.title} hint="Skip or leave this empty to include every role. Or pick a starting role." fill>
            <OnboardMultiSelect
              name="Role"
              placeholder="Type a role"
              placeholderMore="Add another role..."
              selectedLabel="Selected roles"
              options={roleOptions.map((item) => ({
                id: item.id,
                label: item.label,
                mark: item.mark,
                count: item.id === "unsure" || !roleCounts ? "" : compassThinCount(roleCounts[item.id] || 0),
              }))}
              selected={answers.roles}
              onSelect={(id) => {
                toggleRole(id as CompassRole);
                if (roleOptions.length === 1) goNext();
              }}
              onRemove={(id) => toggleRole(id as CompassRole)}
            />
            {titleOptions.length > 0 ? (
              <div className="mt-4">
                <h2 className="font-semibold leading-snug text-white">{COMPASS_TITLES_HEADING}</h2>
                <p className="mt-2 text-sm leading-6 text-[#D6CDEA]">{COMPASS_TITLES_BODY}</p>
                <div className="mt-3 space-y-2">
                  {titleOptions.map((item) => {
                    const active = checkedTitles.has(item.id);
                    return (
                      <label
                        key={item.id}
                        className={`flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border px-4 text-left text-base font-medium text-white transition-colors duration-200 ${
                          active ? "border-[#5eead4]/70 bg-[#0F766E]/35" : "border-white/15 bg-white/5 hover:border-[#5eead4]/50"
                        }`}
                      >
                        <span className="flex w-6 shrink-0 items-center justify-center">
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleTitle(item.id)}
                            className="h-3.5 w-3.5 accent-[#0D9488]"
                          />
                        </span>
                        <span className="min-w-0 flex-1">{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </Question>
        ) : null}

        {step.id === "ready" ? (
          <div className="text-center">
            <div className="cp-compass-ready">
              <Compass className="mx-auto h-24 w-24 text-[#0F766E]" oriented />
            </div>
            <h1 className="mt-4 font-semibold tracking-tight text-white">Your search is set.</h1>
            <p className="mt-4 text-sm text-[#D6CDEA]">Saved on this device.</p>
          </div>
        ) : null}

        {step.id === "looking" ? (
          <Question title={step.title}>
            {COMPASS_LOOKING.map((item) => (
              <Choice
                key={item.id}
                mark={item.mark}
                pressed={answers.looking === item.id}
                onClick={() => {
                  patch({ looking: item.id as CompassLooking });
                  goNext();
                }}
              >
                {item.label}
              </Choice>
            ))}
          </Question>
        ) : null}

        {step.id === "applied" ? (
          <Question title={step.title}>
            {COMPASS_APPLIED.map((item) => (
              <Choice
                key={item.id}
                mark={item.mark}
                pressed={answers.applied === item.id}
                onClick={() => {
                  patch({ applied: item.id as CompassApplied });
                  goNext();
                }}
              >
                {item.label}
              </Choice>
            ))}
          </Question>
        ) : null}

        {step.id === "board" ? (
          <Question title={COMPASS_BOARD_HEADING} hint={COMPASS_BOARD_HINT}>
            {COMPASS_BLOCKERS.map((item) => (
              <Choice key={item.id} mark={<BlockerIcon name={item.icon} />} pressed={answers.blockers.includes(item.id)} onClick={() => toggleBlocker(item.id)}>
                {item.label}
              </Choice>
            ))}
          </Question>
        ) : null}

        {step.id === "value" ? (
          <ValueStep blockers={answers.blockers} onFind={findMatches} />
        ) : null}

        {step.id === "finding" ? (
          <FindingStep
            answers={answers}
            loading={loading || (!failed && total == null)}
            failed={failed || boardFailed}
            ready={!failed && !boardFailed && total != null && total > 0}
            onRetry={() => {
              setFailed(false);
              setBoardFailed(false);
              setLoading(true);
              void loadCompassBoard().then((result) => {
                if (result.failed) {
                  setFailed(true);
                  setLoading(false);
                  return;
                }
                const matched = compassMatchJobs(result.jobs, answers);
                setBoardJobs(result.jobs);
                setJobs(matched.slice(0, COMPASS_MATCH_CARDS));
                setTotal(matched.length);
                setLoading(false);
                trackFunnelOnce("results_viewed", { count: String(matched.length), zero: matched.length === 0 ? "1" : "0" });
                if (matched.length === 0) {
                  trackFunnel("edit_filters", { from: "onboard" });
                  router.push("/onboard/work");
                }
              });
            }}
            onShow={showMatches}
          />
        ) : null}

        {matchesOnScreen ? (
          <div className="cp-compass-matches mt-8">
            {step.id === "matches" ? (
              <div>
                {failed ? (
                  <h1 className="text-center font-semibold tracking-tight text-white">The matching roles are unavailable right now.</h1>
                ) : loading || total == null ? (
                  <h1 className="text-center font-semibold tracking-tight text-white">Matching roles</h1>
                ) : total === 0 ? (
                  <h1 className="text-center font-semibold tracking-tight text-white">No exact matches yet</h1>
                ) : (
                  <>
                    <h1 className="cp-matches-headline text-center font-semibold tracking-tight text-white">
                      {compassMatchesHeading(displayName)}
                    </h1>
                    <p className="mt-3 text-center text-5xl font-semibold leading-none text-[#5eead4]">{total.toLocaleString("en-US")}</p>
                    <p className="mt-2 text-center text-sm leading-5 text-[#D6CDEA]">
                      {total === 1 ? "Open role matching your preferences" : "Open roles matching your preferences"}
                    </p>
                  </>
                )}
                <FilterChips answers={matchAnswers} />
                <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                  <Link href="/onboard/work" onClick={() => trackFunnel("edit_filters", { from: "onboard" })} className="inline-flex text-sm font-semibold text-[#5eead4]">
                    Edit filters
                  </Link>
                  <button
                    type="button"
                    aria-expanded={refineOpen}
                    onClick={() => setRefineOpen((open) => !open)}
                    className="text-sm font-semibold text-[#5eead4]"
                  >
                    Refine your matches
                  </button>
                </div>
                {refineOpen ? (
                  <RefineMatches jobs={boardJobs} answers={matchAnswers} onChange={patchMatches} />
                ) : null}
                {failed ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFailed(false);
                      setLoading(true);
                      void loadCompassBoard().then((result) => {
                        if (result.failed) {
                          setFailed(true);
                          setLoading(false);
                          return;
                        }
                        const matched = compassMatchJobs(result.jobs, matchAnswers);
                        setBoardJobs(result.jobs);
                        setJobs(matched.slice(0, COMPASS_MATCH_CARDS));
                        setTotal(matched.length);
                        setLoading(false);
                      });
                    }}
                    className="mt-3 block text-sm font-semibold text-white"
                  >
                    Retry
                  </button>
                ) : null}
                {step.id === "matches" && !failed && total == null ? (
                  <Compass className="mx-auto mt-10 h-16 w-16 text-[#5eead4]" spinning />
                ) : null}
              </div>
            ) : null}
            {step.id === "account" ? (
              <div className="cp-compass-register text-center">
                <h1 className="font-semibold tracking-tight text-white">
                  {failed
                    ? "The board count is unavailable right now."
                    : total == null
                      ? "Checking your matches"
                      : total === 1
                        ? "We found 1 job for you."
                        : `We found ${total.toLocaleString("en-US")} jobs for you.`}
                </h1>
                {!failed && total != null && boardJobs ? (
                  <p className="mt-1 text-sm leading-5 text-[#D6CDEA]">{compassAccountCatalogLine(compassOpenRoleCount(boardJobs))}</p>
                ) : null}
                <p className="mt-2 text-sm leading-5 text-[#D6CDEA]">Create a free account to see your personal feed and save your search.</p>
                <p className="mt-2 text-sm leading-5 text-[#D6CDEA]">Browsing is free.</p>
              </div>
            ) : null}
            {step.id === "matches" && visibleJobs.length > 0 ? (
              <div className="cp-compass-jobs cp-job-stack mt-4">
                {visibleJobs.map((job) => (
                  <div key={job.id} className="cp-job-slot">
                    <HomePreviewCard
                      job={job}
                      layout="compass"
                      hideApply
                      note={compassCompanyCallsLine(job, matchAnswers)}
                      href={compassRoleHref(answers, job.id)}
                      onOpen={() => setOpenJobId(job.id)}
                      selected={openJobId === job.id}
                    />
                  </div>
                ))}
              </div>
            ) : null}

            {step.id === "matches" && more ? (
              <p className="mt-4 text-center text-sm text-[#D6CDEA]">{more}</p>
            ) : null}

            {step.id === "account" ? (
              <div className="mx-auto mt-4 w-full max-w-[500px] text-center">
              <AccountBox
                email={profile?.email || ""}
                draft={email}
                note={emailNote}
                busy={signingIn}
                onDraft={setEmail}
                onGoogle={() => {
                  setSigningIn(true);
                  void signInWithGoogle({ role: "candidate", from: registerFrom() });
                }}
                onEmail={async (event) => {
                  event.preventDefault();
                  if (!email.trim()) return;
                  setSigningIn(true);
                  setEmailNote("");
                  try {
                    const result = await signInWithEmail(email.trim(), { role: "candidate", from: registerFrom() });
                    setEmailNote(result.error || "Check your email for a sign-in link.");
                  } finally {
                    setSigningIn(false);
                  }
                }}
              />
              <Link
                href={signInHref}
                onClick={() => {
                  rememberSignupHandoff();
                  warmPage(router, COMPASS_SIGNUP_HANDOFF);
                }}
                className="mt-4 inline-flex min-h-12 items-center justify-center text-sm font-semibold text-[#5eead4]"
              >
                Already have an account? Sign in
              </Link>
              <Link
                href={jobsHref}
                onClick={() => {
                  markCompassSearchPending();
                  trackFunnelOnce("continue_free", { from: "onboard" });
                }}
                className="inline-flex min-h-12 w-full items-center justify-center text-sm font-semibold text-[#5eead4]"
              >
                Continue browsing for free
              </Link>
              </div>
            ) : null}
            {step.id === "matches" && total != null && total > 0 ? (
              <div className="mt-6">
                <Link
                  href="/onboard/benefits"
                  className="flex h-[50px] w-full items-center justify-center rounded-xl bg-[#0F766E] text-base font-semibold text-white transition-colors duration-200 hover:bg-[#0D9488]"
                >
                  Continue →
                </Link>
              </div>
            ) : null}
            {step.id === "matches" && openJob ? (
              <JobDetailPanel
                job={openJob}
                allJobs={boardJobs || visibleJobs}
                onClose={() => setOpenJobId(null)}
                compassOnboard
                onContinue={() => router.push("/onboard/benefits")}
              />
            ) : null}
          </div>
        ) : null}
        {step.id === "name" ? (
          <div>
            <h1 className="font-semibold tracking-tight text-white">What should we call you?</h1>
            <p className="mt-2 text-sm text-[#D6CDEA]">Optional. Skip still opens your matches.</p>
            <label className="mt-5 block text-sm font-medium text-white" htmlFor="compass-name">
              First name
            </label>
            <input
              id="compass-name"
              value={givenName}
              autoComplete="given-name"
              onChange={(event) => {
                const next = event.target.value;
                setGivenName(next);
                rememberCompassName(next);
              }}
              className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-base text-white outline-none focus:border-[#5eead4]"
            />
            <button type="button" onClick={() => void saveGivenName()} className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-[#0F766E] text-base font-semibold text-white">
              View my matches
            </button>
            <button type="button" onClick={() => router.push("/onboard/matches")} className="mt-3 flex h-12 w-full items-center justify-center text-sm font-medium text-white/80">
              Skip for now
            </button>
          </div>
        ) : null}
        {step.id === "value" || step.id === "finding" || step.id === "account" || step.id === "name" || step.id === "matches" ? null : (
        <div className="mt-6">
          <Actions
            stepId={step.id}
            skipHref={jobsHref}
            onNext={
              step.id === "location" && specificPlaces.length === 0
                ? () => save({ ...answers, locations: [COMPASS_EVERYWHERE] })
                : step.id === "role" && answers.roles.some((id) => id !== "unsure") && answers.titles == null
                  ? () => save({ ...answers, titles: compassTitlesForRoles(answers.roles).map((item) => item.id) })
                  : undefined
            }
            onSkip={
              step.id === "location"
                ? () => save({ ...answers, locations: [COMPASS_EVERYWHERE] })
                : step.id === "role"
                  ? () => save({ ...answers, roles: [], titles: [] })
                  : step.id === "board"
                    ? () => save({ ...answers, blockers: [] })
                    : step.id === "work"
                      ? () => save({ ...answers, work: [] })
                      : step.id === "seniority"
                        ? () => save({ ...answers, seniority: null })
                        : step.id === "salary"
                          ? () => save({ ...answers, salaryMin: null })
                          : step.id === "looking"
                            ? () => save({ ...answers, looking: null })
                            : step.id === "applied"
                              ? () => save({ ...answers, applied: null })
                              : undefined
            }
          />
        </div>
        )}
    </div>
  );
}

const LIT_BUTTON =
  "inline-flex h-[50px] w-full items-center justify-center rounded-xl bg-[#0F766E] text-base font-semibold text-white shadow-[0_0_0_1px_rgba(15,118,110,0.7),0_0_16px_rgba(13,148,136,0.28)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]";

function BenefitMark({ name }: { name: "link" | "bell" | "building" }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      {name === "link" ? (
        <path d="M14 4H4V20H20V11M10 14L21 3M14 3H21V10" />
      ) : name === "building" ? (
        <path d="M4 20V6.5A1.5 1.5 0 0 1 5.5 5H14v15M14 9h4.5A1.5 1.5 0 0 1 20 10.5V20M8 9h2M8 13h2M8 17h2M16 13h1.5M16 17h1.5M3 20h18" />
      ) : (
        <path d="M3 17H21Q18 14 18 9A6 6 0 0 0 6 9Q6 14 3 17M10 20Q12 23 14 20" />
      )}
    </svg>
  );
}

function BenefitsStep({ name, answers }: { name: string; answers: CompassAnswers }) {
  const router = useRouter();
  const who = compassGivenName(name);
  const role = answers.roles.find((id) => id !== "unsure");
  const roleLabel = COMPASS_ROLES.find((item) => item.id === role)?.label || "";
  const notice = roleLabel
    ? `A new ${roleLabel} opportunity matches your search.`
    : "A new opportunity matches your search.";
  const cards = [
    { icon: "bell" as const, title: "Instant matching alerts", text: "Get notified when new matching jobs are added." },
    { icon: "building" as const, title: "Follow your favorite companies", text: "Track unlimited companies with Premium." },
    { icon: "link" as const, title: "Direct application links", text: "Apply on the employer's website." },
  ];
  useEffect(() => {
    warmPage(router, "/onboard/premium");
  }, [router]);
  return (
    <div className="cp-compass-paywall text-center">
      <h1 className="break-words font-semibold tracking-tight text-white">
        {who ? `${who}, your search doesn't have to stop here.` : "Your search doesn't have to stop here."}
      </h1>
      <p className="mx-auto mt-2 max-w-[460px] text-sm leading-5 text-[#D6CDEA]">
        Let CareersPal notify you when new roles match your preferences.
      </p>
      <aside className="mt-4 flex items-center gap-3 rounded-xl border border-[#5eead4]/45 bg-[#1b2c38] px-3 py-2.5 text-left shadow-[0_0_16px_rgba(13,148,136,0.18)]">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#19464f] text-[#6bebd8]">
          <BenefitMark name="bell" />
        </span>
        <span>
          <span className="block text-[11px] font-semibold text-[#5eead4]">Example Premium notification</span>
          <span className="mt-0.5 block text-sm font-semibold leading-5 text-white">{notice}</span>
          <span className="block text-xs leading-4 text-[#cbc9de]">Based on your saved filters.</span>
        </span>
      </aside>
      <ul className="mt-3 grid gap-2 text-left">
        {cards.map((card) => (
          <li key={card.title} className="flex items-center gap-3 rounded-xl border border-[#46415f] bg-gradient-to-br from-[#322e4d] to-[#25223f] px-3 py-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#19464f] text-[#6bebd8]">
              <BenefitMark name={card.icon} />
            </span>
            <span>
              <span className="block text-sm font-semibold text-white">{card.title}</span>
              <span className="mt-0.5 block text-xs leading-4 text-[#cbc9de]">{card.text}</span>
            </span>
          </li>
        ))}
      </ul>
      <Link href="/onboard/premium" className={`${LIT_BUTTON} mt-4`}>
        I&apos;m Ready
      </Link>
    </div>
  );
}

function WelcomeStep({
  name,
  jobsHref,
  accessToken,
  authLoading,
  paid,
  profileReady,
}: {
  name: string;
  jobsHref: string;
  accessToken: string | null;
  authLoading: boolean;
  paid: boolean;
  profileReady: boolean;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<"confirming" | "ready" | "delayed" | "foreign">("confirming");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    return () => {
      window.dispatchEvent(new Event("cp-welcome-clear"));
    };
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    const next = welcomeUrlWithoutSecrets(window.location.href);
    if (`${window.location.pathname}${window.location.search}` !== next || window.location.hash) {
      window.history.replaceState(null, "", next);
    }
  }, [accessToken]);

  useEffect(() => {
    if (authLoading || !profileReady) return;
    const stayPaidWelcome = () => {
      setPhase("ready");
      window.dispatchEvent(new Event("cp-welcome-ready"));
    };
    const params = new URLSearchParams(window.location.search);
    const sessionId = welcomeSessionId(window.location.search);
    const grant = /access_token=|refresh_token=|code=|token_hash=/.test(`${window.location.search}${window.location.hash}`);
    if (!accessToken) {
      if (grant) return;
      const from = `${window.location.pathname}${window.location.search}`;
      router.replace(`/auth?role=candidate&from=${encodeURIComponent(from)}`);
      return;
    }
    if (sessionId.startsWith("cs_")) {
      rememberWelcomeSession(sessionId);
      if (params.get("session_id") !== sessionId) {
        window.history.replaceState(null, "", welcomeUrlWithoutSecrets(`${window.location.origin}/onboard/welcome?session_id=${encodeURIComponent(sessionId)}`));
      }
    } else if (paid) {
      stayPaidWelcome();
      return;
    } else {
      router.replace("/onboard/premium");
      return;
    }
    let cancelled = false;
    let timer = 0;
    let tries = 0;
    const tick = async () => {
      try {
        const response = await authFetch(`/api/stripe/welcome?session_id=${encodeURIComponent(sessionId)}`, {}, accessToken);
        const data = (await response.json()) as { state?: string };
        if (cancelled) return;
        if (response.status === 401 || data.state === "signed_out") {
          const from = `${window.location.pathname}${window.location.search}`;
          router.replace(`/auth?role=candidate&from=${encodeURIComponent(from)}`);
          return;
        }
        if (data.state === "ready") {
          setPhase("ready");
          trackFunnelOnce("purchase", { from: "onboard" });
          window.dispatchEvent(new Event("cp-welcome-ready"));
          return;
        }
        if (data.state === "foreign") {
          setPhase("foreign");
          return;
        }
        if (data.state === "unpaid" || data.state === "missing") {
          if (paid) {
            setPhase("ready");
            window.dispatchEvent(new Event("cp-welcome-ready"));
            return;
          }
          router.replace("/onboard/premium");
          return;
        }
        tries += 1;
        if (tries >= WELCOME_CONFIRM_TRIES) {
          setPhase("delayed");
          return;
        }
        timer = window.setTimeout(() => void tick(), WELCOME_CONFIRM_WAIT_MS);
      } catch {
        if (cancelled) return;
        tries += 1;
        if (tries >= WELCOME_CONFIRM_TRIES) setPhase("delayed");
        else timer = window.setTimeout(() => void tick(), WELCOME_CONFIRM_WAIT_MS);
      }
    };
    void tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [accessToken, attempt, authLoading, paid, profileReady, router]);

  if (phase === "foreign") {
    return (
      <div className="text-center">
        <h1 className="font-semibold tracking-tight text-white">This payment is on a different account.</h1>
        <Link href="/onboard/premium" className={`${LIT_BUTTON} mt-6`}>
          Back to Premium plans
        </Link>
      </div>
    );
  }
  if (phase !== "ready") {
    return (
      <div className="text-center" aria-live="polite">
        <h1 className="font-semibold tracking-tight text-white">{phase === "delayed" ? "We could not confirm this payment yet." : "Confirming your payment…"}</h1>
        {phase === "delayed" ? (
          <div className="mt-6">
            <button type="button" onClick={() => { setPhase("confirming"); setAttempt((value) => value + 1); }} className={LIT_BUTTON}>
              Retry
            </button>
            <a href="mailto:support@careerspal.com" className="mt-3 inline-flex min-h-12 w-full items-center justify-center text-sm font-semibold text-[#5eead4]">
              Contact support
            </a>
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <div className="text-center">
      <p className="text-[11px] font-bold tracking-[0.16em] text-[#5eead4]">✓ &nbsp; PREMIUM ACTIVE</p>
      <h1 className="mt-3 break-words font-semibold tracking-tight text-white">
        {compassGivenName(name) ? (
          <>
            Congratulations, <span className="text-[#5eead4]">{compassGivenName(name)}!</span>
          </>
        ) : (
          "Congratulations!"
        )}
        <br />
        <span className="text-[#5eead4]">Welcome aboard.</span>
      </h1>
      <p className="mx-auto mt-3 max-w-[460px] text-sm leading-6 text-[#D6CDEA]">Thank you for supporting our work at CareersPal. We&apos;re glad you&apos;re here.</p>
      <p className="mx-auto mt-3 max-w-[460px] text-sm leading-6 text-[#D6CDEA]">
        Instant alerts from your saved filters are on until the membership ends. The board itself stays open. Apply is on the company site.
      </p>
      <p className="mx-auto mt-3 max-w-[460px] text-sm leading-6 text-[#D6CDEA]">We hope you find the right role soon. Good luck with your search!</p>
      <Link href={jobsHref} onClick={() => markCompassSearchPending()} className={`${LIT_BUTTON} mt-4`}>
        Continue
      </Link>
      <button type="button" onClick={() => window.dispatchEvent(new Event("cp-welcome-replay"))} className="cp-welcome-replay inline-flex min-h-12 w-full items-center justify-center text-sm font-semibold text-[#5eead4] motion-reduce:hidden">
        Replay celebration
      </button>
    </div>
  );
}

function PremiumOffer({
  stepPath,
  jobsHref,
  matchCount,
  matchFailed,
  matchReady,
  matchJobs,
  salesPreview,
  previewCatalog,
}: {
  stepPath: string;
  jobsHref: string;
  matchCount: number | null;
  matchFailed: boolean;
  matchReady: boolean;
  matchJobs: Job[];
  salesPreview: boolean;
  previewCatalog: boolean;
}) {
  const back = compassNeighbor("premium", -1);
  const showMatchResult = matchReady && !matchFailed && matchCount != null;
  const matchTitle =
    matchCount == null
      ? ""
      : matchCount <= 0
        ? "Your search is ready."
        : matchCount === 1
          ? "1 matching role found"
          : `${matchCount.toLocaleString("en-US")} matching roles found`;
  useEffect(() => {
    rememberPremiumFeature("matching");
    trackFunnelOnce("upgrade_viewed", { from: "onboard" });
  }, []);
  if (salesPreview) {
    return (
      <PremiumOnboardSales
        jobs={matchJobs}
        matchingCount={matchCount}
        matchFailed={matchFailed}
        matchReady={matchReady}
        jobsHref={jobsHref}
        signInFrom={stepPath}
        previewCatalog={previewCatalog}
      />
    );
  }
  return (
    <div className="cp-compass-paywall text-center">
      <PremiumApplyRoleFromUrl />
      <PremiumSalesIntro
        headingAs="h1"
        titleClassName="mx-auto max-w-[560px] font-semibold tracking-tight text-white"
        heading={COMPASS_PREMIUM_HEADING}
        subheading={COMPASS_PREMIUM_BODY}
      />
      {showMatchResult ? (
        <aside className="cp-premium-fact mx-auto mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1.5" aria-label="Compass match result">
          <span className="text-[#5eead4]" aria-hidden="true">✓</span>
          <p className="text-sm font-semibold tracking-tight text-white">{matchTitle}</p>
        </aside>
      ) : matchFailed ? (
        <p className="mt-3 text-center text-sm font-semibold text-[#5eead4]" aria-live="polite">
          The matching roles are unavailable right now.
        </p>
      ) : null}
      <ul className="mx-auto mt-3 grid max-w-[560px] grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-x-4" aria-label="Premium benefits">
        {COMPASS_PREMIUM_BENEFITS.map((item) => (
          <li key={item} className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-xs font-medium text-white">
            <span className="text-[#5eead4]" aria-hidden="true">✓</span>
            {item}
          </li>
        ))}
      </ul>
      <div className="mt-3">
        <PremiumPlanChoices from="onboard" signInFrom={stepPath} layout="offer" compact cancelTo="/onboard/premium?feature=matching" />
      </div>
      <PremiumPlanCompare className="mt-4" collapsed />
      <div className="mt-4 flex flex-col gap-2">
        <Link
          href={jobsHref}
          onClick={() => {
            markCompassSearchPending();
            trackFunnelOnce("continue_free", { from: "onboard" });
          }}
          className="inline-flex h-[50px] w-full items-center justify-center rounded-xl border border-white/55 bg-transparent text-base font-semibold text-white"
        >
          Continue with Free
        </Link>
        <Link href={back?.path || "/onboard/benefits"} className="inline-flex min-h-10 items-center justify-center text-sm font-medium text-[#D6CDEA] hover:text-white">
          Back
        </Link>
      </div>
    </div>
  );
}

function FilterChips({ answers }: { answers: CompassAnswers }) {
  const chips = [
    ...answers.roles.filter((id) => id !== "unsure").map((id) => ({ key: `role:${id}`, label: COMPASS_ROLES.find((item) => item.id === id)?.label || "" })),
    ...answers.work.map((id) => ({ key: `work:${id}`, label: id === "remote" ? "Remote" : "Hybrid" })),
    answers.seniority
      ? { key: `seniority:${answers.seniority}`, label: COMPASS_SENIORITY.find((item) => item.id === answers.seniority)?.label || "" }
      : { key: "", label: "" },
    answers.salaryMin ? { key: `salary:${answers.salaryMin}`, label: `Min $${Math.round(answers.salaryMin / 1000)}k` } : { key: "", label: "" },
    ...compassSpecificLocations(answers.locations).map((label) => ({ key: `place:${label}`, label })),
    ...answers.tools.map((label) => ({ key: `tool:${label}`, label })),
    ...answers.employment.map((label) => ({ key: `employment:${label}`, label })),
  ].filter((chip) => chip.label);
  if (chips.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-wrap justify-center gap-2">
      {chips.map((chip) => (
        <li key={chip.key} className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white">
          {chip.label}
        </li>
      ))}
    </ul>
  );
}

const TOOL_CAP = 8;

function RefineMatches({
  jobs,
  answers,
  onChange,
}: {
  jobs: Job[] | null;
  answers: CompassAnswers;
  onChange: (next: Partial<CompassAnswers>) => void;
}) {
  if (!jobs) return null;
  const remaining = compassMatchJobs(jobs, answers).length;
  const toolCounts = compassToolRowCounts(jobs, answers);
  const employmentCounts = compassEmploymentRowCounts(jobs, answers);
  const liveTools = BOARD_TOOL_GROUPS.flatMap((group) => group.tools.filter((name) => (toolCounts[name] || 0) > 0));
  const liveEmployment = COMPASS_EMPLOYMENT.filter((type) => (employmentCounts[type] || 0) > 0);
  const showClear = answers.tools.length > 0 || answers.employment.length > 0;
  const toggleTool = (name: string) => {
    if (answers.tools.includes(name)) {
      onChange({ tools: answers.tools.filter((item) => item !== name) });
      return;
    }
    if (answers.tools.length >= TOOL_CAP) return;
    onChange({ tools: [...answers.tools, name] });
  };
  const toggleEmployment = (type: string) => {
    const next = answers.employment.includes(type)
      ? answers.employment.filter((item) => item !== type)
      : [...answers.employment, type];
    onChange({ employment: next });
  };
  return (
    <div className="mt-6">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-white">{compassRefineLine(remaining)}</p>
        {showClear ? (
          <button
            type="button"
            onClick={() => onChange({ tools: [], employment: [] })}
            className="text-sm font-medium text-white/70 hover:text-white"
          >
            Clear
          </button>
        ) : null}
      </div>
      {liveTools.length === 0 ? (
        <p className="mt-4 text-sm text-[#D6CDEA]">None of the remaining roles name a tool from this list.</p>
      ) : (
        <div className="mt-5">
          <Question title="Tools the listing names" hint="Optional. A role stays when the listing names at least one tool you turn on.">
            {liveTools.map((name) => (
              <Choice
                key={name}
                mark="•"
                count={String(toolCounts[name] || 0)}
                pressed={answers.tools.includes(name)}
                onClick={() => toggleTool(name)}
              >
                {name}
              </Choice>
            ))}
          </Question>
          {answers.tools.length >= TOOL_CAP ? <p className="mt-2 text-sm text-[#D6CDEA]">You can keep up to 8 tools.</p> : null}
        </div>
      )}
      {liveEmployment.length > 0 ? (
        <div className="mt-6">
          <Question
            title="Employment type"
            hint="Optional. Taken from the employment type on the listing."
            note="Part-time also includes a listing that states fewer than 32 hours a week."
          >
            {liveEmployment.map((type) => (
              <Choice
                key={type}
                mark="•"
                count={String(employmentCounts[type] || 0)}
                pressed={answers.employment.includes(type)}
                onClick={() => toggleEmployment(type)}
              >
                {type}
              </Choice>
            ))}
          </Question>
        </div>
      ) : null}
    </div>
  );
}

function useHoldScroll() {
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 767px)");
    const previous = document.body.style.overflow;
    const apply = () => {
      document.body.style.overflow = mobile.matches ? previous || "auto" : "hidden";
    };
    apply();
    mobile.addEventListener("change", apply);
    return () => {
      mobile.removeEventListener("change", apply);
      document.body.style.overflow = previous;
    };
  }, []);
}

const VALUE_POINT_ICONS = ["search", "wallet", "bell"] as const;
const VALUE_PROCESS_ICONS = ["globe", "shield", "target"] as const;

function ValuePointIcon({ name }: { name: (typeof VALUE_POINT_ICONS)[number] }) {
  if (name === "search") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
    );
  }
  if (name === "wallet") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
        <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10.268 21a2 2 0 0 0 3.464 0" />
      <path d="M22 8c0-2.3-.8-4.3-2-6" />
      <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />
      <path d="M4 2C2.8 3.7 2 5.7 2 8" />
    </svg>
  );
}

function ValueProcessIcon({ name }: { name: (typeof VALUE_PROCESS_ICONS)[number] }) {
  if (name === "globe") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18" />
        <path d="M12 3a14 14 0 0 1 0 18" />
        <path d="M12 3a14 14 0 0 0 0 18" />
      </svg>
    );
  }
  if (name === "shield") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3 5 6v6c0 4.2 2.8 7.4 7 9 4.2-1.6 7-4.8 7-9V6z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
    </svg>
  );
}

function BlockerIcon({ name }: { name: (typeof COMPASS_BLOCKERS)[number]["icon"] }) {
  const common = { viewBox: "0 0 24 24", className: "h-5 w-5", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (name === "eye-off") {
    return (
      <svg {...common}>
        <path d="M3 3l18 18" />
        <path d="M10.6 10.6A2 2 0 0 0 12 14a2 2 0 0 0 1.4-.6" />
        <path d="M9.9 5.1A10.8 10.8 0 0 1 12 5c5 0 8.5 4.5 9.5 6.2a1 1 0 0 1 0 1.1 16 16 0 0 1-2.2 2.7" />
        <path d="M6.1 6.1C4.2 7.5 2.9 9.4 2.5 10.2a1 1 0 0 0 0 1.1C3.5 13 7 17.5 12 17.5c1.3 0 2.5-.3 3.6-.8" />
      </svg>
    );
  }
  if (name === "wallet") {
    return (
      <svg {...common}>
        <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
        <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
      </svg>
    );
  }
  if (name === "clock") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    );
  }
  if (name === "search-x") {
    return (
      <svg {...common}>
        <circle cx="11" cy="11" r="7" />
        <path d="m21 21-4.3-4.3" />
        <path d="m8.5 8.5 5 5M13.5 8.5l-5 5" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M8.7 3.3A6 6 0 0 1 18 8c0 4.5 1.4 6 2.7 7.3" />
      <path d="M6.3 6.3C6.1 6.8 6 7.4 6 8c0 4.5-1.4 6-2.7 7.3A1 1 0 0 0 4 17h12" />
      <path d="M10.3 21a2 2 0 0 0 3.4 0" />
      <path d="m3 3 18 18" />
    </svg>
  );
}

function ValueStep({
  blockers,
  onFind,
}: {
  blockers: CompassBlocker[];
  onFind: () => void;
}) {
  const benefits = compassValueBenefits(blockers);
  return (
    <div className="cp-value-step text-left">
      <h1 className="text-center font-semibold tracking-tight text-white">{COMPASS_VALUE_HEADING}</h1>
      <p className="mt-2 text-center text-sm leading-6 text-[#D6CDEA]">{COMPASS_VALUE_SUBTITLE}</p>
      <div className="cp-value-scan mt-6">
        <ol className="relative grid grid-cols-3 gap-2" aria-label="How CareersPal searches">
          <span className="pointer-events-none absolute left-[16%] right-[16%] top-6 h-px bg-[#5eead4]/35" aria-hidden="true" />
          {COMPASS_VALUE_PROCESS.map((item, index) => (
            <li key={item.id} className="relative z-[1] flex flex-col items-center gap-2 text-center">
              <span className="cp-value-node flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F766E]/35 text-[#5eead4]" data-value-process={item.id}>
                <ValueProcessIcon name={VALUE_PROCESS_ICONS[index]} />
              </span>
              <span className="text-sm font-semibold text-white">{item.label}</span>
            </li>
          ))}
        </ol>
      </div>
      <ul className="mt-6 space-y-3">
        {benefits.map((item, index) => (
          <li key={item.title} className="flex items-start gap-3 text-left">
            <span className="mt-0.5 shrink-0 text-[#5eead4]" data-value-icon={VALUE_POINT_ICONS[index]}>
              <ValuePointIcon name={VALUE_POINT_ICONS[index]} />
            </span>
            <span>
              <p className="text-sm font-semibold text-white">{item.title}</p>
              <p className="mt-0.5 text-sm leading-6 text-[#D6CDEA]">{item.text}</p>
            </span>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onFind} className="mt-6 flex h-[50px] w-full items-center justify-center rounded-xl bg-[#0F766E] text-base font-semibold text-white transition-colors duration-200 hover:bg-[#0D9488]">
        Find my matches →
      </button>
    </div>
  );
}

function findingPreferenceLines(answers: CompassAnswers): string[] {
  const lines: string[] = [];
  if (answers.work.length) {
    lines.push(answers.work.map((id) => COMPASS_WORK.find((item) => item.id === id)?.label || id).join(", "));
  }
  if (answers.seniority) {
    lines.push(COMPASS_SENIORITY.find((item) => item.id === answers.seniority)?.label || answers.seniority);
  }
  if (answers.salaryMin) lines.push(salaryBandLabel(answers.salaryMin));
  const places = compassSpecificLocations(answers.locations);
  if (places.length) lines.push(places.join(", "));
  else if (answers.locations.includes(COMPASS_EVERYWHERE)) lines.push(COMPASS_EVERYWHERE);
  if (answers.roles.length) {
    lines.push(answers.roles.map((id) => COMPASS_ROLES.find((item) => item.id === id)?.label || id).join(", "));
  }
  if (answers.looking) lines.push(COMPASS_LOOKING.find((item) => item.id === answers.looking)?.label || answers.looking);
  if (answers.applied) lines.push(COMPASS_APPLIED.find((item) => item.id === answers.applied)?.label || answers.applied);
  for (const id of answers.blockers) {
    const label = COMPASS_BLOCKERS.find((item) => item.id === id)?.label;
    if (label) lines.push(label);
  }
  return lines;
}

function FindingStep({
  answers,
  loading,
  failed,
  ready,
  onRetry,
  onShow,
}: {
  answers: CompassAnswers;
  loading: boolean;
  failed: boolean;
  ready: boolean;
  onRetry: () => void;
  onShow: () => void;
}) {
  const prefs = findingPreferenceLines(answers);
  return (
    <div className="cp-finding-step text-center">
      <h1 className="font-semibold tracking-tight text-white">{COMPASS_FINDING_HEADING}</h1>
      <div className="mt-6 flex justify-center">
        <Compass className="h-16 w-16 text-[#5eead4]" spinning={loading && !failed} />
      </div>
      {prefs.length ? (
        <ul className="mt-6 flex flex-wrap justify-center gap-2" aria-label="Your selected preferences">
          {prefs.map((item) => (
            <li key={item} className="inline-flex min-h-9 items-center rounded-full border border-white/20 bg-white/10 px-3 text-sm text-white">
              {item}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-sm text-[#D6CDEA]">Using the search saved on this device.</p>
      )}
      {failed ? (
        <button type="button" onClick={onRetry} className="mt-6 flex h-[50px] w-full items-center justify-center rounded-xl bg-[#0F766E] text-base font-semibold text-white">
          Retry
        </button>
      ) : ready ? (
        <button type="button" onClick={onShow} className="mt-6 flex h-[50px] w-full items-center justify-center rounded-xl bg-[#0F766E] text-base font-semibold text-white transition-colors duration-200 hover:bg-[#0D9488]">
          Show my matches
        </button>
      ) : (
        <p className="mt-6 text-sm text-[#D6CDEA]">Matching the preferences you selected.</p>
      )}
    </div>
  );
}

function startStepNeighbors() {
  const answersNow = parseCompassAnswers(typeof window === "undefined" ? "" : readStoredCompassAnswers());
  const flags = typeof window === "undefined" ? {} : readSignupPromptSkip();
  return {
    back: compassNeighborSkipping("start", -1, answersNow, flags),
    next: compassNeighborSkipping("start", 1, answersNow, flags),
  };
}

const INTRO_FACES = ["/upgrade-faces/woman-glasses.jpg", "/upgrade-faces/woman.jpg", "/upgrade-faces/man.jpg", "/upgrade-faces/woman-blonde-glasses.jpg"] as const;
const INTRO_BENEFITS = ["Salary transparency", "Verified listings", "Remote & hybrid"] as const;
const INTRO_WAIT_MS = 3000;

function IntroStars() {
  return (
    <span className="inline-flex gap-0.5 text-[#22c55e]" aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <svg key={index} viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
          <path d="M10 1.8l2.1 4.7 5.1.6-3.8 3.4.9 5-4.3-2.5L5.7 15.5l.9-5L2.8 7.1l5.1-.6L10 1.8z" />
        </svg>
      ))}
    </span>
  );
}

function OpeningScreen() {
  const [continueReady, setContinueReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [companies, setCompanies] = useState(0);
  const waterRef = useRef<HTMLSpanElement>(null);
  useHoldScroll();
  useEffect(() => {
    void loadCompassBoard();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setProgress(100);
      setContinueReady(true);
      return;
    }
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const ratio = Math.min(1, (now - started) / INTRO_WAIT_MS);
      if (waterRef.current) waterRef.current.style.width = `${(ratio * 100).toFixed(3)}%`;
      const next = Math.min(100, Math.round(ratio * 100));
      setProgress((current) => (current === next ? current : next));
      if (ratio < 1) frame = window.requestAnimationFrame(tick);
      else setContinueReady(true);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch("/api/jobs?limit=1", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { companies?: number };
        if (typeof data.companies === "number" && Number.isFinite(data.companies)) setCompanies(data.companies);
      } catch {
        // Keep the trust row without a count rather than inventing one.
      }
    };
    void load();
    return () => controller.abort();
  }, []);
  const next = compassNeighbor("open", 1);
  const companyLine = heroCompanyLine(companies);
  return (
    <div className="text-center">
      <h1 className="font-semibold tracking-tight text-white">Discover verified Ops roles. Spend less time searching.</h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#D6CDEA] sm:text-base">
        We search company career pages daily and carefully filter opportunities, so you can focus on the roles that matter.
      </p>
      <ul className="mt-5 flex flex-wrap items-center justify-center gap-2" aria-label="What you get">
        {INTRO_BENEFITS.map((item) => (
          <li key={item} className="inline-flex h-9 items-center rounded-full border border-white/20 bg-white/10 px-3 text-sm font-medium text-white">
            {item}
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <p className={`mb-2 text-sm font-medium text-[#D6CDEA] ${continueReady ? "invisible" : ""}`}>Getting your Compass ready...</p>
        <div className="cp-open-slot">
          {continueReady ? (
            <Link
              href={next?.path || "/onboard/start"}
              className="cp-open-continue flex h-[50px] w-full items-center justify-center rounded-xl bg-[#0F766E] text-base font-semibold text-white transition-colors duration-200 hover:bg-[#0D9488]"
            >
              Continue
            </Link>
          ) : (
            <div
              className="cp-open-tube"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              aria-label="Getting your Compass ready"
            >
              <span ref={waterRef} className="cp-open-tube-water" aria-hidden="true">
                <span className="cp-open-tube-wave" />
                <span className="cp-open-tube-bubble" />
                <span className="cp-open-tube-bubble" />
                <span className="cp-open-tube-bubble" />
                <span className="cp-open-tube-bubble" />
              </span>
              <span className="cp-open-tube-pct">{progress}%</span>
            </div>
          )}
        </div>
      </div>
      <div className="mt-6 flex flex-col items-center gap-2">
        <div className="flex items-center justify-center gap-3">
          <div className="flex -space-x-2">
            {INTRO_FACES.map((src) => (
              <img
                key={src}
                src={src}
                alt=""
                className="h-9 w-9 rounded-full object-cover ring-2 ring-[#1D1935]"
              />
            ))}
          </div>
          <IntroStars />
        </div>
        <p className="text-sm font-medium text-[#D6CDEA]">Built for Operations professionals worldwide.</p>
        {companyLine ? <p className="text-sm font-medium text-white/90">{companyLine}</p> : null}
      </div>
    </div>
  );
}

const START_FRAMES = [
  { states: ["todo", "todo", "todo"], line: 0 },
  { states: ["active", "todo", "todo"], line: 0 },
  { states: ["lit", "active", "todo"], line: 0.5 },
  { states: ["lit", "lit", "active"], line: 1 },
  { states: ["lit", "lit", "lit"], line: 1 },
] as const;

type StartMark = (typeof START_FRAMES)[number]["states"][number];

const START_TONE: Record<StartMark, string> = {
  todo: "border border-white/20 bg-white/5 text-white/70",
  lit: "border-2 border-[#5eead4]/50 bg-[#0F766E] text-white",
  active: "z-20 scale-110 border-2 border-[#5eead4] bg-[#0F766E] text-white",
};

const START_LABEL: Record<StartMark, string> = {
  todo: "text-[#D6CDEA]",
  lit: "text-white",
  active: "text-white",
};

function ClockMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function StarMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z" />
    </svg>
  );
}

function SearchMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L20 20" />
    </svg>
  );
}

function TargetMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="13" r="8" />
      <circle cx="11" cy="13" r="4" />
      <path d="M11 13l6-6" />
      <path d="M17 7V4l3-2v3h3l-2 3z" />
    </svg>
  );
}

function ChestMark({ open = false }: { open?: boolean }) {
  if (!open) {
    return (
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
        <path d="M6 14.5h20V26a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V14.5z" fill="#F6C445" stroke="#8A5A12" strokeWidth="1.4" />
        <path d="M5 14.5C5 9 9.2 6 16 6s11 3 11 8.5" fill="#FFE38A" stroke="#8A5A12" strokeWidth="1.4" />
        <path d="M16 14.5V28" stroke="#8A5A12" strokeWidth="1.3" />
        <rect x="13.2" y="18" width="5.6" height="4.2" rx="1" fill="#8A5A12" />
        <circle cx="16" cy="19.4" r="0.7" fill="#FFE38A" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 44" className="h-10 w-10 overflow-visible" aria-hidden="true">
      <ellipse cx="20" cy="18" rx="16" ry="12" fill="#F6C445" opacity="0.35" />
      <circle cx="10" cy="12" r="3.2" fill="#FFE38A" stroke="#8A5A12" strokeWidth="0.7" />
      <circle cx="18" cy="8" r="3.4" fill="#F6C445" stroke="#8A5A12" strokeWidth="0.7" />
      <circle cx="27" cy="13" r="2.8" fill="#FFE38A" stroke="#8A5A12" strokeWidth="0.7" />
      <circle cx="22" cy="15" r="2.4" fill="#FFF6AD" stroke="#8A5A12" strokeWidth="0.6" />
      <g transform="rotate(-32 20 18)">
        <path d="M8 18C8 12 12.4 9 20 9s12 3 12 9" fill="#FFE38A" stroke="#8A5A12" strokeWidth="1.4" />
      </g>
      <path d="M8 20h24v12a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V20z" fill="#F6C445" stroke="#8A5A12" strokeWidth="1.4" />
      <path d="M20 20v14" stroke="#8A5A12" strokeWidth="1.3" />
      <rect x="17" y="24" width="6" height="4.4" rx="1" fill="#8A5A12" />
    </svg>
  );
}

const PHASE_MARKS = [StarMark, SearchMark, TargetMark] as const;

function StartPhases({ states, line }: { states: readonly StartMark[]; line: number }) {
  const width = line * (100 - (100 / 6) * 2);
  return (
    <div className="relative">
      <span className="absolute top-8 h-0.5 bg-white/15" style={{ left: `${100 / 6}%`, right: `${100 / 6}%` }} aria-hidden="true" />
      <span
        className="absolute top-8 h-0.5 bg-[#5eead4] transition-all duration-500 ease-out"
        style={{ left: `${100 / 6}%`, width: `${width}%` }}
        aria-hidden="true"
      />
      <ol className="grid grid-cols-3" aria-label="Stages">
      {COMPASS_PHASES.map((item, index) => {
        const mark = states[index] || "todo";
        const Icon = PHASE_MARKS[index];
        return (
          <li key={item.id} data-start-phase={item.id} className="relative flex flex-col items-center gap-3">
            <span className={`relative z-10 flex h-16 w-16 items-center justify-center rounded-full transition-all duration-300 ease-out ${START_TONE[mark]}`}>
              <Icon />
            </span>
            <span className={`text-center text-sm font-medium leading-tight transition-colors duration-300 ${START_LABEL[mark]}`}>{item.label}</span>
        </li>
      );
      })}
      </ol>
    </div>
  );
}

function StageScreen({ title }: { title: string }) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      const jump = window.setTimeout(() => setFrame(START_FRAMES.length - 1), 0);
      return () => window.clearTimeout(jump);
    }
    const icons = window.setInterval(() => {
      setFrame((current) => {
        if (current + 1 >= START_FRAMES.length) {
          window.clearInterval(icons);
          return current;
        }
        return current + 1;
      });
    }, 700);
    return () => {
      window.clearInterval(icons);
    };
  }, []);
  const { back, next } = startStepNeighbors();
  const shown = START_FRAMES[frame] || START_FRAMES[0];
  return (
    <div className="text-center">
      <h1 className="font-semibold text-white">{title}</h1>
      <div className="mt-3 flex justify-center">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-[#5eead4]/35 bg-[#0F766E]/25 px-4 py-1.5 text-sm font-semibold text-[#5eead4]">
          <ClockMark />
          Takes about 2 minutes
        </p>
      </div>
      <div className="mt-8">
        <StartPhases states={shown.states} line={shown.line} />
      </div>
      <Link
        href={next?.path || "/onboard/work"}
        className="mt-8 flex h-[50px] w-full items-center justify-center rounded-xl bg-[#0F766E] text-base font-semibold text-white transition-colors duration-200 hover:bg-[#0D9488]"
      >
        {"Let's go"}
      </Link>
      <div className="mt-3 flex">
        <Link
          href={back?.path || "/onboard"}
          onClick={() => allowCompassIntro()}
          className="text-sm font-medium text-white/80 hover:text-white"
        >
          Back
        </Link>
      </div>
    </div>
  );
}

function Question({
  title,
  hint,
  note,
  children,
  fill = false,
}: {
  title: string;
  hint?: string;
  note?: string;
  children: ReactNode;
  fill?: boolean;
}) {
  return (
    <div className={fill ? "cp-compass-question flex min-h-0 flex-1 flex-col" : ""}>
      <h1 className="text-center font-semibold tracking-tight text-white">{title}</h1>
      {hint ? <p className="mt-2 shrink-0 text-center text-sm text-[#D6CDEA]">{hint}</p> : null}
      {note ? <p className="mt-2 shrink-0 text-center text-sm text-[#D6CDEA]">{note}</p> : null}
      <div className={fill ? "mt-3 flex min-h-0 flex-1 flex-col" : "mt-5 space-y-2"}>{children}</div>
    </div>
  );
}

function AccountBox({
  email,
  draft,
  note,
  busy,
  onDraft,
  onGoogle,
  onEmail,
}: {
  email: string;
  draft: string;
  note: string;
  busy: boolean;
  onDraft: (value: string) => void;
  onGoogle: () => void;
  onEmail: (event: FormEvent) => void;
}) {
  if (email) {
    return <p className="cp-compass-account mt-3 text-sm text-white">Signed in as {email}.</p>;
  }
  return (
    <div className="cp-compass-account mt-3 overflow-hidden rounded-2xl border border-white/15 bg-white/5 py-3">
      <div className="px-3">
        <button
          type="button"
          onClick={onGoogle}
          disabled={busy}
          className="flex h-10 w-full items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white/10 text-sm font-medium text-white hover:border-[#5eead4] disabled:opacity-60"
        >
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.12 0 5.93 1.08 8.14 2.86l6.05-6.05C34.57 3.03 29.62 1 24 1 14.86 1 7.15 6.26 3.64 13.86l7.21 5.6C12.66 14.15 17.9 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.5 24c0-1.67-.15-3.27-.44-4.82H24v9.14h12.6c-.54 2.94-2.2 5.43-4.7 7.1l7.21 5.6C43.66 36.9 46.5 30.98 46.5 24z" />
            <path fill="#FBBC05" d="M10.85 28.54A14.4 14.4 0 0 1 10 24c0-1.57.27-3.1.75-4.54l-7.21-5.6A23.97 23.97 0 0 0 1.5 24c0 3.86.92 7.51 2.54 10.86l6.81-6.32z" />
            <path fill="#34A853" d="M24 46.5c5.62 0 10.35-1.86 13.8-5.05l-7.21-5.6c-2 1.35-4.55 2.15-6.59 2.15-6.08 0-11.3-4.65-13.13-10.96l-6.81 6.32C7.15 41.74 14.86 46.5 24 46.5z" />
          </svg>
          {busy ? "Connecting…" : "Continue with Google"}
        </button>
      </div>
      <div className="my-3 flex items-center">
        <span className="h-px flex-1 bg-[#5eead4]" />
        <span className="px-3 text-sm font-semibold text-[#5eead4]">or</span>
        <span className="h-px flex-1 bg-[#5eead4]" />
      </div>
      <form onSubmit={onEmail} className="space-y-2 px-3">
        <label className="block text-sm font-medium text-white" htmlFor="compass-email">
          Email
        </label>
        <input
          id="compass-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          className="h-10 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-base text-white outline-none placeholder:text-[#D6CDEA] focus:border-[#5eead4]"
        />
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#0F766E] text-sm font-semibold text-white hover:bg-[#0D9488] disabled:opacity-60"
        >
          Email me a sign-in link
        </button>
      </form>
      {note ? <p className="mt-2 px-3 text-sm text-[#5eead4]">{note}</p> : null}
    </div>
  );
}
