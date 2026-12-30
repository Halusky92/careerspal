"use client";

import Link from "next/link";
import type { Job } from "../types";
import CompanyLogo from "./CompanyLogo";
import { jobCardFacts } from "./JobCardFacts";
import { displayJobTitle } from "../lib/displayTitle";
import { createJobSlug } from "../lib/jobs";

function GoldLock() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" aria-hidden="true">
      <rect x="4" y="9" width="12" height="8" rx="1.5" fill="#F6C445" stroke="#8A5A12" strokeWidth="1.2" />
      <path d="M7 9V6.6a3 3 0 016 0V9" fill="none" stroke="#8A5A12" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function MatchCard({
  job,
  blurred = false,
  onLockedApply,
}: {
  job: Job;
  blurred?: boolean;
  onLockedApply: () => void;
}) {
  const title = displayJobTitle(job.title);
  const facts = jobCardFacts(job);
  const href = `/jobs/${createJobSlug({ id: job.id, title: job.title })}`;
  const pay = facts.pay || "";
  return (
    <article
      className={`relative overflow-hidden rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] px-3.5 py-3 text-left text-[#231F33] ${blurred ? "cp-premium-match-blur" : ""}`}
    >
      <Link href={href} className="absolute inset-0 z-0 rounded-xl" aria-label={`Browse ${title}`} />
      <div className="relative z-10 flex items-start gap-2.5">
        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <CompanyLogo
            name={job.company}
            logoUrl={job.logo}
            website={job.companyWebsite}
            className="h-full w-full"
            imageClassName="h-full w-full object-contain bg-white"
            fallbackClassName="text-[10px]"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold leading-5">{title}</p>
          <p className="truncate text-xs leading-4 text-[#5F5A6B]">{job.company}</p>
          <p className="mt-1 text-xs leading-4 text-[#5F5A6B]">
            {[facts.place, facts.mode].filter(Boolean).join(" · ")}
          </p>
          {pay ? <p className="mt-1 text-sm font-semibold text-[#0F766E]">{pay}</p> : null}
        </div>
        <button
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onLockedApply();
          }}
          className="relative z-20 inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-[#C9A227] bg-[#FFF6D8] px-2.5 text-xs font-semibold text-[#6B4E10]"
        >
          <GoldLock />
          Apply
        </button>
      </div>
    </article>
  );
}

export default function PremiumMatchPreview({
  jobs,
  matchingCount,
  onLockedApply,
}: {
  jobs: Job[];
  matchingCount: number;
  onLockedApply: () => void;
}) {
  const clear = jobs.slice(0, 2);
  const blurred = jobs[2] || null;
  const remainingCount = Math.max(0, matchingCount - clear.length);
  if (clear.length === 0) return null;
  return (
    <div className="mx-auto mt-4 grid max-w-[560px] gap-2.5">
      {clear.map((job) => (
        <MatchCard key={job.id} job={job} onLockedApply={onLockedApply} />
      ))}
      {blurred ? <MatchCard job={blurred} blurred onLockedApply={onLockedApply} /> : null}
      <p className="text-center text-sm leading-6 text-[#D6CDEA]">
        {remainingCount > 0 ? (
          <>
            +{remainingCount.toLocaleString("en-US")} more matching {remainingCount === 1 ? "role" : "roles"}.{" "}
          </>
        ) : null}
        Your matches are just the beginning. Browse the full board for free. Premium unlocks direct applications.
      </p>
    </div>
  );
}
