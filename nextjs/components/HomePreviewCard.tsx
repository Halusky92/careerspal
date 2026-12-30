"use client";

import type { MouseEvent } from "react";
import HoverLink from "./HoverLink";
import type { Job } from "../types";
import CompanyLogo from "./CompanyLogo";
import JobCardFacts, { jobCardFacts } from "./JobCardFacts";
import NewListingBadge from "./NewListingBadge";
import ApplyRoleButton from "./ApplyRoleButton";
import { displayJobTitle } from "../lib/displayTitle";
import SaveRoleButton from "./SaveRoleButton";
import { isNewListing } from "../lib/listingWindow";

export default function HomePreviewCard({
  job,
  isSaved = false,
  onToggleSave,
  onOpen,
  onApply,
  href: hrefOverride,
  selected = false,
  layout = "home",
  tight = false,
  note = "",
  hideCompany = false,
  hideApply = false,
}: {
  job: Job;
  isSaved?: boolean;
  onToggleSave?: () => void;
  /** On the board, a click opens the role panel instead of leaving the page. */
  onOpen?: () => void;
  /** Compass Apply starts the monthly payment for this role. */
  onApply?: () => void;
  /** Address in the card link. The jobs board passes the role page. Compass passes its own. */
  href?: string;
  selected?: boolean;
  /** Phone, home, and compass all use the same roomy card. */
  layout?: "home" | "phone" | "compass";
  /** Smaller type for the three similar-role cards. */
  tight?: boolean;
  /** One line under the title when the company uses another name for the same work. */
  note?: string;
  /** Company profile already names the employer, so the card can lead with the role. */
  hideCompany?: boolean;
  /** Compass onboarding cards open the role panel and do not show Apply. */
  hideApply?: boolean;
}) {
  const compass = layout === "compass";
  const href = hrefOverride || `/jobs?jobId=${encodeURIComponent(job.id)}`;
  const isNew = isNewListing(job);
  const title = displayJobTitle(job.title);
  const facts = jobCardFacts(job);
  const openInPlace = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onOpen?.();
  };

  return (
    <div className={`cp-job-card group relative rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] text-[#231F33] ${hideCompany || compass ? "px-3 py-2.5 sm:px-3.5 sm:py-3" : "px-3 py-3 sm:px-4 sm:py-4"} ${selected ? "is-selected" : ""}`}>
      {onOpen && hrefOverride ? (
        <a href={href} onClick={openInPlace} className="absolute inset-0 z-0 rounded-xl" aria-label={title} aria-current={selected ? "true" : undefined} />
      ) : onOpen ? (
        <button type="button" onClick={onOpen} className="absolute inset-0 z-0 rounded-xl" aria-label={title} aria-current={selected ? "true" : undefined} />
      ) : (
        <HoverLink href={href} className="absolute inset-0 z-0 rounded-xl" aria-label={title} />
      )}
      <div className={`pointer-events-none relative z-10 flex items-start ${hideCompany ? "" : "gap-2.5"}`}>
        {hideCompany ? null : (
        <div className={`relative shrink-0 ${compass ? "h-10 w-10" : "h-9 w-9"}`}>
          <div className={`${compass ? "h-10 w-10" : "h-9 w-9"} overflow-hidden rounded-xl border border-slate-200 bg-white`}>
            <CompanyLogo
              name={job.company}
              logoUrl={job.logo}
              website={job.companyWebsite}
              className="h-full w-full"
              imageClassName="h-full w-full object-contain bg-white"
              fallbackClassName="text-[10px]"
            />
          </div>
        </div>
        )}
        <div className="min-w-0 flex-1 text-left">
          <div className="flex items-start justify-between gap-3">
            <p className={`flex min-w-0 items-center gap-1.5 font-medium text-[#5F5A6B] ${hideCompany ? "sr-only" : tight ? "text-[11px] leading-4" : "flex-wrap text-sm"}`}>
              <span>{job.company}</span>
              {isNew ? <NewListingBadge job={job} size="sm" /> : null}
            </p>
            <div className="pointer-events-none flex shrink-0 items-center gap-1">
              {facts.posted ? <span className="cp-posted whitespace-nowrap text-xs text-[#5F5A6B]">{facts.posted}</span> : null}
              {onToggleSave ? (
                <SaveRoleButton
                  isSaved={isSaved}
                  onToggle={onToggleSave}
                  frameClassName="pointer-events-auto"
                  className={compass ? "h-8 w-8" : "h-7 w-7"}
                  iconClassName="h-3.5 w-3.5"
                />
              ) : null}
            </div>
          </div>
          <h3 className={`${hideCompany ? "text-base leading-5" : "mt-0.5"} font-semibold text-[#231F33] ${tight ? "line-clamp-2 text-xs leading-4" : compass || hideCompany ? "text-base leading-5" : "text-sm leading-5"}`}>
            {title}
            {hideCompany && isNew ? (
              <>
                {" "}
                <NewListingBadge job={job} size="sm" />
              </>
            ) : null}
          </h3>
          {note ? <p className="mt-1 text-sm leading-5 text-[#5F5A6B]">{note}</p> : null}
          <JobCardFacts job={job} compact={!compass} />
          <div className={`pointer-events-none relative z-10 flex items-end justify-between gap-2 ${hideCompany ? "mt-1.5" : "mt-2"}`}>
            {facts.pay ? (
              <span className={`min-w-0 font-semibold text-[#0F766E] ${tight ? "text-xs leading-4" : compass ? "text-lg leading-6" : "text-base leading-5"}`}>{facts.pay}</span>
            ) : (
              <span />
            )}
            {hideApply ? (
              <span className="cp-compass-card-chevron text-lg leading-none text-[#5F5A6B]" aria-hidden="true">›</span>
            ) : onApply ? (
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onApply();
                }}
                className={`pointer-events-auto inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0F766E] font-semibold text-white hover:brightness-95 active:scale-[0.96] active:brightness-90 ${tight ? "h-6 px-2 text-[11px]" : compass ? "h-8 px-3 text-sm" : "h-7 px-2.5 text-sm"}`}
              >
                Apply
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            ) : (
              <ApplyRoleButton
                jobId={job.id}
                note={false}
                wrapClassName="pointer-events-auto inline-flex"
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0F766E] font-semibold text-white hover:brightness-95 ${tight ? "h-6 px-2 text-[11px]" : compass ? "h-8 px-3 text-sm" : "h-7 px-2.5 text-sm"}`}
              >
                Apply
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </ApplyRoleButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
