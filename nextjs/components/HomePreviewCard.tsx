"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Job } from "../types";
import CompanyLogo from "./CompanyLogo";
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
import { startApply } from "../lib/startApply";
import { useSupabaseAuth } from "./Providers";

export default function HomePreviewCard({
  job,
  isSaved = false,
  onToggleSave,
}: {
  job: Job;
  isSaved?: boolean;
  onToggleSave?: () => void;
}) {
  const router = useRouter();
  const { accessToken } = useSupabaseAuth();
  const href = `/jobs?jobId=${encodeURIComponent(job.id)}`;
  const featured = isPaidFeaturedListing(job);
  const isEarly = isEarlyAccessListing(job);
  const isNew = isNewListing(job);
  const elite = job.planType === "Elite Managed";
  const mode = shownWorkMode(job);
  const place = cardPlaceLabel(job);
  const timeAgo = publicPostedLabel(job.timestamp, job.postedAt);
  const mark = featured ? (
    <FeaturedBadge job={job} size="sm" />
  ) : isEarly ? (
    <PremiumWindowBadge job={job} size="sm" />
  ) : isNew ? (
    <NewListingBadge job={job} size="sm" />
  ) : null;

  return (
    <div
      className={[
        "cp-job-card group relative flex items-center gap-2.5 overflow-hidden border px-2.5 py-2",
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
      <Link href={href} className="flex min-w-0 flex-1 items-center gap-2.5">
        <div className="relative h-9 w-9 shrink-0">
          <div className="h-9 w-9 overflow-hidden rounded-md border border-slate-200 bg-white">
            <CompanyLogo
              name={job.company}
              logoUrl={job.logo}
              website={job.companyWebsite || job.applyUrl}
              className="h-full w-full"
              imageClassName="h-full w-full object-contain bg-white"
              fallbackClassName="text-[9px]"
            />
          </div>
          {mark ? <span className="pointer-events-none absolute -left-1.5 -top-1.5 z-10 leading-none">{mark}</span> : null}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold leading-5 text-slate-900 group-hover:text-teal-800">
            {displayJobTitle(job.title)}
          </h3>
          <p className="mt-0.5 flex min-w-0 items-center gap-x-1.5 overflow-hidden text-xs text-slate-500">
            <span className="min-w-0 truncate font-medium text-slate-700">{job.company}</span>
            {mode ? <WorkModeMark mode={mode} type={job.type} className="shrink-0 px-1.5 py-px text-[10px]" /> : null}
            {place ? <span className="hidden min-w-0 truncate sm:inline">{place}</span> : null}
            {timeAgo ? <span className="hidden shrink-0 text-slate-400 sm:inline">{timeAgo}</span> : null}
          </p>
        </div>
        <p className="shrink-0 text-xs font-semibold tabular-nums text-slate-900 sm:text-sm">{formatJobSalary(job)}</p>
      </Link>
      <button
        type="button"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const isPrivate = job.status === "private" || job.status === "invite_only";
          const result = startApply({
            accessToken,
            jobId: job.id,
            applyUrl: job.applyUrl,
            isPrivate,
          });
          if (result.href) router.push(result.href);
        }}
        className="h-7 shrink-0 rounded-md bg-teal-600 px-2.5 text-xs font-semibold text-white hover:bg-teal-700"
      >
        Apply
      </button>
      {onToggleSave ? (
        <SaveRoleButton isSaved={isSaved} onToggle={onToggleSave} className="h-7 w-7" iconClassName="h-3.5 w-3.5" />
      ) : null}
    </div>
  );
}
