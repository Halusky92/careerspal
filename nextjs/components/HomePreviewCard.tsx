"use client";

import type { MouseEvent } from "react";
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
  const title = displayJobTitle(job.title);
  const salary = formatJobSalary(job);
  const salaryKnown = Boolean(salary) && salary !== "Salary listed";
  const isPrivate = job.status === "private" || job.status === "invite_only";
  const mark = featured ? (
    <FeaturedBadge job={job} size="sm" />
  ) : isEarly ? (
    <PremiumWindowBadge job={job} size="sm" />
  ) : isNew ? (
    <NewListingBadge job={job} size="sm" />
  ) : null;

  const apply = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const result = startApply({
      accessToken,
      jobId: job.id,
      applyUrl: job.applyUrl,
      isPrivate,
    });
    if (result.href) router.push(result.href);
  };

  const logo = (size: "sm" | "md" | "lg") => (
    <div className={size === "lg" ? "relative h-12 w-12 shrink-0" : size === "md" ? "relative h-10 w-10 shrink-0" : "relative h-9 w-9 shrink-0"}>
      <div className={`${size === "lg" ? "h-12 w-12" : size === "md" ? "h-10 w-10" : "h-9 w-9"} overflow-hidden rounded-md border border-slate-200 bg-white`}>
        <CompanyLogo
          name={job.company}
          logoUrl={job.logo}
          website={job.companyWebsite || job.applyUrl}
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
      <div className={compass ? "relative px-4 py-4" : phone ? "relative px-4 py-4" : "relative px-3 py-2.5 sm:hidden"}>
        <Link href={href} className="absolute inset-0 z-0" aria-label={title} />
        <div className="pointer-events-none relative z-10 flex items-start gap-2.5">
          {logo(compass ? "lg" : "md")}
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <h3 className={`min-w-0 flex-1 truncate font-semibold text-slate-900 ${compass ? "text-base leading-6" : "text-[15px] leading-5"}`}>{title}</h3>
              {onToggleSave ? (
                <SaveRoleButton
                  isSaved={isSaved}
                  onToggle={onToggleSave}
                  className="pointer-events-auto relative z-10 h-8 w-8"
                  iconClassName="h-4 w-4"
                />
              ) : null}
            </div>
            <p className="flex min-w-0 items-center gap-1.5 truncate text-sm font-medium text-slate-700">
              <span className="truncate">{job.company}</span>
              {mark}
            </p>
            <p className="mt-0.5 truncate text-sm leading-5">
              {salary ? <span className={salaryKnown ? "font-semibold text-teal-700" : "text-slate-500"}>{salary}</span> : null}
              {salary && place ? <span className="text-slate-300"> · </span> : null}
              {place ? <span className="text-slate-600">{place}</span> : null}
            </p>
            {timeAgo ? <p className="mt-0.5 truncate text-xs text-slate-500">{timeAgo}</p> : null}
          </div>
          <button
            type="button"
            onClick={apply}
            className={`pointer-events-auto relative z-10 shrink-0 rounded-md bg-teal-600 font-semibold text-white hover:bg-teal-700 ${compass ? "h-10 px-5 text-sm" : "h-9 px-4 text-sm"}`}
          >
            Apply
          </button>
        </div>
      </div>

      <div className={phone ? "hidden" : "hidden items-center gap-2.5 px-2.5 py-2 sm:flex"}>
        <Link href={href} className="flex min-w-0 flex-1 items-center gap-2.5">
          {logo("sm")}
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-semibold leading-5 text-slate-900 group-hover:text-teal-800">{title}</h3>
            <p className="mt-0.5 flex min-w-0 items-center gap-x-1.5 overflow-hidden text-xs text-slate-500">
              <span className="min-w-0 truncate font-medium text-slate-700">{job.company}</span>
              {mark}
              {mode ? <WorkModeMark mode={mode} type={job.type} className="shrink-0 px-1.5 py-px text-[10px]" /> : null}
              {place ? <span className="min-w-0 truncate">{place}</span> : null}
              {timeAgo ? <span className="shrink-0 text-slate-400">{timeAgo}</span> : null}
            </p>
          </div>
          <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{salary}</p>
        </Link>
        <button
          type="button"
          onClick={apply}
          className="h-7 shrink-0 rounded-md bg-teal-600 px-2.5 text-xs font-semibold text-white hover:bg-teal-700"
        >
          Apply
        </button>
        {onToggleSave ? (
          <SaveRoleButton isSaved={isSaved} onToggle={onToggleSave} className="h-7 w-7" iconClassName="h-3.5 w-3.5" />
        ) : null}
      </div>
    </div>
  );
}
