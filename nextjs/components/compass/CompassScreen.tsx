"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import BrandMark from "../BrandMark";
import Compass from "../Compass";
import CompanyLogo from "../CompanyLogo";
import GlobeGround from "./GlobeGround";
import HomePreviewCard from "../HomePreviewCard";
import PremiumFacts from "../PremiumFacts";
import PremiumPlanChoices from "../PremiumPlanChoices";
import { useSupabaseAuth } from "../Providers";
import { authFetch } from "../../lib/authFetch";
import { rememberApplyRole } from "../../lib/candidateApply";
import {
  COMPASS_APPLIED,
  COMPASS_FETCH_MAX,
  COMPASS_FLOW,
  COMPASS_OPEN_KEY,
  COMPASS_PAY_KEY,
  COMPASS_LOOKING,
  COMPASS_PHASES,
  COMPASS_PREVIEW,
  COMPASS_ROLES,
  COMPASS_SALARY_BANDS,
  COMPASS_SENIORITY,
  COMPASS_WORK,
  compassJobsHref,
  compassRoleHref,
  compassMatchCountLine,
  compassMatchJobs,
  compassMoreLabel,
  compassNeighbor,
  compassPayCount,
  compassPlaceChoices,
  compassRoleCounts,
  compassSalaryCounts,
  compassSearchParams,
  compassSeniorityCounts,
  compassStep,
  compassThinCount,
  compassWorkCounts,
  salaryBandLabel,
  type CompassApplied,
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
import { loadCompassBoard, peekCompassBoard } from "./compassBoard";
import { warmPage } from "../../lib/warmPage";

let stopCompassAuto: (() => void) | null = null;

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

function LaserMark({ stepId }: { stepId: CompassStepId; onDark?: boolean }) {
  const index = Math.max(0, COMPASS_FLOW.findIndex((item) => item.id === stepId));
  const total = COMPASS_FLOW.length;
  const current = COMPASS_FLOW[index];
  const pct = total <= 1 ? 0 : (index / (total - 1)) * 84;
  const dots = 8;
  return (
    <div
      className="cp-compass-laser relative flex h-11 items-center gap-3"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={index + 1}
      aria-valuetext={current?.title || ""}
      aria-label={`Step ${index + 1} of ${total}`}
    >
      <Compass className="h-7 w-7 shrink-0 text-[#5eead4]" />
      <span className="relative h-8 min-w-0 flex-1">
        <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/20" />
        <span className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-between" aria-hidden="true">
          {Array.from({ length: dots }, (_, dot) => (
            <span key={dot} className={`h-1 w-1 rounded-full ${(dot / (dots - 1)) * 84 <= pct ? "bg-[#5eead4]" : "bg-white/25"}`} />
          ))}
        </span>
        <span className="cp-compass-boat pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${pct}%` }} aria-hidden="true">
          <PlaneMark />
        </span>
        <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2">
          <ChestMark />
        </span>
      </span>
    </div>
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
  return (
    <div data-hide-site-footer data-compass-fit data-compass-tone="dark" className="cp-onboard-frame fixed inset-0 z-[120] overflow-hidden bg-[#1D1935] text-white">
      <div className="cp-onboard-globe pointer-events-none absolute left-1/2 top-1/2" aria-hidden="true">
        <GlobeGround turn />
      </div>
      <CompassHeader />
      <div className="relative z-10 flex h-full flex-col px-6 pb-6 pt-[4.5rem]">
        <div className="cp-onboard-column mx-auto flex min-h-0 w-full max-w-[480px] flex-1 flex-col justify-center">
          <LaserMark stepId={step.id} onDark />
          <div className="cp-onboard-scroll mt-8">
            <OnboardCrossfade path={pathname}>
              <div className="cp-onboard-copy">{children}</div>
            </OnboardCrossfade>
          </div>
        </div>
      </div>
    </div>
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
  mark: string;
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
      <span className="w-6 shrink-0 text-center text-base leading-none" aria-hidden="true">
        {mark}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      {count ? <span className="text-sm font-semibold tabular-nums text-[#D6CDEA]">{count}</span> : null}
    </button>
  );
}

function RollingSearch({
  name,
  placeholder,
  options,
  selected,
  onToggle,
  stayOpen = false,
}: {
  name: string;
  placeholder: string;
  options: { id: string; label: string; mark: string; count?: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  /** A chosen option leaves the list, so the next open offers what is left. */
  stayOpen?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const closedByPointer = useRef(false);
  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, []);
  const needle = query.trim().toLowerCase();
  const matches = options.filter((item) => {
    if (stayOpen && selected.includes(item.id)) return false;
    return !needle || item.label.toLowerCase().includes(needle);
  });
  return (
    <div ref={rootRef} className="cp-compass-search relative">
      <input
        aria-label={name}
        aria-expanded={open}
        value={query}
        placeholder={placeholder}
        onPointerDown={(event) => {
          if (open) {
            event.preventDefault();
            closedByPointer.current = true;
            setOpen(false);
            return;
          }
          setOpen(true);
        }}
        onFocus={() => {
          if (closedByPointer.current) {
            closedByPointer.current = false;
            return;
          }
          setOpen(true);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        className="h-12 w-full rounded-xl border border-white/15 bg-white/5 px-4 text-base text-white outline-none placeholder:text-[#D6CDEA] focus:border-[#5eead4]"
      />
      {open ? (
        <div className="absolute inset-x-0 top-full z-30 mt-1">
        <ul
          className="cp-compass-suggest overflow-y-auto overscroll-contain rounded-xl border border-white/15 bg-[#241E3C] py-1"
          style={{ maxHeight: "calc(6 * 2.75rem + 0.5rem)" }}
        >
          {matches.length === 0 ? <li className="px-4 py-2 text-sm text-[#D6CDEA]">No matches.</li> : null}
          {matches.map((item) => {
            const on = selected.includes(item.id);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onToggle(item.id);
                    setQuery("");
                    setOpen(false);
                  }}
                  className={`flex h-11 w-full items-center gap-2 px-4 text-left text-sm text-white ${on ? "bg-white/10" : "hover:bg-white/5"}`}
                >
                  <span className="w-6 text-center" aria-hidden="true">
                    {item.mark}
                  </span>
                  <span className="min-w-0 flex-1">{item.label}</span>
                  {item.count ? <span className="text-xs font-semibold tabular-nums text-[#D6CDEA]">{item.count}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
        </div>
      ) : null}
    </div>
  );
}

function PickedChips({
  items,
  onToggle,
}: {
  items: { id: string; label: string; mark: string }[];
  onToggle: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <ul className="cp-compass-picks absolute inset-x-0 bottom-full z-20 mb-3 flex flex-wrap justify-center gap-1.5">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => onToggle(item.id)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#5eead4]/40 bg-[#0F766E]/30 px-2.5 text-sm font-medium text-white"
          >
            <span aria-hidden="true">{item.mark}</span>
            {item.label}
            <span className="text-[#D6CDEA]">×</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Actions({ stepId, skipHref }: { stepId: CompassStepId; skipHref?: string }) {
  const step = compassStep(stepId);
  const next = step ? compassNeighbor(stepId, 1) : null;
  const prev = step ? compassNeighbor(stepId, -1) : null;
  if (!step) return null;
  const skip = next?.path || skipHref || "";
  const quiet = "text-sm font-medium text-white/80 hover:text-white";
  const showSkip = stepId !== "pay" && Boolean(skip);
  return (
    <div>
      {next ? (
        <Link
          href={next.path}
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
            <Link href={skip} className="text-sm font-semibold text-white hover:text-[#5eead4]">
              Skip
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function readCompassOpen() {
  if (typeof window === "undefined") return "";
  try {
    const href = sessionStorage.getItem(COMPASS_OPEN_KEY) || "";
    return href.startsWith("/") ? href : "";
  } catch {
    return "";
  }
}

function rememberCompassOpen(href: string) {
  try {
    sessionStorage.setItem(COMPASS_OPEN_KEY, href);
  } catch {
    // The sign-in return still carries the same path.
  }
}

function takeCompassOpen() {
  const href = readCompassOpen();
  try {
    sessionStorage.removeItem(COMPASS_OPEN_KEY);
  } catch {
    // ignore
  }
  return href;
}

async function startMonthCheckout(jobId: string, token: string) {
  rememberApplyRole(jobId);
  try {
    const response = await authFetch(
      "/api/stripe/checkout",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "board_access", interval: "month", returnJobId: jobId }),
      },
      token,
    );
    const data = (await response.json()) as { url?: string };
    if (response.ok && data.url) window.location.assign(data.url);
  } catch {
    // Stay on this Compass step.
  }
}

export default function CompassScreen({ step: stepId }: { step: CompassStepId }) {
  const step = compassStep(stepId) || COMPASS_FLOW[0];
  const router = useRouter();
  const { answers, ready, save } = useCompassAnswers();
  const { profile, accessToken, loading: authLoading, signInWithGoogle, signInWithEmail } = useSupabaseAuth();
  const [email, setEmail] = useState("");
  const [emailNote, setEmailNote] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [places, setPlaces] = useState<Array<CompassPlace & { count?: number }> | null>(null);
  const [boardJobs, setBoardJobs] = useState<Job[] | null>(peekCompassBoard()?.jobs ?? null);
  const [boardFailed, setBoardFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [logos, setLogos] = useState<{ name: string; logo: string; website: string }[]>([]);

  useEffect(() => {
    if (step.id !== "open") return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch("/api/jobs?limit=40", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { jobs?: Job[] };
        const seen = new Set<string>();
        const next: { name: string; logo: string; website: string }[] = [];
        for (const job of data.jobs || []) {
          const name = (job.company || "").trim();
          const logo = (job.logo || "").trim();
          if (!name || !logo || seen.has(name.toLowerCase())) continue;
          seen.add(name.toLowerCase());
          next.push({ name, logo, website: job.companyWebsite || job.applyUrl || "" });
          if (next.length === 8) break;
        }
        setLogos(next);
      } catch {
        // No logos is fine. We do not invent companies.
      }
    };
    void load();
    return () => controller.abort();
  }, [step.id]);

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
    let live = true;
    void loadCompassBoard().then((result) => {
      if (!live) return;
      setBoardFailed(result.failed);
      if (!result.failed) setBoardJobs(result.jobs);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const needsBoard = step.id === "pay" || step.id === "location" || step.id === "matches" || step.id === "account";
    if (!needsBoard) return;
    let cancelled = false;
    const apply = (catalog: Job[]) => {
      if (cancelled) return;
      if (step.id === "location") setPlaces(compassPlaceChoices(catalog));
      else if (step.id === "pay") setCount(compassPayCount(catalog, answers.salaryMin));
      else {
        const matched = compassMatchJobs(catalog, answers);
        setTotal(matched.length);
        setJobs(matched.slice(0, COMPASS_FETCH_MAX));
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
  }, [boardQuery, ready, step.id]);

  const patch = (next: Partial<CompassAnswers>) => save({ ...answers, ...next });
  const goNext = () => {
    const next = compassNeighbor(step.id, 1);
    if (next) router.push(next.path);
  };

  const payForRole = useCallback(
    (jobId: string) => {
      const id = jobId.trim();
      if (!id) return;
      rememberApplyRole(id);
      if (!accessToken) {
        try {
          sessionStorage.setItem(COMPASS_PAY_KEY, id);
        } catch {
          // ignore
        }
        warmPage(router, step.path);
        router.push(`/auth?from=${encodeURIComponent(step.path)}`);
        return;
      }
      void startMonthCheckout(id, accessToken);
    },
    [accessToken, router, step.path],
  );

  const openRole = (href: string) => {
    if (accessToken) {
      warmPage(router, href);
      router.push(href);
      return;
    }
    rememberCompassOpen(href);
    warmPage(router, href);
    router.push("/onboard/account");
  };

  const registerFrom = () => {
    const href = readCompassOpen();
    if (!href) return step.path;
    takeCompassOpen();
    warmPage(router, href);
    return href;
  };

  useEffect(() => {
    if (step.id !== "account") return;
    const href = readCompassOpen();
    if (!href) return;
    warmPage(router, href);
    if (authLoading || !accessToken) return;
    takeCompassOpen();
    router.push(href);
  }, [accessToken, authLoading, router, step.id]);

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
    void startMonthCheckout(jobId, accessToken);
  }, [accessToken]);

  const toggleWork = (id: CompassWork) => {
    const work = answers.work.includes(id) ? answers.work.filter((item) => item !== id) : [...answers.work, id];
    patch({ work });
  };

  const togglePlace = (label: string) => {
    const locations = answers.locations.includes(label)
      ? answers.locations.filter((item) => item !== label)
      : [...answers.locations, label];
    patch({ locations });
  };

  const toggleRole = (id: CompassRole) => {
    if (id === "unsure") {
      patch({ roles: answers.roles.includes("unsure") ? [] : ["unsure"] });
      return;
    }
    const without = answers.roles.filter((item) => item !== "unsure" && item !== id);
    patch({ roles: answers.roles.includes(id) ? without : [...without, id] });
  };

  const jobsHref = compassJobsHref(answers);
  useEffect(() => {
    if (step.id !== "matches") return;
    warmPage(router, jobsHref);
  }, [jobsHref, router, step.id]);
  const visibleJobs = jobs.slice(0, COMPASS_PREVIEW);
  const more = total == null ? null : compassMoreLabel(total, visibleJobs.length);
  const placeOptions = places || [];
  const workCounts = boardJobs ? compassWorkCounts(boardJobs) : null;
  const seniorityCounts = boardJobs ? compassSeniorityCounts(boardJobs) : null;
  const salaryCounts = boardJobs ? compassSalaryCounts(boardJobs) : null;
  const roleCounts = boardJobs ? compassRoleCounts(boardJobs) : null;
  const workOptions = workCounts ? COMPASS_WORK.filter((item) => workCounts[item.id] > 0) : COMPASS_WORK;
  const seniorityOptions = seniorityCounts ? COMPASS_SENIORITY.filter((item) => seniorityCounts[item.id] > 0) : COMPASS_SENIORITY;
  const salaryOptions = salaryCounts ? COMPASS_SALARY_BANDS.filter((amount) => salaryCounts[amount] > 0) : COMPASS_SALARY_BANDS;
  const roleOptions = COMPASS_ROLES.filter((item) => item.id === "unsure" || !roleCounts || (roleCounts[item.id] || 0) > 0);

  if (step.id === "open") return <OpeningScreen logos={logos} />;
  if (step.id === "start") return <StageScreen title={step.title} />;
  if (step.id === "premium") return <PremiumOffer stepPath={step.path} jobsHref={jobsHref} />;

  const matchesOnScreen = step.id === "matches" || step.id === "account";
  const pickedItems =
    step.id === "location"
      ? answers.locations.map((label) => {
          const place = placeOptions.find((item) => item.label === label);
          return { id: label, label, mark: place?.kind === "city" ? "📍" : "🌐" };
        })
      : step.id === "role"
        ? answers.roles.map((id) => {
            const item = COMPASS_ROLES.find((role) => role.id === id);
            return { id, label: item?.label || id, mark: item?.mark || "•" };
          })
        : [];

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
            <p className="cp-onboard-headline font-semibold leading-snug text-white">Thanks for being honest! 🙂</p>
            <h1 className="mt-4 font-semibold leading-snug text-white">
              {failed ? (
                "The board count is unavailable right now."
              ) : !ready || loading || count == null ? (
                "Roles at this pay"
              ) : answers.salaryMin ? (
                <>
                  <span className="text-[#5eead4]">{count.toLocaleString("en-US")}</span>{" "}
                  {count === 1 ? "job pays" : "jobs pay"} ${Math.round(answers.salaryMin / 1000)}k or more.
                </>
              ) : (
                <>
                  <span className="text-[#5eead4]">{count.toLocaleString("en-US")}</span>{" "}
                  {count === 1 ? "job is" : "jobs are"} on the board.
                </>
              )}
            </h1>
            <p className="mt-3 text-base leading-6 text-[#D6CDEA]">Let’s narrow them down based on what matters to you.</p>
            {loading ? <p className="sr-only">Loading the public role count</p> : null}
          </div>
        ) : null}

        {step.id === "location" ? (
          <Question title={step.title} hint="Type a place. Add another if you want." fill>
            {placeOptions.length === 0 ? <p className="text-sm text-[#D6CDEA]">{failed || boardFailed ? "Places from the board are unavailable." : "Loading places from the board."}</p> : null}
            <RollingSearch
              name="Location"
              placeholder="Type a place"
              stayOpen
              options={placeOptions.map((place) => ({
                id: place.label,
                label: place.label,
                mark: place.kind === "city" ? "📍" : "🌐",
                count: compassThinCount(place.count || 0),
              }))}
              selected={answers.locations}
              onToggle={(label) => {
                togglePlace(label);
                if (placeOptions.length === 1) goNext();
              }}
            />
          </Question>
        ) : null}

        {step.id === "role" ? (
          <Question title={step.title} hint="Type a role, or pick a starting role." fill>
            <RollingSearch
              name="Role"
              placeholder="Type a role"
              stayOpen
              options={roleOptions.map((item) => ({
                id: item.id,
                label: item.label,
                mark: item.mark,
                count: item.id === "unsure" || !roleCounts ? "" : compassThinCount(roleCounts[item.id] || 0),
              }))}
              selected={answers.roles}
              onToggle={(id) => {
                toggleRole(id as CompassRole);
                if (roleOptions.length === 1) goNext();
              }}
            />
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
          <div>
            <h1 className="font-semibold tracking-tight text-white">
              Other job boards are <span className="text-[#5eead4]">flooded with applicants</span>, making it hard for you to actually get interviews.
            </h1>
            <CrowdBoards />
          </div>
        ) : null}

        {matchesOnScreen ? (
          <div className="cp-compass-matches mt-8">
            {step.id === "matches" ? (
              <h1 className="font-semibold tracking-tight text-white">
                {failed
                  ? "The matching roles are unavailable right now."
                  : !ready || loading || total == null
                    ? "Matching roles"
                    : compassMatchCountLine(total)}
              </h1>
            ) : null}
            {step.id === "account" ? (
              <div className="cp-compass-register">
                <h1 className="font-semibold tracking-tight text-white">Save this search</h1>
                <p className="mt-1 text-sm leading-5 text-[#D6CDEA]">An account is optional. The roles stay either way.</p>
              </div>
            ) : null}
            {step.id === "matches" && visibleJobs.length > 0 ? (
              <div className="cp-compass-jobs cp-job-stack mt-4">
                {visibleJobs.map((job) => (
                  <div key={job.id} className="cp-job-slot">
                    <HomePreviewCard
                      job={job}
                      layout="compass"
                      href={compassRoleHref(answers, job.id)}
                      onOpen={accessToken ? undefined : () => openRole(compassRoleHref(answers, job.id))}
                      onApply={() => payForRole(job.id)}
                    />
                  </div>
                ))}
              </div>
            ) : null}

            {step.id === "matches" && more ? (
              accessToken ? (
                <Link href={jobsHref} className="mt-4 inline-flex text-sm font-semibold text-[#5eead4]">
                  {more}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => openRole(jobsHref)}
                  className="mt-4 inline-flex bg-transparent p-0 text-sm font-semibold text-[#5eead4]"
                >
                  {more}
                </button>
              )
            ) : null}

            {step.id === "account" ? (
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
            ) : null}
          </div>
        ) : null}
        <div className="mt-6">
          <Actions stepId={step.id} skipHref={jobsHref} />
        </div>
        <PickedChips items={pickedItems} onToggle={step.id === "role" ? (id) => toggleRole(id as CompassRole) : togglePlace} />
    </div>
  );
}

function PremiumOffer({ stepPath, jobsHref }: { stepPath: string; jobsHref: string }) {
  const back = compassNeighbor("premium", -1);
  return (
    <div>
      <PremiumPlanChoices from="onboard" signInFrom={stepPath} layout="offer" />
      <PremiumFacts className="mt-10" />
      <div className="mt-8 flex items-center justify-between">
        <Link href={back?.path || "/onboard/account"} className="text-sm font-medium text-[#D6CDEA] hover:text-white">
          Back
        </Link>
        <Link href={jobsHref} className="text-sm font-semibold text-[#5eead4]">
          See the matching public roles
        </Link>
      </div>
    </div>
  );
}

function useHoldScroll() {
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
}

function OpeningScreen({ logos }: { logos: { name: string; logo: string; website: string }[] }) {
  const router = useRouter();
  useHoldScroll();
  useEffect(() => {
    const next = compassNeighbor("open", 1);
    let timer = 0;
    let cancelled = false;
    const go = () => {
      if (cancelled) return;
      timer = window.setTimeout(() => router.push(next?.path || "/onboard/start"), 0);
    };
    void loadCompassBoard();
    go();
    const stop = () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    stopCompassAuto = stop;
    return () => {
      stop();
      if (stopCompassAuto === stop) stopCompassAuto = null;
    };
  }, [router]);
  return (
    <div className="text-center">
      <Compass className="mx-auto h-16 w-16 text-[#5eead4]" spinning />
      <p className="mt-6 text-[27px] font-semibold leading-snug text-white">A short search for your next Operations role.</p>
      <div className="mx-auto mt-6 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Preparing your search">
        <div className="cp-open-fill h-full rounded-full bg-[#6ee7b7]" />
      </div>
      <CompanyMarks logos={logos} />
      <p className="sr-only">The search is getting ready.</p>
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

function ChestMark() {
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
  useHoldScroll();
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
  const back = compassNeighbor("start", -1);
  const next = compassNeighbor("start", 1);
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
        <Link href={back?.path || "/onboard"} className="text-sm font-medium text-white/80 hover:text-white">
          Back
        </Link>
      </div>
    </div>
  );
}

function CrowdBoards() {
  const boards = [
    { name: "LinkedIn", mark: <LinkedInMark /> },
    { name: "Indeed", mark: <IndeedMark /> },
    { name: "Notion", mark: <NotionMark /> },
  ];
  return (
    <ul className="mx-auto mt-6 grid w-full grid-cols-2 gap-4 px-1 pt-3" aria-label="Other job boards">
      {boards.map((board, index) => (
        <li key={board.name} className={index === 2 ? "col-span-2 flex justify-center" : ""}>
          <div
            className={`relative flex min-h-[9.5rem] flex-col items-center justify-center rounded-2xl border border-[#0F766E]/25 bg-[#0F766E]/10 px-4 py-5 ${index === 2 ? "w-[calc(50%-0.5rem)]" : "w-full"}`}
          >
            <span className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#FF6E6E] bg-[#1D1935] text-xl leading-none text-[#FF6E6E]" aria-hidden="true">
              ×
            </span>
            {board.mark}
            <p className="mt-3 text-center text-sm font-semibold text-white">{board.name}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function LinkedInMark() {
  return (
    <span className="flex h-10 w-10 items-center justify-center rounded-md bg-[#0077B5] text-lg font-bold leading-none text-white" aria-label="LinkedIn">
      in
    </span>
  );
}

function IndeedMark() {
  return (
    <span className="text-[1.65rem] font-semibold leading-none tracking-tight text-[#2B65F8]" aria-label="Indeed">
      indeed
    </span>
  );
}

function NotionMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-10 w-10" aria-label="Notion">
      <rect x="2" y="2" width="28" height="28" rx="6" fill="#fff" stroke="#231F33" strokeWidth="1.6" />
      <path d="M11 8.5h7.2L12.4 24H9.8L11 8.5z" fill="#231F33" />
      <path d="M16.2 8.5H22l-1.1 15.5h-2.6L16.2 8.5z" fill="#231F33" />
    </svg>
  );
}

function CompanyMarks({ logos }: { logos: { name: string; logo: string; website: string }[] }) {
  if (logos.length === 0) return null;
  return (
    <ul className="mt-5 flex flex-wrap items-center justify-center gap-2" aria-label="Companies on the board">
      {logos.map((company) => (
        <li key={company.name} title={company.name} className="h-10 w-10 overflow-hidden rounded-md border border-[#D5CDE3] bg-white">
          <CompanyLogo
            name={company.name}
            logoUrl={company.logo}
            website={company.website}
            className="h-full w-full bg-white"
            imageClassName="h-full w-full object-contain"
            fallbackClassName="text-[9px]"
          />
        </li>
      ))}
    </ul>
  );
}

function Question({ title, hint, children, fill = false }: { title: string; hint?: string; children: ReactNode; fill?: boolean }) {
  return (
    <div className={fill ? "cp-compass-question flex min-h-0 flex-1 flex-col" : ""}>
      <h1 className="font-semibold tracking-tight text-white">{title}</h1>
      {hint ? <p className="mt-2 shrink-0 text-sm text-[#D6CDEA]">{hint}</p> : null}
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
    <div className="cp-compass-account mt-3 rounded-2xl border border-white/15 bg-white/5 px-3 py-3">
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
      <div className="relative my-2.5">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-white/15" />
        </div>
        <div className="relative flex justify-center">
          <span className="bg-[#1D1935] px-2 text-xs text-[#D6CDEA]">or</span>
        </div>
      </div>
      <form onSubmit={onEmail} className="space-y-2">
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
      {note ? <p className="mt-2 text-sm text-[#5eead4]">{note}</p> : null}
    </div>
  );
}
