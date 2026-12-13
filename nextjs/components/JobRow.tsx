"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Job } from "../types";
import CompanyLogo from "./CompanyLogo";
import { createCompanySlug, createJobSlug } from "../lib/jobs";
import { rolePreviewBullets } from "../lib/sourcing/normalization/description";
import { formatJobSalary } from "../lib/formatSalary";
import { cardPlaceLabel, shownWorkMode } from "../lib/workMode";
import WorkModeMark, { workModeMarkLabel } from "./WorkModeMark";
import { isPaidFeaturedListing } from "../lib/featuredListing";
import FeaturedBadge from "./FeaturedBadge";
import NewListingBadge from "./NewListingBadge";
import PremiumWindowBadge from "./PremiumWindowBadge";
import { isEarlyAccessListing, isNewListing } from "../lib/listingWindow";
import { publicPostedLabel } from "../lib/formatPosted";
import { displayJobTitle } from "../lib/displayTitle";
import SaveRoleButton from "./SaveRoleButton";

export type JobRowAction = "copy_link" | "open_new_tab";

export type JobRowVariant = "board" | "home";

type JobRowProps = {
  job: Job;
  variant?: JobRowVariant;
  selected?: boolean;
  expanded?: boolean;
  isSaved?: boolean;
  showSave?: boolean;
  showMenu?: boolean;
  onSelect: () => void;
  onToggleSave?: () => void;
  onApply: () => void;
  onAction?: (action: JobRowAction) => void;
  onOpenCompany?: (companyName: string) => void;
  onOpenRole?: () => void;
};

const formatTimeAgo = (job: Job) => publicPostedLabel(job.timestamp, job.postedAt);

