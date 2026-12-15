"use client";

import Link from "next/link";
import { Job } from "../types";
import CompanyLogo from "./CompanyLogo";
import JobCardFacts, { jobCardFacts } from "./JobCardFacts";
import { isPaidFeaturedListing } from "../lib/featuredListing";
import NewListingBadge from "./NewListingBadge";
import { isEarlyAccessListing, isNewListing } from "../lib/listingWindow";
import ApplyRoleButton from "./ApplyRoleButton";
import { displayJobTitle } from "../lib/displayTitle";
import SaveRoleButton from "./SaveRoleButton";

export default function HomePreviewCard({
  job,
  isSaved = false,
  onToggleSave,
  layout = "home",
}: {
  job: Job;
  isSaved?: boolean;
  onToggleSave?: () => void;
  /** Phone keeps the mobile card at every width. Compass is that card, a step larger. */
  layout?: "home" | "phone" | "compass";
}) {
  const compass = layout === "compass";
  const phone = layout === "phone" || compass;
  const href = `/jobs?jobId=${encodeURIComponent(job.id)}`;
  const featured = isPaidFeaturedListing(job);
  const isEarly = isEarlyAccessListing(job);
  const isNew = isNewListing(job);
  const elite = job.planType === "Elite Managed";
  const title = displayJobTitle(job.title);
  const facts = jobCardFacts(job);
  const payClass = compass ? "text-sm" : "text-xs";
  const apply = () => (
    <ApplyRoleButton
      jobId={job.id}
      note={false}
      className={`inline-flex shrink-0 items-center gap-1 rounded-md bg-teal-600 font-semibold text-white hover:bg-teal-700 ${compass ? "h-8 px-3 text-sm" : "h-7 px-2.5 text-xs"}`}
    >
      Apply
      <svg viewBox="0 0 16 16" className={compass ? "h-4 w-4" : "h-3.5 w-3.5"} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </ApplyRoleButton>
  );

  const logo = (size: "sm" | "md" | "lg") => (
    <div className={size === "lg" ? "relative h-12 w-12 shrink-0" : "relative h-11 w-11 shrink-0"}>
      <div className={`${size === "lg" ? "h-12 w-12" : "h-11 w-11"} overflow-hidden rounded-xl border border-slate-200 bg-white`}>
        <CompanyLogo
          name={job.company}
          logoUrl={job.logo}
          website={job.companyWebsite}
          className="h-full w-full"
          imageClassName="h-full w-full object-contain bg-white"
          fallbackClassName="text-[9px]"
        />
      </div>
    </div>
  );

  return (
    <div
      className={[
        "cp-job-card group relative overflow-hidden border",
        featured
          ? elite
            ? "border-[#c6a15b] bg-[#fbf8f2]"
            : "border-[#cfc6e4] bg-[#f6f3fb]"
          : isEarly
            ? "border-[#c6a15b] bg-[#fbf8f2]"
            : isNew
              ? "border-[#efe6d4] bg-[#fefcf6]"
              : "border-[#c8c2dc] bg-[#fffdf8]",
      ].join(" ")}
    >
      <div className={compass ? "relative px-4 py-4" : phone ? "relative px-2.5 py-2" : "relative px-2.5 py-2 sm:hidden"}>
        <Link href={href} unstable_dynamicOnHover className="absolute inset-0 z-0" aria-label={title} />
        <div className="pointer-events-none relative z-10 flex items-start gap-2.5">
          {logo(compass ? "lg" : "sm")}
          <div className="min-w-0 flex-1 text-left">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className={`flex min-w-0 flex-wrap items-center gap-1.5 font-medium text-slate-700 ${compass ? "text-sm" : "text-xs"}`}>
                  <span>{job.company}</span>
                  {isNew ? <NewListingBadge job={job} size="sm" /> : null}
                </p>
                <h3 className={`font-semibold text-slate-900 ${compass ? "text-base leading-6" : "text-sm leading-5"}`}>{title}</h3>
              </div>
              <div className="pointer-events-auto flex shrink-0 items-center gap-0.5">
                {facts.posted ? <span className="cp-posted whitespace-nowrap text-xs text-slate-500">{facts.posted}</span> : null}
                {onToggleSave ? (
                  <SaveRoleButton
                    isSaved={isSaved}
                    onToggle={onToggleSave}
                    className={compass ? "h-8 w-8" : "h-7 w-7"}
                    iconClassName={compass ? "h-4 w-4" : "h-3.5 w-3.5"}
                  />
                ) : null}
              </div>
            </div>
            <JobCardFacts job={job} compact={!compass} />
            <div className="pointer-events-auto relative z-10 mt-1 flex items-center gap-2">
              {facts.pay ? <span className={`whitespace-nowrap font-semibold text-teal-700 ${payClass}`}>{facts.pay}</span> : null}
              <div className="ml-auto">{apply()}</div>
            </div>
          </div>
        </div>
      </div>

      <div className={phone ? "hidden" : "hidden px-2.5 py-2 sm:block"}>
        <div className="flex items-start gap-2.5">
          {logo("sm")}
          <div className="min-w-0 flex-1 text-left">
            <div className="flex items-start justify-between gap-2">
              <Link href={href} unstable_dynamicOnHover className="min-w-0">
                <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-medium text-slate-700">
                  <span>{job.company}</span>
                  {isNew ? <NewListingBadge job={job} size="sm" /> : null}
                </p>
                <h3 className="text-sm font-semibold leading-5 text-slate-900 group-hover:text-teal-800">{title}</h3>
              </Link>
              <div className="flex shrink-0 items-center gap-0.5">
                {facts.posted ? <span className="cp-posted whitespace-nowrap text-xs text-slate-500">{facts.posted}</span> : null}
                {onToggleSave ? <SaveRoleButton isSaved={isSaved} onToggle={onToggleSave} className="h-7 w-7" iconClassName="h-3.5 w-3.5" /> : null}
              </div>
            </div>
            <JobCardFacts job={job} compact />
            <div className="mt-1 flex items-center gap-2">
              {facts.pay ? <span className="whitespace-nowrap text-xs font-semibold text-teal-700">{facts.pay}</span> : null}
              <div className="ml-auto">{apply()}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
