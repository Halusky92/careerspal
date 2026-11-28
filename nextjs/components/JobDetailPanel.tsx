"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Job } from "../types";
import CompanyLogo from "./CompanyLogo";
import { createCompanySlug, createJobSlug } from "../lib/jobs";
import FormattedDescription from "./FormattedDescription";
import { formatJobSalary } from "../lib/formatSalary";
import { visiblePostingTools } from "../lib/postingTools";
import { publicPostedLabel } from "../lib/formatPosted";
import { geographyLabel, inferWorkMode } from "../lib/workMode";
import FeaturedBadge from "./FeaturedBadge";
import NewListingBadge from "./NewListingBadge";
import PremiumWindowBadge from "./PremiumWindowBadge";
import { isPaidFeaturedListing } from "../lib/featuredListing";
import { isEarlyAccessListing } from "../lib/listingWindow";
import { trackJobView } from "../lib/trackJobEvent";
import { formatSourcedDescription } from "../lib/sourcing/normalization/description";
import { authFetch } from "../lib/authFetch";
import { useSupabaseAuth } from "./Providers";

type JobDetailPanelProps = {
  job: Job | null;
  allJobs: Job[];
  onClose: () => void;
  onApply: (job: Job) => void;
  onSelectJobId?: (jobId: string) => void;
  onToggleSave?: (jobId: string) => void;
  isSaved?: (jobId: string) => boolean;
};

// description rendering is centralized in <FormattedDescription />

const formatPosted = (job: Job) => publicPostedLabel(job.timestamp, job.postedAt);

function descriptionOpensWithAbout(text: string) {
  const formatted = formatSourcedDescription(text);
  const first = formatted.split("\n").map((line) => line.trim()).find(Boolean) || "";
  return /^(about\b|who we are$)/i.test(first.replace(/:$/, ""));
}

