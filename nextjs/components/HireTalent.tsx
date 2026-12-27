import Link from "next/link";
import { PLAN_PRICES, formatUsd } from "../lib/plans";
import type { HireTalentLogo } from "../lib/hireTalentProof";

interface HireTalentProps {
  companiesHiring?: number | null;
  activeJobs?: number | null;
  logos?: HireTalentLogo[];
}

function figure(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return Math.floor(value).toLocaleString("en-US");
}

export default function HireTalent({
  companiesHiring = null,
  activeJobs = null,
  logos = [],
}: HireTalentProps) {
  const companiesFigure = figure(companiesHiring);
  const jobsFigure = figure(activeJobs);
  const showStats = Boolean(companiesFigure && jobsFigure);
  const showLogos = logos.length >= 2;

  return (
    <div>
      <section className="bg-[#282241] text-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-12 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-100">For employers</p>
          <h1 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight">
            Reach the Ops talent you're looking for.
          </h1>
          <p className="mt-3 text-[15px] sm:text-base text-[#E8E4F2] max-w-xl mx-auto leading-relaxed">
            Connect with candidates in Operations, RevOps, Systems, Automation and more.
          </p>
          <p className="mt-3 text-sm sm:text-[15px] font-medium text-[#F4F1FA]">
            Specialized audience. Direct applications.
          </p>
          <p className="mt-2 text-sm text-[#E8E4F2] max-w-lg mx-auto leading-relaxed">
            Candidates apply on your ATS or careers page.
          </p>
          <p className="mt-2 text-sm text-[#E8E4F2] max-w-lg mx-auto leading-relaxed">
            Listings are reviewed before they are published.
          </p>

          <div className="mt-8 flex flex-col items-center">
            <Link
              href="/post-a-job"
              className="inline-flex h-12 items-center px-8 sm:px-10 rounded-lg bg-teal-600 text-white text-base font-semibold hover:bg-teal-700"
            >
              Post your first job for free →
            </Link>
            <p className="mt-3 text-sm text-[#E8E4F2]">
              First listing free. Then Standard {formatUsd(PLAN_PRICES.standard)} or Featured Pro {formatUsd(PLAN_PRICES.pro)}.
            </p>
            <Link
              href="/pricing"
              className="mt-3 text-sm font-medium text-[#E8E4F2] hover:text-white"
            >
              See pricing
            </Link>
          </div>

          {showStats ? (
            <dl className="mt-8 flex flex-wrap items-start justify-center gap-x-10 gap-y-4" aria-label="Live board">
              <div>
                <dd className="text-2xl font-semibold tabular-nums text-teal-300">{companiesFigure}</dd>
                <dt className="mt-1 text-sm text-[#E8E4F2]">Companies hiring</dt>
              </div>
              <div>
                <dd className="text-2xl font-semibold tabular-nums text-teal-300">{jobsFigure}</dd>
                <dt className="mt-1 text-sm text-[#E8E4F2]">Active job listings</dt>
              </div>
            </dl>
          ) : null}
        </div>
      </section>

      {showLogos && (
        <section className="border-t border-white/10 bg-[#282241]">
          <div className="max-w-4xl mx-auto px-4 py-5 flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
            {logos.map((company) => (
              <span key={company.name} className="inline-flex h-10 w-10 items-center justify-center overflow-hidden rounded-md bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={company.logo} alt={company.name} className="h-full w-full object-contain" />
              </span>
            ))}
          </div>
          <p className="pb-4 text-center text-[11px] text-[#C4BED4]">Companies with live roles on the board.</p>
        </section>
      )}
    </div>
  );
}