export default function JobRow({
  job,
  selected = false,
  expanded = false,
  isSaved = false,
  showSave = true,
  showMenu = true,
  onSelect,
  onToggleSave,
  onApply,
  onAction,
  onOpenCompany,
  onOpenRole,
}: JobRowProps) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  const rawSlug = (job.companySlug || "").toString().trim();
  const safeSlug = rawSlug && rawSlug !== "undefined" && rawSlug !== "null" ? rawSlug : "";
  const companyHref = `/companies/${(safeSlug || createCompanySlug({ name: job.company || "Company" })).trim()}`;

  const isElite = job.planType === "Elite Managed";
  const isBoosted = isPaidFeaturedListing(job);
  const isEarly = isEarlyAccessListing(job);
  const isNew = isNewListing(job);
  const isPrivate = job.status === "private" || job.status === "invite_only";
  const workMode = useMemo(() => shownWorkMode(job), [job]);
  const place = useMemo(() => cardPlaceLabel(job), [job]);
  const timeAgo = useMemo(() => formatTimeAgo(job), [job.timestamp, job.postedAt]);
  const detailHref = `/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`;
  const openJobPage = () => {
    onOpenRole?.();
    router.push(detailHref);
  };
  const onPhone = () => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches;
  const title = displayJobTitle(job.title);
  const salary = formatJobSalary(job);
  const salaryKnown = Boolean(salary) && salary !== "Salary listed";
  const modeLine = workMode ? workModeMarkLabel(workMode, job.type) : "";
  const previewBullets = useMemo(() => {
    if (!expanded) return [];
    const fromText = rolePreviewBullets(job.description || "");
    if (fromText.length || (job.description || "").trim()) return fromText;
    return job.preview || [];
  }, [expanded, job.description, job.preview]);

  const mark = isBoosted ? (
    <FeaturedBadge job={job} size="sm" />
  ) : isEarly ? (
    <PremiumWindowBadge job={job} size="sm" />
  ) : isNew ? (
    <NewListingBadge job={job} size="sm" />
  ) : null;

  return (
    <div
      className={[
        "cp-job-card group relative border",
        menuOpen ? "z-30 overflow-visible" : "overflow-hidden",
        isBoosted
          ? isElite
            ? "bg-[#fbf8f2] border-[#c6a15b]"
            : "bg-[#f6f3fb] border-[#cfc6e4]"
          : isEarly
            ? "bg-[#fbf8f2] border-[#c6a15b]"
            : isNew
              ? "bg-[#fefcf6] border-[#efe6d4]"
              : "bg-[#fffdf8] border-[#c8c2dc]",
        selected ? "ring-2 ring-teal-600 ring-offset-1 ring-offset-[#f4f6f8]" : "",
        isPrivate ? "opacity-80" : "",
      ].join(" ")}
      role="button"
      tabIndex={0}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest("button")) return;
        if (onPhone()) {
          openJobPage();
          return;
        }
        if (target.closest("a")) return;
        setMenuOpen(false);
        onSelect();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        if ((e.target as HTMLElement).closest("button, a")) return;
        e.preventDefault();
        if (onPhone()) {
          openJobPage();
          return;
        }
        setMenuOpen(false);
        onSelect();
      }}
      aria-current={selected ? "true" : undefined}
      aria-expanded={expanded ? "true" : "false"}
    >
      <div className="px-3 py-2.5 sm:hidden">
        <div className="flex items-start gap-2.5">
          <div className="relative h-10 w-10 shrink-0">
            <div className="h-10 w-10 overflow-hidden rounded-md border border-slate-200 bg-white">
              <CompanyLogo
                name={job.company}
                logoUrl={job.logo}
                website={job.companyWebsite || job.applyUrl}
                className="h-full w-full bg-white"
                imageClassName="h-full w-full object-contain"
                fallbackClassName="text-[9px]"
              />
            </div>
            {mark ? <span className="pointer-events-none absolute -left-1.5 -top-1.5 z-10 leading-none">{mark}</span> : null}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <h3 className="min-w-0 flex-1 text-[15px] font-semibold leading-5 text-slate-900">{title}</h3>
              {showSave && onToggleSave ? (
                <SaveRoleButton isSaved={isSaved} onToggle={onToggleSave} className="h-8 w-8" iconClassName="h-4 w-4" />
              ) : null}
            </div>
            <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-slate-600">
              <span className="font-medium text-slate-700" title={job.company}>
                {job.company}
              </span>
              {isPrivate ? (
                <span className="shrink-0 rounded bg-slate-900 px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-white">
                  Invite only
                </span>
              ) : null}
              {job.companyVerified ? (
                <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-emerald-700">
                  Verified
                </span>
              ) : null}
            </p>
            {salary ? (
              <p className={`mt-1 text-sm font-semibold leading-5 ${salaryKnown ? "text-teal-700" : "text-slate-500"}`}>{salary}</p>
            ) : null}
          </div>
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-[#e4e0ee] pt-2">
          <div className="min-w-0 text-[13px] leading-5 text-slate-600">
            {place || timeAgo ? (
              <p className="flex flex-wrap items-baseline gap-x-1.5">
                {place ? <span className="min-w-0 break-words">{place}</span> : null}
                {timeAgo ? <span className="shrink-0 whitespace-nowrap text-xs text-slate-400">{timeAgo}</span> : null}
              </p>
            ) : null}
            {modeLine ? <p>{modeLine}</p> : null}
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onApply();
            }}
            className="h-9 shrink-0 rounded-md bg-teal-600 px-4 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Apply
          </button>
        </div>
      </div>

      <div className="hidden items-center gap-2.5 px-2.5 py-2 sm:flex">
        <div className="relative h-9 w-9 shrink-0">
          <div className="h-9 w-9 overflow-hidden rounded-md border border-slate-200 bg-white">
            <CompanyLogo
              name={job.company}
              logoUrl={job.logo}
              website={job.companyWebsite || job.applyUrl}
              className="h-full w-full bg-white"
              imageClassName="h-full w-full object-contain"
              fallbackClassName="text-[9px]"
            />
          </div>
          {mark ? <span className="pointer-events-none absolute -left-1.5 -top-1.5 z-10 leading-none">{mark}</span> : null}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold leading-5 text-slate-900">{title}</h3>
          <p className="mt-0.5 flex min-w-0 items-center gap-x-1.5 overflow-hidden text-xs text-slate-500">
            <a
              className="min-w-0 truncate font-medium text-slate-700 hover:text-teal-800"
              onClick={(e) => {
                e.stopPropagation();
                if (onOpenCompany) {
                  e.preventDefault();
                  onOpenCompany(job.company);
                }
              }}
              title={job.company}
              href={companyHref}
            >
              {job.company}
            </a>
            {isPrivate ? (
              <span className="shrink-0 rounded bg-slate-900 px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-white">
                Invite only
              </span>
            ) : null}
            {workMode ? <WorkModeMark mode={workMode} type={job.type} className="shrink-0 px-1.5 py-px text-[10px]" /> : null}
            {place ? <span className="hidden min-w-0 truncate sm:inline">{place}</span> : null}
            {timeAgo ? <span className="hidden shrink-0 text-slate-400 sm:inline">{timeAgo}</span> : null}
            {job.companyVerified ? (
              <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-emerald-700">
                Verified
              </span>
            ) : null}
          </p>
        </div>

        <p className="shrink-0 text-xs font-semibold tabular-nums text-slate-900 sm:text-sm">{formatJobSalary(job)}</p>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onApply();
          }}
          className="h-7 shrink-0 rounded-md bg-teal-600 px-2.5 text-xs font-semibold text-white hover:bg-teal-700"
        >
          Apply
        </button>
        {showSave && onToggleSave ? (
          <SaveRoleButton isSaved={isSaved} onToggle={onToggleSave} className="h-7 w-7" iconClassName="h-3.5 w-3.5" />
        ) : null}
        {showMenu ? (
          <div className="relative hidden sm:block">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((prev) => !prev);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-haspopup="menu"
              aria-expanded={menuOpen ? "true" : "false"}
              aria-label="More actions"
            >
              <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                <path d="M6 10a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zm5.5 0a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zm5.5 0a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
              </svg>
            </button>
            {menuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-full z-40 mt-1 w-40 rounded-md border border-slate-200 bg-white py-1 shadow-lg"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  role="menuitem"
                  className="w-full px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                  onClick={async () => {
                    setMenuOpen(false);
                    onAction?.("copy_link");
                    try {
                      await navigator.clipboard.writeText(window.location.origin + detailHref);
                    } catch {
                      // ignore
                    }
                  }}
                >
                  Copy link
                </button>
                <button
                  role="menuitem"
                  className="w-full px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenRole?.();
                    onAction?.("open_new_tab");
                    window.open(detailHref, "_blank", "noopener,noreferrer");
                  }}
                >
                  Open details
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {expanded ? (
        <div className="border-t border-slate-200 px-3 py-2 sm:hidden">
          {previewBullets.length > 0 ? (
            <ul className="space-y-1">
              {previewBullets.map((line) => (
                <li key={line} className="flex gap-2 text-[13px] leading-5 text-slate-700">
                  <span className="mt-[0.55rem] h-1 w-1 shrink-0 rounded-full bg-slate-400" aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <Link href={detailHref} onClick={(e) => e.stopPropagation()} className="mt-2 inline-flex text-sm font-medium text-teal-800">
            View role
          </Link>
        </div>
      ) : null}
    </div>
  );
}
