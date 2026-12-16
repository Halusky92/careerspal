"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  compassPayLine,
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

function LaserMark({ stepId, onDark = false }: { stepId: CompassStepId; onDark?: boolean }) {
  const index = Math.max(0, COMPASS_FLOW.findIndex((item) => item.id === stepId));
  const total = COMPASS_FLOW.length;
  const current = COMPASS_FLOW[index];
  const pct = total <= 1 ? 0 : (index / (total - 1)) * 100;
  return (
    <div
      className="cp-compass-laser relative h-11 min-w-[7rem] flex-1"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={index + 1}
      aria-valuetext={current?.title || ""}
      aria-label={`Step ${index + 1} of ${total}`}
    >
      <span
        className="cp-compass-boat pointer-events-none absolute bottom-3 -translate-x-1/2"
        style={{ left: `${pct}%` }}
        aria-hidden="true"
      >
        <svg viewBox="-22 -26 46 36" className="h-6 w-8 overflow-visible">
          <path d="M22 3.6C11 3.6-2 7.2-20 6.8L-12 0-20-6.8C-2-7.2 11-3.6 22-3.6Z" fill="#0D9488" stroke="#083344" strokeWidth="0.9" />
          <path d="M-3 -2 L-3 -24 L14 -2.4 Z" fill="#99f6e4" />
        </svg>
      </span>
      <span className="absolute inset-x-0 bottom-0 h-3">
        <span className={`absolute inset-x-0 top-1/2 h-px -translate-y-1/2 ${onDark ? "bg-white/25" : "bg-[#D5CDE3]"}`} />
        <span className="cp-compass-laser-beam absolute left-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full" style={{ width: `${pct}%` }} />
        <span className="cp-compass-laser-head absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${pct}%` }} />
      </span>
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
      className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-4 text-left text-base font-medium transition-colors duration-200 ${
        pressed ? "border-[#0F766E] bg-[#E7F6F2] text-[#231F33]" : "border-[#D5CDE3] bg-[#F8F7FC] text-[#231F33] hover:border-[#0F766E]"
      }`}
    >
      <span className="w-6 shrink-0 text-center text-base leading-none" aria-hidden="true">
        {mark}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      {count ? <span className="text-sm font-semibold tabular-nums text-[#5F5A6B]">{count}</span> : null}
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
        className="h-12 w-full rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] px-4 text-base text-[#231F33] outline-none placeholder:text-[#5F5A6B] focus:border-[#0F766E]"
      />
      {open ? (
        <div className="absolute inset-x-0 top-full z-30 mt-1">
        <ul
          className="cp-compass-suggest overflow-y-auto overscroll-contain rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] py-1 shadow-lg"
          style={{ maxHeight: "calc(6 * 2.75rem + 0.5rem)" }}
        >
          {matches.length === 0 ? <li className="px-4 py-2 text-sm text-[#5F5A6B]">No matches.</li> : null}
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
                  className={`flex h-11 w-full items-center gap-2 px-4 text-left text-sm ${on ? "bg-[#E9E5F0] text-[#231F33]" : "text-[#231F33] hover:bg-[#F1EEF7]"}`}
                >
                  <span className="w-6 text-center" aria-hidden="true">
                    {item.mark}
                  </span>
                  <span className="min-w-0 flex-1">{item.label}</span>
                  {item.count ? <span className="text-xs font-semibold tabular-nums text-[#5F5A6B]">{item.count}</span> : null}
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
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#6ee7b7] bg-[#E7F6F2] px-2.5 text-sm font-medium text-[#231F33] shadow-[0_8px_20px_rgba(25,22,41,0.35)]"
          >
            <span aria-hidden="true">{item.mark}</span>
            {item.label}
            <span className="text-[#5F5A6B]">×</span>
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
  const quiet = "text-sm font-medium text-[#5F5A6B] hover:text-[#231F33]";
  return (
    <div>
      {next ? (
        <Link
          href={next.path}
          className="flex h-12 w-full items-center justify-center rounded-xl bg-[#0F766E] text-sm font-semibold text-white transition-colors duration-200 hover:bg-[#0D9488]"
        >
          {step.next}
        </Link>
      ) : null}
      {prev || skip ? (
        <div className="mt-3 flex items-center justify-between">
          {prev ? (
            <Link href={prev.path} className={quiet}>
              Back
            </Link>
          ) : (
            <span />
          )}
          {skip ? (
            <Link href={skip} className={quiet}>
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
    if (step.id !== "open" && step.id !== "board") return;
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
  if (step.id === "start") return <StageScreen title={step.title} note={step.description} />;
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
    <section
      data-compass-tone="light"
      data-hide-site-footer
      data-compass-fit
      className="relative bg-[#282241]"
    >
      <CompassHeader />
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 h-[42rem] w-[42rem] -translate-x-1/2 -translate-y-1/2 opacity-80">
          <GlobeGround />
        </div>
      </div>
      <div className="cp-compass-stage relative mx-auto w-full max-w-lg">
        <div className="relative w-full">
        <div className={`cp-compass-panel flex w-full max-h-full flex-col overflow-hidden rounded-2xl border border-[#D5CDE3] bg-[#F1EEF7] px-5 py-6 text-[#231F33] shadow-[0_18px_50px_rgba(25,22,41,0.28)] ${step.id === "matches" ? "cp-compass-can-scroll" : ""}`}>
          <div className="mb-5 flex shrink-0 items-center justify-between gap-4">
            <Compass
              className={`h-8 w-8 text-[#0F766E] ${step.id === "ready" ? "invisible" : ""}`}
              spinning={loading}
              oriented={!loading}
            />
            <LaserMark stepId={step.id} />
          </div>
          <div className={`cp-compass-scroll min-h-0 flex-1 ${step.id === "location" || step.id === "role" ? "cp-compass-picker" : ""}`}>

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
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
              {failed
                ? "The board count is unavailable right now."
                : !ready || loading || count == null
                  ? "Roles at this pay"
                  : compassPayLine(count, answers.salaryMin)}
            </h1>
            {loading ? <p className="sr-only">Loading the public role count</p> : null}
          </div>
        ) : null}

        {step.id === "location" ? (
          <Question title={step.title} hint="Type a place. Skip if it does not matter." fill>
            {placeOptions.length === 0 ? <p className="text-sm text-[#5F5A6B]">{failed || boardFailed ? "Places from the board are unavailable." : "Loading places from the board."}</p> : null}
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
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-[#231F33]">Your search is set.</h1>
            <div className="mx-auto mt-6 w-full max-w-xs">
              <LaserMark stepId="ready" />
            </div>
            <p className="mt-4 text-sm text-[#5F5A6B]">Saved on this device.</p>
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
            <h1 className="text-3xl font-semibold tracking-tight text-[#231F33]">Other boards are crowded.</h1>
            <p className="mt-3 text-base leading-7 text-[#5F5A6B]">
              Every role is free to browse on the board.
              <br />
              Apply is for Premium. It takes you straight to the application.
            </p>
            <CompanyMarks logos={logos} />
          </div>
        ) : null}

        {matchesOnScreen ? (
          <div className="cp-compass-matches mt-8">
            {step.id === "matches" ? (
              <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
                {failed
                  ? "The matching roles are unavailable right now."
                  : !ready || loading || total == null
                    ? "Matching roles"
                    : compassMatchCountLine(total)}
              </h1>
            ) : null}
            {step.id === "account" ? (
              <div className="cp-compass-register">
                <h1 className="text-2xl font-semibold tracking-tight text-[#231F33]">Save this search</h1>
                <p className="mt-1 text-sm leading-5 text-[#5F5A6B]">An account is optional. The roles stay either way.</p>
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
                <Link href={jobsHref} className="mt-4 inline-flex text-sm font-semibold text-[#0F766E] hover:text-[#0F766E]">
                  {more}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => openRole(jobsHref)}
                  className="mt-4 inline-flex bg-transparent p-0 text-sm font-semibold text-[#0F766E] hover:text-[#0F766E]"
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

          </div>
        <div className="shrink-0 border-t border-[#D5CDE3] pt-4">
        <Actions stepId={step.id} skipHref={jobsHref} />
        </div>
        </div>
        <PickedChips items={pickedItems} onToggle={step.id === "role" ? (id) => toggleRole(id as CompassRole) : togglePlace} />
        </div>
      </div>
    </section>
  );
}

function PremiumOffer({ stepPath, jobsHref }: { stepPath: string; jobsHref: string }) {
  const back = compassNeighbor("premium", -1);
  return (
    <section
      data-hide-site-footer
      data-compass-fit
      data-compass-tone="dark"
      className="fixed inset-0 z-[120] flex flex-col bg-[#282241] text-white"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 h-[42rem] w-[42rem] -translate-x-1/2 -translate-y-1/2 opacity-80">
          <GlobeGround />
        </div>
      </div>
      <div className="relative h-14 shrink-0">
        <CompassHeader />
      </div>
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col px-4 pb-10">
          <div className="mx-auto w-full max-w-xs">
            <LaserMark stepId="premium" onDark />
          </div>
          <PremiumPlanChoices from="onboard" signInFrom={stepPath} layout="offer" className="mt-8" />
          <PremiumFacts className="mt-12" />
          <div className="mt-8 flex items-center justify-between">
            <Link href={back?.path || "/onboard/account"} className="text-sm font-medium text-white/70">
              Back
            </Link>
            <Link href={jobsHref} className="text-sm font-semibold text-[#6ee7b7]">
              See the matching public roles
            </Link>
          </div>
        </div>
      </div>
    </section>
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
    <div data-hide-site-footer data-compass-fit data-compass-tone="dark" className="fixed inset-0 z-[120] overflow-hidden bg-[#282241] text-white">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 h-[42rem] w-[42rem] -translate-x-1/2 -translate-y-1/2 opacity-80">
          <GlobeGround turn />
        </div>
      </div>
      <div className="relative flex min-h-full flex-col items-center justify-center px-6 py-16">
        <CompassHeader />
        <Compass className="h-16 w-16 text-[#5eead4]" spinning />
        <p className="mt-6 max-w-md text-center text-2xl font-semibold tracking-tight sm:text-3xl">
          A short search for your next Operations role.
        </p>
        <div className="mt-8 w-full max-w-xs">
          <LaserMark stepId="open" onDark />
        </div>
        <div
          className="mt-4 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/15"
          role="progressbar"
          aria-label="Preparing your search"
        >
          <div className="cp-open-fill h-full rounded-full bg-[#6ee7b7]" />
        </div>
        <CompanyMarks logos={logos} />
        <p className="sr-only">The search is getting ready.</p>
      </div>
    </div>
  );
}

function IdealRolePicture() {
  return (
    <svg viewBox="0 0 280 92" className="cp-stage-art h-[5.75rem] w-full" aria-hidden="true">
      <rect x="1" y="1" width="278" height="90" rx="16" fill="#F8F7FC" />
      <circle cx="48" cy="40" r="14" fill="#282241" />
      <path d="M28 78c2-16 12-24 20-24s18 8 20 24" fill="#3c3264" />
      <circle cx="132" cy="46" r="26" fill="none" stroke="#282241" strokeWidth="3" />
      <circle cx="132" cy="46" r="16" fill="none" stroke="#3c3264" strokeWidth="3" />
      <circle cx="132" cy="46" r="6" fill="#6ee7b7" />
      <path d="M150 64l28 16" stroke="#282241" strokeWidth="3" strokeLinecap="round" />
      <rect x="186" y="22" width="74" height="48" rx="10" fill="#F1EEF7" />
      <rect x="196" y="32" width="40" height="5" rx="2.5" fill="#282241" />
      <rect x="196" y="42" width="54" height="4" rx="2" fill="#D5CDE3" />
      <path d="M196 58l6 6 12-12" fill="none" stroke="#0f766e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SearchPicture() {
  return (
    <svg viewBox="0 0 280 92" className="cp-stage-art h-[5.75rem] w-full" aria-hidden="true">
      <rect x="1" y="1" width="278" height="90" rx="16" fill="#F8F7FC" />
      <circle cx="58" cy="40" r="22" fill="none" stroke="#282241" strokeWidth="4" />
      <circle cx="58" cy="40" r="12" fill="#e7f8f2" />
      <path d="M74 56l18 16" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" />
      <rect x="112" y="18" width="146" height="16" rx="8" fill="#F1EEF7" />
      <circle cx="124" cy="26" r="3.5" fill="#D5CDE3" />
      <rect x="134" y="23" width="64" height="6" rx="3" fill="#282241" />
      <rect x="112" y="38" width="146" height="16" rx="8" fill="#e7f8f2" stroke="#0f766e" strokeWidth="1.5" />
      <circle cx="124" cy="46" r="3.5" fill="#0f766e" />
      <rect x="134" y="43" width="80" height="6" rx="3" fill="#282241" />
      <rect x="112" y="58" width="146" height="16" rx="8" fill="#F1EEF7" />
      <circle cx="124" cy="66" r="3.5" fill="#D5CDE3" />
      <rect x="134" y="63" width="52" height="6" rx="3" fill="#282241" />
    </svg>
  );
}

function MatchesPicture() {
  return (
    <svg viewBox="0 0 280 92" className="cp-stage-art h-[5.75rem] w-full" aria-hidden="true">
      <rect x="46" y="8" width="188" height="22" rx="8" fill="#3c3264" />
      <rect x="58" y="16" width="64" height="5" rx="2.5" fill="rgba(255,255,255,0.85)" />
      <rect x="18" y="24" width="244" height="58" rx="14" fill="#F8F7FC" />
      <rect x="32" y="36" width="22" height="22" rx="6" fill="#282241" />
      <path d="M38 47l4 4 8-9" fill="none" stroke="#6ee7b7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="62" y="36" width="128" height="7" rx="3.5" fill="#282241" />
      <rect x="62" y="48" width="84" height="5" rx="2.5" fill="#D5CDE3" />
      <rect x="62" y="60" width="52" height="12" rx="6" fill="#6ee7b7" />
      <circle cx="232" cy="42" r="14" fill="#0f766e" />
      <path d="M225 42l5 5 10-11" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const STAGE_PICTURES = [IdealRolePicture, SearchPicture, MatchesPicture] as const;

function StageScreen({ title, note }: { title: string; note: string }) {
  const [lit, setLit] = useState(-1);
  useHoldScroll();
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setLit(2);
      return;
    }
    const timers = [0, 1, 2].map((index) => window.setTimeout(() => setLit(index), 400 + index * 1000));
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);
  const back = compassNeighbor("start", -1);
  const next = compassNeighbor("start", 1);
  return (
    <div data-hide-site-footer data-compass-fit data-compass-tone="dark" className="fixed inset-0 z-[120] overflow-hidden bg-[#241e3b] text-white">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 h-[42rem] w-[42rem] -translate-x-1/2 -translate-y-1/2 opacity-80">
          <GlobeGround />
        </div>
      </div>
      <div className="relative flex min-h-full flex-col items-center justify-center px-6 py-16">
        <CompassHeader
          extra={
            <Link href={back?.path || "/onboard"} className="text-sm font-medium text-white/70">
              Back
            </Link>
          }
        />
        <h1 className="max-w-md text-center text-2xl font-semibold tracking-tight">{title}</h1>
        <div className="mt-4 w-full max-w-xs">
          <LaserMark stepId="start" onDark />
        </div>
        <ol className="mt-8 w-full max-w-xs" aria-label="Stages">
          {COMPASS_PHASES.map((item, index) => {
            const Picture = STAGE_PICTURES[index];
            const shown = lit >= index;
            return (
              <li key={item.id}>
                {index > 0 ? (
                  <div className="flex justify-center py-1" aria-hidden="true">
                    <span className={`cp-stage-line block h-7 w-0.5 rounded-full bg-[#6ee7b7] ${shown ? "is-on" : ""}`} />
                  </div>
                ) : null}
                <figure data-stage-picture={item.id} className={`transition-opacity duration-500 ${shown ? "opacity-100" : "opacity-0"}`}>
                  <Picture />
                  <figcaption className="mt-2 text-center text-sm font-medium text-white">{item.label}</figcaption>
                </figure>
              </li>
            );
          })}
        </ol>
        <p className="mt-6 max-w-sm text-center text-sm text-white/75">{note}</p>
        {lit >= 2 ? (
          <Link
            href={next?.path || "/onboard/work"}
            className="mt-6 inline-flex h-12 items-center rounded-xl bg-teal-600 px-8 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Continue
          </Link>
        ) : (
          <p className="sr-only">Ideal role, your search, your matches.</p>
        )}
        <Link href={next?.path || "/onboard/work"} className="mt-4 text-sm font-medium text-white/80">
          Skip
        </Link>
      </div>
    </div>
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
      <h1 className="text-2xl font-semibold tracking-tight text-slate-950">{title}</h1>
      {hint ? <p className="mt-2 shrink-0 text-sm text-slate-500">{hint}</p> : null}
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
    return <p className="cp-compass-account mt-3 text-sm text-[#231F33]">Signed in as {email}.</p>;
  }
  return (
    <div className="cp-compass-account mt-3 rounded-2xl border border-[#D5CDE3] bg-[#F8F7FC] px-3 py-3">
      <button
        type="button"
        onClick={onGoogle}
        disabled={busy}
        className="flex h-10 w-full items-center justify-center gap-2.5 rounded-xl border border-[#D5CDE3] bg-white text-sm font-medium text-[#231F33] hover:border-[#0F766E] disabled:opacity-60"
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
          <div className="w-full border-t border-[#D5CDE3]" />
        </div>
        <div className="relative flex justify-center">
          <span className="bg-[#F8F7FC] px-2 text-xs text-[#5F5A6B]">or</span>
        </div>
      </div>
      <form onSubmit={onEmail} className="space-y-2">
        <label className="block text-sm font-medium text-[#231F33]" htmlFor="compass-email">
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
          className="h-10 w-full rounded-xl border border-[#D5CDE3] bg-white px-3 text-base text-[#231F33] outline-none placeholder:text-[#5F5A6B] focus:border-[#0F766E]"
        />
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#0F766E] text-sm font-semibold text-white hover:bg-[#0D9488] disabled:opacity-60"
        >
          Email me a sign-in link
        </button>
      </form>
      {note ? <p className="mt-2 text-sm text-[#0F766E]">{note}</p> : null}
    </div>
  );
}
