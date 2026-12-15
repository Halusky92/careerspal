"use client";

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
  layout = "home",
}: {
  job: Job;
  isSaved?: boolean;
  onToggleSave?: () => void;
  /** On the board, a click opens the role panel instead of leaving the page. */
  onOpen?: () => void;
  /** Phone, home, and compass all use the same roomy card. */
  layout?: "home" | "phone" | "compass";
}) {
  const compass = layout === "compass";
  const href = `/jobs?jobId=${encodeURIComponent(job.id)}`;
  const isNew = isNewListing(job);
  const title = displayJobTitle(job.title);
  const facts = jobCardFacts(job);

  return (
    <div className="cp-job-card group relative rounded-2xl border border-[#29243B] bg-[#F5EDCF] px-4 py-4 text-[#29243B] sm:px-5 sm:py-5">
      {onOpen ? (
        <button type="button" onClick={onOpen} className="absolute inset-0 z-0 rounded-2xl" aria-label={title} />
      ) : (
        <HoverLink href={href} className="absolute inset-0 z-0 rounded-2xl" aria-label={title} />
      )}
      <div className="pointer-events-none relative z-10 flex items-start gap-3.5">
        <div className={`relative shrink-0 ${compass ? "h-14 w-14" : "h-12 w-12"}`}>
          <div className={`${compass ? "h-14 w-14" : "h-12 w-12"} overflow-hidden rounded-xl border border-slate-200 bg-white`}>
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
        <div className="min-w-0 flex-1 text-left">
          <div className="flex items-start justify-between gap-3">
            <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm font-medium text-[#706653]">
              <span>{job.company}</span>
              {isNew ? <NewListingBadge job={job} size="sm" /> : null}
            </p>
            <div className="pointer-events-auto flex shrink-0 items-center gap-1">
              {facts.posted ? <span className="cp-posted whitespace-nowrap text-xs text-[#706653]">{facts.posted}</span> : null}
              {onToggleSave ? (
                <SaveRoleButton
                  isSaved={isSaved}
                  onToggle={onToggleSave}
                  className={compass ? "h-9 w-9" : "h-8 w-8"}
                  iconClassName="h-4 w-4"
                />
              ) : null}
            </div>
          </div>
          <h3 className={`mt-1 font-semibold leading-6 text-[#29243B] ${compass ? "text-lg" : "text-base"}`}>{title}</h3>
          <JobCardFacts job={job} compact={!compass} />
          <div className="pointer-events-auto relative z-10 mt-3 flex items-end justify-between gap-3">
            {facts.pay ? (
              <span className={`min-w-0 font-semibold text-[#0F766E] ${compass ? "text-xl leading-7" : "text-lg leading-6"}`}>{facts.pay}</span>
            ) : (
              <span />
            )}
            <ApplyRoleButton
              jobId={job.id}
              note={false}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#0D9488] font-semibold text-white hover:bg-[#0F766E] ${compass ? "h-10 px-4 text-sm" : "h-9 px-3.5 text-sm"}`}
            >
              Apply
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </ApplyRoleButton>
          </div>
        </div>
      </div>
    </div>
  );
}
