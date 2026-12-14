"use client";

import Link from "next/link";
import { Job } from "../types";
import CompanyLogo from "./CompanyLogo";
import JobCardFacts from "./JobCardFacts";
import { isPaidFeaturedListing } from "../lib/featuredListing";
import FeaturedBadge from "./FeaturedBadge";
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
  const mark = featured ? (
    <FeaturedBadge job={job} size="sm" />
  ) : isNew ? (
    <NewListingBadge job={job} size="sm" />
  ) : null;

  const logo = (size: "sm" | "md" | "lg") => (
    <div className={size === "lg" ? "relative h-12 w-12 shrink-0" : size === "md" ? "relative h-10 w-10 shrink-0" : "relative h-9 w-9 shrink-0"}>
      <div className={`${size === "lg" ? "h-12 w-12" : size === "md" ? "h-10 w-10" : "h-9 w-9"} overflow-hidden rounded-md border border-slate-200 bg-white`}>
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
        <Link href={href} className="absolute inset-0 z-0" aria-label={title} />
        <div className="pointer-events-none relative z-10 flex items-start gap-2">
          {logo(compass ? "lg" : "sm")}
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <h3 className={`min-w-0 flex-1 font-semibold text-slate-900 ${compass ? "text-base leading-6" : "text-sm leading-5"}`}>{title}</h3>
              <ApplyRoleButton
                jobId={job.id}
                note={false}
                className={`pointer-events-auto relative z-10 shrink-0 rounded-md bg-teal-600 font-semibold text-white hover:bg-teal-700 ${compass ? "h-8 px-3 text-sm" : "h-7 px-2.5 text-xs"}`}
              >
                Apply
              </ApplyRoleButton>
              {onToggleSave ? (
                <SaveRoleButton
                  isSaved={isSaved}
                  onToggle={onToggleSave}
                  className={`pointer-events-auto relative z-10 ${compass ? "h-8 w-8" : "h-7 w-7"}`}
                  iconClassName={compass ? "h-4 w-4" : "h-3.5 w-3.5"}
                />
              ) : null}
            </div>
            <p className={`flex min-w-0 flex-wrap items-center gap-1.5 font-medium text-slate-700 ${compass ? "text-sm" : "text-xs"}`}>
              <span>{job.company}</span>
              {job.companyVerified ? (
                <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-emerald-700">
                  Verified
                </span>
              ) : null}
              {mark}
            </p>
            <JobCardFacts job={job} compact={!compass} />
          </div>
        </div>
      </div>

      <div className={phone ? "hidden" : "hidden items-start gap-2.5 px-2.5 py-2 sm:flex"}>
        <Link href={href} className="flex min-w-0 flex-1 items-start gap-2.5">
          {logo("sm")}
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-semibold leading-5 text-slate-900 group-hover:text-teal-800">{title}</h3>
            <p className="mt-0.5 flex min-w-0 items-center gap-x-1.5 overflow-hidden text-xs text-slate-500">
              <span className="min-w-0 truncate font-medium text-slate-700">{job.company}</span>
              {job.companyVerified ? (
                <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-emerald-700">
                  Verified
                </span>
              ) : null}
              {mark}
            </p>
            <JobCardFacts job={job} compact />
          </div>
        </Link>
        <ApplyRoleButton
          jobId={job.id}
          note={false}
          className="h-7 shrink-0 rounded-md bg-teal-600 px-2.5 text-xs font-semibold text-white hover:bg-teal-700"
        >
          Apply
        </ApplyRoleButton>
        {onToggleSave ? (
          <SaveRoleButton isSaved={isSaved} onToggle={onToggleSave} className="h-7 w-7" iconClassName="h-3.5 w-3.5" />
        ) : null}
      </div>
    </div>
  );
}
