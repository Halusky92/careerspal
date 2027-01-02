"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Job } from "../types";
import CompanyLogo from "./CompanyLogo";
import { createCompanySlug, createJobSlug } from "../lib/jobs";
import FormattedDescription from "./FormattedDescription";
import { formatJobSalary } from "../lib/formatSalary";
import { visiblePostingTools } from "../lib/postingTools";
import { publicPostedLabel } from "../lib/formatPosted";
import { cardPlaceLabel, shownWorkMode } from "../lib/workMode";
import { publicCategoryLabel } from "../lib/categories";
import FeaturedBadge from "./FeaturedBadge";
import NewListingBadge from "./NewListingBadge";
import { isPaidFeaturedListing } from "../lib/featuredListing";
import { isNewListing } from "../lib/listingWindow";
import ApplyRoleButton from "./ApplyRoleButton";
import { trackJobView } from "../lib/trackJobEvent";
import SaveRoleButton from "./SaveRoleButton";
import { displayJobTitle } from "../lib/displayTitle";
import { countCompanyRoles, formatLiveRoleCount } from "../lib/companyBoard";
import { formatSourcedDescription } from "../lib/sourcing/normalization/description";
import { authFetch } from "../lib/authFetch";
import { useSupabaseAuth } from "./Providers";

type JobDetailPanelProps = {
  job: Job | null;
  allJobs: Job[];
  onClose: () => void;
  onApply?: (job: Job) => void;
  onSelectJobId?: (jobId: string) => void;
  onToggleSave?: (jobId: string) => void;
  isSaved?: (jobId: string) => boolean;
  roleCatalog?: Job[];
  onLeaveBoard?: () => void;
  /** Compass onboarding keeps the panel, hides exits, and continues to benefits. */
  compassOnboard?: boolean;
  onContinue?: () => void;
  /** The selected role is closed or no longer on the board. */
  unavailable?: boolean;
};

const formatPosted = (job: Job) => publicPostedLabel(job.timestamp, job.postedAt);

function descriptionOpensWithAbout(text: string) {
  const formatted = formatSourcedDescription(text);
  const first = formatted.split("\n").map((line) => line.trim()).find(Boolean) || "";
  return /^(about\b|who we are$)/i.test(first.replace(/:$/, ""));
}

function Fact({ label, value, wrap = false }: { label: string; value: string; wrap?: boolean }) {
  return (
    <div className={`rounded-md border border-slate-200 px-3 py-2 ${wrap ? "col-span-2" : ""}`}>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>
      <div className={wrap ? "mt-0.5 text-sm font-medium leading-5 text-slate-900" : "mt-0.5 truncate text-sm font-medium text-slate-900"}>{value}</div>
    </div>
  );
}

