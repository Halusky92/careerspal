"use client";

import Link from "next/link";
import { Job } from "../types";
import CompanyLogo from "./CompanyLogo";
import { createJobSlug } from "../lib/jobs";
import { formatJobSalary } from "../lib/formatSalary";
import { cardPlaceLabel, shownWorkMode } from "../lib/workMode";
import WorkModeMark from "./WorkModeMark";
import { isPaidFeaturedListing } from "../lib/featuredListing";
import FeaturedBadge from "./FeaturedBadge";
import NewListingBadge from "./NewListingBadge";
import PremiumWindowBadge from "./PremiumWindowBadge";
import { isEarlyAccessListing, isNewListing } from "../lib/listingWindow";
import { publicPostedLabel } from "../lib/formatPosted";
import { displayJobTitle } from "../lib/displayTitle";
import SaveRoleButton from "./SaveRoleButton";

export default function HomePreviewCard({
  job,
  isSaved = false,
  onToggleSave,
}: {
  job: Job;
  isSaved?: boolean;
  onToggleSave?: () => void;
}) {
  const href = `/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`;
  const featured = isPaidFeaturedListing(job);
  const isEarly = isEarlyAccessListing(job);
  const isNew = isNewListing(job);
  const elite = job.planType === "Elite Managed";
  const mode = shownWorkMode(job);
  const place = cardPlaceLabel(job);
  const timeAgo = publicPostedLabel(job.timestamp, job.postedAt);

  return (
    <div
      className={[
        "cp-job-card group relative flex items-center gap-3.5 border px-3.5 py-3 overflow-hidden sm:px-4 sm:py-3.5",
        featured
          ? elite
            ? "border-[#c6a15b] bg-[#fbf8f2]"
            : "border-[#cfc6e4] bg-[#f6f3fb]"
          : isEarly
            ? "border-[#c6a15b] bg-[#fbf8f2]"
            : isNew
              ? "border-[#e4d7b8] bg-[#fefcf6]"
              : "border-[#c8c2dc] bg-[#fffdf8]",
      ].join(" ")}
    >
      <Link href={href} className="flex min-w-0 flex-1 items-center gap-3">
        <div className="flex w-12 flex-shrink-0 flex-col items-start sm:w-14">
          <div className="mb-1 flex h-4 items-center">
            {featured ? (
              <FeaturedBadge job={job} size="sm" />
            ) : isEarly ? (
              <PremiumWindowBadge job={job} size="sm" />
            ) : isNew ? (
              <NewListingBadge job={job} size="sm" />
            ) : null}
          </div>
          <div className="h-12 w-12 overflow-hidden rounded-md border border-slate-200 bg-slate-100 sm:h-14 sm:w-14">
            <CompanyLogo
              name={job.company}
              logoUrl={job.logo}
              website={job.companyWebsite || job.applyUrl}
              className="w-full h-full"
              imageClassName="w-full h-full object-contain bg-white"
              fallbackClassName="text-[9px]"
            />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-slate-900 group-hover:text-indigo-700 sm:text-lg">
            {displayJobTitle(job.title)}
          </h3>
          <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
            {mode ? <WorkModeMark mode={mode} type={job.type} className="px-2 py-0.5 text-xs" /> : null}
            <span className="truncate">{job.company}</span>
            {place ? <span className="truncate text-slate-600">{place}</span> : null}
            {timeAgo ? <span className="shrink-0">· {timeAgo}</span> : null}
          </p>
          <p className="sm:hidden mt-1 text-sm font-semibold tabular-nums text-slate-900">
            {formatJobSalary(job)}
          </p>
        </div>
        <p className="hidden sm:block flex-shrink-0 text-base font-semibold tabular-nums text-slate-900 whitespace-nowrap">
          {formatJobSalary(job)}
        </p>
      </Link>
      {onToggleSave ? (
        <SaveRoleButton
          isSaved={isSaved}
          onToggle={onToggleSave}
          className="h-9 w-9 shrink-0"
          iconClassName="h-4 w-4"
        />
      ) : null}
    </div>
  );
}