export default function JobDetailPanel({
  job,
  allJobs,
  onClose,
  onApply,
  onSelectJobId,
  onToggleSave,
  isSaved,
}: JobDetailPanelProps) {
  const router = useRouter();
  const detailScrollRef = useRef<HTMLDivElement>(null);
  const { accessToken, loading: authLoading } = useSupabaseAuth();

  useEffect(() => {
    if (job?.id) trackJobView(job.id);
  }, [job?.id]);

  useEffect(() => {
    detailScrollRef.current?.scrollTo({ top: 0 });
  }, [job?.id]);

  const [fetchedDescription, setFetchedDescription] = useState<{ id: string; description: string } | null>(null);
  useEffect(() => {
    if (!job?.id || job.description || authLoading) return;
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
  }, [job?.id, job?.description, accessToken, authLoading]);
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
  const roleHref = detailPath;
  const companyHref = companyPath;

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

  if (!job) {
    return (
      <div className="sticky top-16 max-h-[calc(100vh-5rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="p-6">
          <div className="text-xs font-medium text-slate-500">
            Role details
          </div>
          <div className="mt-3 text-sm font-bold text-slate-600">
            Select a role to preview details.
          </div>
        </div>
      </div>
    );
  }

  const saved = isSaved ? isSaved(job.id) : false;

  return (
    <div className={["sticky top-16 flex max-h-[calc(100vh-5rem)] flex-col overflow-hidden rounded-xl border shadow-sm", isPaidFeaturedListing(job) ? job.planType === "Elite Managed" ? "border-[#c6a15b] bg-[#fbf8f2]" : "border-[#ddd4ee] bg-[#f6f3fb]" : "border-slate-200 bg-white"].join(" ")}>
      <div className="flex shrink-0 items-start justify-between gap-3 px-6 py-4 border-b border-slate-100">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="w-10 h-10 rounded-2xl overflow-hidden bg-white border border-slate-200/70 p-1 shrink-0">
            <CompanyLogo
              name={job.company}
              logoUrl={job.logo}
              website={job.companyWebsite || job.applyUrl}
              className="w-full h-full rounded-xl overflow-hidden bg-white"
              imageClassName="w-full h-full object-contain"
              fallbackClassName="text-[10px]"
            />
          </div>
          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="text-xs font-medium text-slate-500">
              Role details
            </div>
            <Link
              href={roleHref}
              onClick={(e) => e.stopPropagation()}
              className="block text-sm font-bold leading-snug text-slate-900 line-clamp-2 break-words hover:text-indigo-700 hover:underline decoration-indigo-300 underline-offset-2"
              title={job.title}
            >
              {job.title}
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onToggleSave && isSaved && (
            <button
              onClick={() => onToggleSave(job.id)}
              className={[
                "flex h-10 w-10 items-center justify-center bg-transparent",
                saved ? "text-red-700" : "text-slate-400 hover:text-red-700",
              ].join(" ")}
              aria-pressed={saved ? "true" : "false"}
              aria-label={saved ? "Unsave role" : "Save role"}
              title={saved ? "Saved" : "Save"}
            >
              <svg className="w-5 h-5" fill={saved ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                />
              </svg>
            </button>
          )}
          <button
            onClick={onClose}
            className="h-10 w-10 rounded-2xl border border-slate-200/70 bg-white text-slate-500 hover:border-indigo-200 hover:text-indigo-700 flex items-center justify-center"
            aria-label="Close details"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      <div key={job.id} ref={detailScrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain pb-6">
        <div className="px-6 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            {job.type && job.type !== "Unknown" ? (
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${
                  job.type === "Contract"
                    ? "bg-amber-50 border-amber-200 text-amber-800"
                    : "bg-slate-50 border-slate-200/70 text-slate-700"
                }`}
              >
                {job.type}
              </span>
            ) : null}
            {(() => {
              const mode = inferWorkMode(job);
              const place = geographyLabel(job);
              const placeLabel = place && place !== "Not specified" ? place : "";
              return (
                <>
                  {placeLabel ? (
                    <span className="inline-flex items-center rounded-full bg-slate-50 border border-slate-200/70 px-3 py-1 text-xs font-medium text-slate-700">
                      {placeLabel}
                    </span>
                  ) : null}
                  {mode ? (
                    <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-medium text-emerald-700">
                      {mode}
                    </span>
                  ) : null}
                </>
              );
            })()}
            {formatPosted(job) ? (
              <span className="inline-flex items-center rounded-full bg-white border border-slate-200/70 px-3 py-1 text-xs font-medium text-slate-600">
                Posted {formatPosted(job)}
              </span>
            ) : null}
            {isPaidFeaturedListing(job) ? <FeaturedBadge job={job} /> : isEarlyAccessListing(job) ? <PremiumWindowBadge job={job} /> : <NewListingBadge job={job} />}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <a
                href={companyHref}
                className="text-sm font-semibold text-indigo-700 hover:text-indigo-800 hover:underline decoration-indigo-300 underline-offset-2 truncate"
              >
                {job.company}
              </a>
              <div className="text-sm font-semibold text-slate-900 mt-1">
                {formatJobSalary(job)}
              </div>
            </div>
            <button
              onClick={() => onApply(job)}
              className="h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 active:bg-indigo-800 transition-colors"
            >
              Apply
            </button>
          </div>

          {stack.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {stack.slice(0, 10).map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center rounded-full bg-white border border-slate-200/70 px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          <div className="mt-5">
            {descriptionOpensWithAbout(description) ? null : (
              <div className="text-xs font-medium text-slate-500">
                About the role
              </div>
            )}
            <div className={descriptionOpensWithAbout(description) ? "" : "mt-3"}>
              <FormattedDescription text={description} maxLen={3600} className="space-y-3" />
              {!description && !descriptionPending ? (
                <p className="text-sm font-medium text-slate-700 leading-relaxed">Description is being updated.</p>
              ) : null}
            </div>
          </div>

          {similarJobs.length > 0 && (
            <div className="mt-7">
              <div className="text-xs font-medium text-slate-500">
                Similar roles
              </div>
              <div className="mt-3 space-y-2">
                {similarJobs.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      if (onSelectJobId) {
                        onSelectJobId(s.id);
                        return;
                      }
                      router.push(`/jobs?jobId=${encodeURIComponent(s.id)}`);
                    }}
                    className="w-full text-left rounded-2xl border border-slate-200/60 bg-white px-4 py-3 hover:border-indigo-200 hover:bg-indigo-50/40 transition-colors"
                  >
                    <div className="text-xs font-bold text-slate-900 truncate">{s.title}</div>
                    <div className="text-xs font-medium text-slate-500 mt-1 truncate">
                      {s.company} • {formatJobSalary(s)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