export default function JobDetailPanel({
  job,
  allJobs,
  onClose,
  onApply: _onApply,
  onSelectJobId,
  onToggleSave,
  isSaved,
  roleCatalog = [],
  onLeaveBoard,
  compassOnboard = false,
  onContinue,
  unavailable = false,
}: JobDetailPanelProps) {
  const router = useRouter();
  const detailScrollRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const { accessToken, loading: authLoading } = useSupabaseAuth();
  const [mounted, setMounted] = useState(() => typeof document !== "undefined");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (job?.id) trackJobView(job.id);
  }, [job?.id]);

  useEffect(() => {
    detailScrollRef.current?.scrollTo({ top: 0 });
  }, [job?.id]);

  useEffect(() => {
    if (!job && !unavailable) return;
    const phoneQuery = window.matchMedia("(max-width: 1023px)");
    const body = document.body;
    let scrollY = 0;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (phoneQuery.matches) return;
      const movesPage = event.key === " " || event.key === "PageUp" || event.key === "PageDown" || event.key === "Home" || event.key === "End" || event.key === "ArrowUp" || event.key === "ArrowDown";
      if (!movesPage) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest("button, a, input, textarea, select")) return;
      const scroller = detailScrollRef.current;
      if (scroller && event.target instanceof Node && scroller.contains(event.target)) return;
      event.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    if (phoneQuery.matches) {
      scrollY = window.scrollY;
      body.style.position = "fixed";
      body.style.top = `-${scrollY}px`;
      body.style.left = "0";
      body.style.right = "0";
      body.style.width = "100%";
    }
    return () => {
      document.removeEventListener("keydown", onKey);
      body.style.position = "";
      body.style.top = "";
      body.style.left = "";
      body.style.right = "";
      body.style.width = "";
      if (phoneQuery.matches) window.scrollTo(0, scrollY);
    };
  }, [job?.id, unavailable]);

  const [fetchedDescription, setFetchedDescription] = useState<{ id: string; description: string } | null>(null);
  useEffect(() => {
    if (!job?.id || job.description) return;
    const id = job.id;
    const controller = new AbortController();
    authFetch(`/api/jobs/${encodeURIComponent(id)}`, { signal: controller.signal }, accessToken)
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { job?: { description?: string } } | null) => {
        setFetchedDescription({
          id,
          description: typeof body?.job?.description === "string" ? body.job.description : "",
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFetchedDescription({ id, description: "" });
      });
    return () => controller.abort();
  }, [job?.id, job?.description, accessToken]);
  const description =
    job?.description ||
    (fetchedDescription && fetchedDescription.id === job?.id ? fetchedDescription.description : "");
  const descriptionPending = Boolean(
    job && !job.description && (authLoading || fetchedDescription?.id !== job.id),
  );

  const rawSlug = (job?.companySlug || "").toString().trim();
  const safeSlug = rawSlug && rawSlug !== "undefined" && rawSlug !== "null" ? rawSlug : "";
  const companyPath = job
    ? `/companies/${(safeSlug || createCompanySlug({ name: job.company || "Company" })).trim()}`
    : "/companies";
  const detailPath = job ? `/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}` : "/jobs";
  const title = job ? displayJobTitle(job.title) : "";
  const category = job ? publicCategoryLabel(job) : null;
  const place = job ? cardPlaceLabel(job) : null;
  const mode = job ? shownWorkMode(job) : null;
  const posted = job ? formatPosted(job) : "";

  const stack = useMemo(() => (job ? visiblePostingTools(job.tools, description) : []), [job, description]);

  const similarJobs = useMemo(() => {
    if (!job) return [];
    return allJobs
      .filter((j) => {
        const isPublic = !j.status || j.status === "published";
        const sharesSignals = j.category === job.category || j.tags.some((t) => job.tags.includes(t));
        return j.id !== job.id && isPublic && sharesSignals;
      })
      .slice(0, 3);
  }, [allJobs, job]);

  if (!mounted) return null;
  if (!job) {
    if (!unavailable) return null;
    return createPortal(
      <div
        data-job-sheet=""
        className="pointer-events-none fixed inset-0 z-[110] flex h-dvh max-h-dvh flex-col overflow-hidden bg-[#282241] lg:z-[80] lg:block lg:h-auto lg:max-h-none lg:bg-transparent"
      >
        <div className="pointer-events-none absolute inset-0 hidden bg-slate-900/30 lg:block" aria-hidden="true" />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Role unavailable"
          className="cp-detail-in pointer-events-auto relative flex min-h-0 w-full flex-1 flex-col bg-[#353050] lg:absolute lg:bottom-0 lg:right-0 lg:top-[calc(3.5rem+1px)] lg:w-full lg:max-w-[34rem] lg:flex-none lg:shadow-2xl"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 lg:px-5">
            <button
              type="button"
              onClick={onClose}
              className="relative z-10 inline-flex h-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-800 lg:hidden"
              aria-label="Back to jobs"
            >
              <span aria-hidden="true">←</span>
              Back
            </button>
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">Role unavailable</p>
            <button
              type="button"
              onClick={onClose}
              className="hidden h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:flex"
              aria-label="Close"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-6">
            <p className="text-base font-semibold text-slate-900">This role is no longer available.</p>
            <p className="mt-2 text-sm leading-6 text-slate-500">It may have closed or is no longer on the board.</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 inline-flex h-10 items-center rounded-lg bg-[#0F766E] px-4 text-sm font-medium text-white hover:bg-[#0D9488]"
            >
              Back to jobs
            </button>
          </div>
        </aside>
      </div>,
      document.body,
    );
  }

  const companyRolesLabel = formatLiveRoleCount(countCompanyRoles(roleCatalog, job));
  const saved = isSaved ? isSaved(job.id) : false;
  const featured = isPaidFeaturedListing(job);
  const fresh = isNewListing(job);
  const facts = [
    formatJobSalary(job) ? { label: "Compensation", value: formatJobSalary(job), wrap: true } : null,
    mode ? { label: "Work mode", value: mode } : null,
    place ? { label: "Location", value: place } : null,
    job.type && job.type !== "Unknown" ? { label: "Job type", value: job.type } : null,
  ].filter((fact): fact is { label: string; value: string; wrap?: boolean } => Boolean(fact));

  return createPortal(
    <div
      data-job-sheet=""
      data-compass-onboard={compassOnboard ? "" : undefined}
      className={
        compassOnboard
          ? "pointer-events-none fixed inset-0 z-[140] flex h-dvh max-h-dvh flex-col overflow-hidden bg-[#282241] lg:z-[140] lg:block lg:h-auto lg:max-h-none lg:bg-transparent"
          : "pointer-events-none fixed inset-0 z-[110] flex h-dvh max-h-dvh flex-col overflow-hidden bg-[#282241] lg:z-[80] lg:block lg:h-auto lg:max-h-none lg:bg-transparent"
      }
    >
      <div className="pointer-events-none absolute inset-0 hidden bg-slate-900/30 lg:block" aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="cp-detail-in pointer-events-auto relative flex min-h-0 w-full flex-1 flex-col bg-[#353050] lg:absolute lg:bottom-0 lg:right-0 lg:top-[calc(3.5rem+1px)] lg:w-full lg:max-w-[34rem] lg:flex-none lg:shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 lg:px-5">
          <button
            type="button"
            onClick={onClose}
            className="relative z-10 inline-flex h-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-800 lg:hidden"
            aria-label="Back to jobs"
          >
            <span aria-hidden="true">←</span>
            Back
          </button>
          <p className="min-w-0 flex-1 truncate text-xs text-slate-500">
            {category ? <span className="font-semibold text-[#0F766E]">{category}</span> : null}
            {category && posted ? " · " : null}
            {posted ? `Posted ${posted}` : null}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="hidden h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:flex"
            aria-label="Close"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div key={job.id} ref={detailScrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-start gap-3">
            <div className="relative h-12 w-12 shrink-0">
              <div className="h-12 w-12 overflow-hidden rounded-md border border-slate-200 bg-white">
                <CompanyLogo
                  name={job.company}
                  logoUrl={job.logo}
                  website={job.companyWebsite}
                  className="h-full w-full bg-white"
                  imageClassName="h-full w-full object-contain"
                  fallbackClassName="text-[10px]"
                />
              </div>
              {featured || fresh ? (
                <span className="pointer-events-none absolute -left-1.5 -top-1.5 z-10 leading-none">
                  {featured ? <FeaturedBadge job={job} size="sm" /> : <NewListingBadge job={job} size="sm" />}
                </span>
              ) : null}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold leading-snug text-slate-900">{title}</h2>
              {compassOnboard ? (
                <p className="mt-0.5 truncate text-sm font-medium text-[#0F766E]">{job.company}</p>
              ) : (
                <a href={companyPath} className="mt-0.5 block truncate text-sm font-medium text-[#0F766E] hover:underline">
                  {job.company}
                </a>
              )}
              {companyRolesLabel && !compassOnboard ? (
                <a href={companyPath} className="mt-0.5 block truncate text-xs font-medium text-slate-500 hover:text-[#0F766E] hover:underline">
                  {companyRolesLabel}
                </a>
              ) : companyRolesLabel ? (
                <p className="mt-0.5 truncate text-xs font-medium text-slate-500">{companyRolesLabel}</p>
              ) : null}
              {place ? <p className="truncate text-sm text-slate-500">{place}</p> : null}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-start gap-2">
            {compassOnboard ? (
              <button
                type="button"
                onClick={() => onContinue?.()}
                className="inline-flex h-9 items-center rounded-md bg-[#0F766E] px-4 text-sm font-semibold text-white hover:brightness-95"
              >
                Continue →
              </button>
            ) : (
              <>
            <ApplyRoleButton
              jobId={job.id}
              note={false}
              wrapClassName="inline-flex items-start"
              className="h-9 rounded-md bg-[#0F766E] px-4 text-sm font-semibold text-white hover:brightness-95"
            >
              Apply
            </ApplyRoleButton>
            {onToggleSave && isSaved ? (
              <SaveRoleButton isSaved={saved} onToggle={() => onToggleSave(job.id)} className="h-9 w-9" />
            ) : null}
            <Link href={detailPath} onClick={() => onLeaveBoard?.()} className="ml-auto text-sm font-medium text-[#0F766E] hover:underline">
              Full page
            </Link>
              </>
            )}
          </div>

          {facts.length > 0 ? (
            <div className="mt-4 grid grid-cols-2 gap-2">
              {facts.map((fact) => (
                <Fact key={fact.label} label={fact.label} value={fact.value} wrap={fact.wrap} />
              ))}
            </div>
          ) : null}

          {stack.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {stack.slice(0, 10).map((tag) => (
                <span key={tag} className="rounded-full border border-slate-200 px-2 py-0.5 text-xs text-slate-600">
                  {tag}
                </span>
              ))}
            </div>
          ) : null}

          <div className="mt-5">
            {descriptionOpensWithAbout(description) ? null : (
              <h3 className="cp-job-desc-heading">About the role</h3>
            )}
            <div className={descriptionOpensWithAbout(description) ? "" : "mt-2"}>
              <FormattedDescription text={description} maxLen={3600} />
              {!description && !descriptionPending ? (
                <p className="cp-job-desc">This information is not provided by the employer.</p>
              ) : null}
            </div>
          </div>

          {compassOnboard ? (
            <div className="mt-5">
              <button
                type="button"
                onClick={() => onContinue?.()}
                className="inline-flex h-9 items-center rounded-md bg-[#0F766E] px-4 text-sm font-semibold text-white hover:brightness-95"
              >
                Continue →
              </button>
            </div>
          ) : (
          <div className="mt-5">
            <ApplyRoleButton
              jobId={job.id}
              note={false}
              wrapClassName="inline-flex items-start"
              className="h-9 rounded-md bg-[#0F766E] px-4 text-sm font-semibold text-white hover:brightness-95"
            >
              Apply
            </ApplyRoleButton>
          </div>
          )}

          {!compassOnboard && similarJobs.length > 0 ? (
            <div className="mt-6">
              <div className="text-xs font-medium text-slate-500">Similar roles</div>
              <div className="mt-2 space-y-1.5">
                {similarJobs.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (onSelectJobId) {
                        onSelectJobId(s.id);
                        return;
                      }
                      router.push(`/jobs?jobId=${encodeURIComponent(s.id)}`);
                    }}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-left hover:border-teal-300 hover:bg-teal-50/40"
                  >
                    <div className="truncate text-sm font-medium text-slate-900">{displayJobTitle(s.title)}</div>
                    <div className="mt-0.5 truncate text-xs text-slate-500">
                      {s.company} · {formatJobSalary(s)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </aside>
    </div>,
    document.body,
  );
}
