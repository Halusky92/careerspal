"use client";

import React, { useState } from "react";
import { Job } from "../types";
import CompanyLogo from "./CompanyLogo";
import { createCompanySlug, createJobSlug } from "../lib/jobs";
import { isPaidFeaturedListing } from "../lib/featuredListing";
import NewListingBadge from "./NewListingBadge";
import { isEarlyAccessListing, isNewListing } from "../lib/listingWindow";
import ApplyRoleButton from "./ApplyRoleButton";
import { displayJobTitle } from "../lib/displayTitle";
import JobCardFacts, { jobCardFacts } from "./JobCardFacts";
import SaveRoleButton from "./SaveRoleButton";

export type JobRowAction = "copy_link" | "open_new_tab";

export type JobRowVariant = "board" | "home";

type JobRowProps = {
  job: Job;
  variant?: JobRowVariant;
  /** Phone keeps the mobile card at every width. */
  layout?: "board" | "phone";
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

export default function JobRow({
  job,
  layout = "board",
  selected = false,
  isSaved = false,
  showSave = true,
  showMenu = true,
  onSelect,
  onToggleSave,
  onApply: _onApply,
  onAction,
  onOpenCompany,
  onOpenRole,
}: JobRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const phone = layout === "phone";

  const rawSlug = (job.companySlug || "").toString().trim();
  const safeSlug = rawSlug && rawSlug !== "undefined" && rawSlug !== "null" ? rawSlug : "";
  const companyHref = `/companies/${(safeSlug || createCompanySlug({ name: job.company || "Company" })).trim()}`;

  const isElite = job.planType === "Elite Managed";
  const isBoosted = isPaidFeaturedListing(job);
  const isEarly = isEarlyAccessListing(job);
  const isNew = isNewListing(job);
  const isPrivate = job.status === "private" || job.status === "invite_only";
  const detailHref = `/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`;
  const title = displayJobTitle(job.title);
  const facts = jobCardFacts(job);
  const apply = () => (
    <ApplyRoleButton
      jobId={job.id}
      note={false}
      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-teal-600 px-2.5 text-xs font-semibold text-white hover:bg-teal-700"
    >
      Apply
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </ApplyRoleButton>
  );
  const logo = () => (
    <div className="relative h-11 w-11 shrink-0">
      <div className="h-11 w-11 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <CompanyLogo
          name={job.company}
          logoUrl={job.logo}
          website={job.companyWebsite}
          className="h-full w-full bg-white"
          imageClassName="h-full w-full object-contain"
          fallbackClassName="text-[9px]"
        />
      </div>
    </div>
  );
  const postedHeart = () => (
    <div className="flex shrink-0 items-center gap-0.5">
      {facts.posted ? <span className="cp-posted whitespace-nowrap text-xs text-slate-500">{facts.posted}</span> : null}
      {showSave && onToggleSave ? <SaveRoleButton isSaved={isSaved} onToggle={onToggleSave} className="h-7 w-7" iconClassName="h-3.5 w-3.5" /> : null}
    </div>
  );

  return (
    <div
      className={[
        "cp-job-card group relative border",
        menuOpen ? "z-30 overflow-visible" : "overflow-hidden",
        isBoosted
          ? isElite
            ? "bg-[#E9E5F0] border-[#E5D69E]"
            : "bg-[#F1EEF7] border-[#D5CDE3]"
          : isEarly
            ? "bg-[#E9E5F0] border-[#E5D69E]"
            : isNew
              ? "bg-[#F8F7FC] border-[#D5CDE3]"
              : "bg-[#E9E5F0] border-[#D5CDE3]",
        selected ? "ring-2 ring-teal-600 ring-offset-1 ring-offset-[#F1EEF7]" : "",
        isPrivate ? "opacity-80" : "",
      ].join(" ")}
      role="button"
      tabIndex={0}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest("button, a")) return;
        setMenuOpen(false);
        onSelect();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        if ((e.target as HTMLElement).closest("button, a")) return;
        e.preventDefault();
        setMenuOpen(false);
        onSelect();
      }}
      aria-current={selected ? "true" : undefined}
    >
      <div className={phone ? "px-2.5 py-2" : "px-2.5 py-2 sm:hidden"}>
        <div className="flex items-start gap-2.5">
          {logo()}
          <div className="min-w-0 flex-1 text-left">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-medium text-slate-700" title={job.company}>
                  <span>{job.company}</span>
                  {isNew ? <NewListingBadge job={job} size="sm" /> : null}
                </p>
                <h3 className="text-sm font-semibold leading-5 text-slate-900">{title}</h3>
              </div>
              {postedHeart()}
            </div>
            <JobCardFacts job={job} compact />
            <div className="mt-1 flex items-center gap-2">
              {facts.pay ? <span className="whitespace-nowrap text-xs font-semibold text-teal-700">{facts.pay}</span> : null}
              <div className="ml-auto">{apply()}</div>
            </div>
          </div>
        </div>
      </div>

      <div className={phone ? "hidden" : "hidden px-2.5 py-2 sm:block"}>
        <div className="flex items-start gap-2.5">
        {logo()}
        <div className="min-w-0 flex-1 text-left">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-medium text-slate-700">
                <a
                  className="min-w-0 font-medium text-slate-700 hover:text-[#0F766E]"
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
                {isNew ? <NewListingBadge job={job} size="sm" /> : null}
              </p>
              <h3 className="text-sm font-semibold leading-5 text-slate-900">{title}</h3>
            </div>
            {postedHeart()}
          </div>
          <JobCardFacts job={job} compact />
          <div className="mt-1 flex items-center gap-2">
            {facts.pay ? <span className="whitespace-nowrap text-xs font-semibold text-teal-700">{facts.pay}</span> : null}
            <div className="ml-auto">{apply()}</div>
          </div>
        </div>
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
      </div>
    </div>
  );
}
