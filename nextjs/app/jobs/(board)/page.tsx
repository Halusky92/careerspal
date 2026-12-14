import type { Metadata } from "next";
import Link from "next/link";
import JobsClient from "../JobsClient";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { Job } from "../../../types";
import { createJobSlug } from "../../../lib/jobs";
import { formatJobSalary } from "../../../lib/formatSalary";
import { displayJobTitle } from "../../../lib/displayTitle";
import { ApplyClickLink } from "../../../components/JobAnalytics";
import { boardAccessHeadline, boardCompanyCount } from "../../../lib/boardAccess";
import { boardStripStats, publicBoardHeaderStats, type BoardStripStats } from "../../../lib/boardStrip";
import BoardStatsStrip from "../../../components/BoardStatsStrip";
import PublicBoardHeader from "../../../components/PublicBoardHeader";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { publicBoardModel } from "../../../lib/boardFilterIndex";
import { categoryAvailability, categoryCountsForJobs } from "../../../lib/categories";
import { boardFacets, boardFilterKey, EMPTY_BOARD_FILTERS } from "../../../lib/boardListQuery";
import { getBoardCatalog } from "../../../lib/publicBoardCatalog";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const canonicalUrl = `${getCanonicalSiteUrl()}/jobs`;
  const title = "Ops jobs with salary — CareersPal";
  const description =
    "Browse live Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff roles. A listing shows the pay the employer included.";
  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
    twitter: { card: "summary", title, description },
  };
}


function StaticJobsList({
  jobs,
  total,
  active,
  companies,
  listCompanies,
  newThisWeek,
  access,
  alertHref,
}: {
  jobs: Job[];
  total: number | null;
  active: number;
  companies: number;
  listCompanies: number;
  newThisWeek: number;
  access: "guest" | "registered" | "paid";
  alertHref: string;
}) {
  const preview = jobs;
  const headline = boardAccessHeadline("guest", total, listCompanies);
  return (
    <section className="cp-static-jobs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <BoardStatsStrip
          active={active}
          companies={companies}
          newThisWeek={newThisWeek}
          access={access}
          alertHref={alertHref}
        />
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="text-xs font-black uppercase tracking-widest text-slate-500">Jobs</div>
          <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-[10px] font-black uppercase tracking-widest text-slate-600">
            {typeof total === "number" && total > 0 ? `${total} roles` : "Reviewed before publish"}
          </div>
        </div>

        <ul className="mt-4 space-y-3">
          {preview.map((job) => {
            const href = `/jobs/${createJobSlug({ id: job.id, title: job.title })}`;
            const applyUrl = job.applyUrl || "#";
            const isExternal =
              applyUrl !== "#" && !applyUrl.startsWith("/") && !applyUrl.startsWith("mailto:");
            const showApply = applyUrl !== "#";
            return (
              <li
                key={job.id}
                className="rounded-3xl border border-amber-200/80 bg-amber-50/70 px-4 py-4 sm:px-6 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <Link
                      href={href}
                      className="block truncate text-base sm:text-lg font-black text-slate-900 hover:text-indigo-600"
                    >
                      {displayJobTitle(job.title)}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-bold text-slate-600">
                      <span className="truncate">{job.company}</span>
                      <span className="text-slate-300">•</span>
                      <span className="truncate">{job.location}</span>
                      {job.type && job.type !== "Unknown" ? (
                        <>
                          <span className="text-slate-300">•</span>
                          <span className="truncate">{job.type}</span>
                        </>
                      ) : null}
                      {job.companyVerified && (
                        <>
                          <span className="text-slate-300">•</span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-teal-800">
                            Verified
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className="text-[12px] sm:text-sm font-black text-slate-900 whitespace-nowrap">
                      {formatJobSalary(job)}
                    </span>
                    {showApply ? (
                      <ApplyClickLink
                        jobId={job.id}
                        href={applyUrl}
                        external={isExternal}
                        className="h-9 px-4 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 active:bg-teal-800 transition-colors whitespace-nowrap inline-flex items-center"
                      >
                        Apply
                      </ApplyClickLink>
                    ) : (
                      <span className="h-9 px-4 rounded-lg bg-slate-100 text-slate-500 text-sm font-medium whitespace-nowrap inline-flex items-center">
                        Details
                      </span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {typeof total === "number" && total > preview.length && (
          <div className="mt-4">
            <div className="text-xs font-bold text-slate-500">{headline}</div>
          </div>
        )}
      </div>
    </section>
  );
}

export default async function JobsPage() {
  let model = publicBoardModel([]);
  let premiumEarly: Record<string, number> = {};
  let headerReady = false;
  let headerStats: BoardStripStats | null = null;
  try {
    if (supabaseAdmin) {
      const catalog = await getBoardCatalog();
      model = publicBoardModel(catalog);
      premiumEarly = categoryAvailability(catalog, "guest").early;
      headerStats = publicBoardHeaderStats(catalog);
      headerReady = true;
    }
  } catch {
    model = publicBoardModel([]);
    headerReady = false;
    headerStats = null;
  }
  const { index, cards, total, indexMode } = model;
  const facets = boardFacets(index, EMPTY_BOARD_FILTERS);
  const strip = boardStripStats(index);
  const listCompanies = boardCompanyCount(index);
  const initialFilterKey = boardFilterKey(EMPTY_BOARD_FILTERS);

  return (
    <div>
      {headerReady && headerStats ? (
        <PublicBoardHeader active={headerStats.active} newThisWeek={headerStats.newThisWeek} companies={headerStats.companies} />
      ) : null}
      <div className="pt-1">
      <style>{`html.cp-restore-jobs body{visibility:hidden}`}</style>
      <script
        dangerouslySetInnerHTML={{
          __html: `try{var p=JSON.parse(sessionStorage.getItem("cp_jobs_return")||"null");if(p&&p.scrollY>0)document.documentElement.classList.add("cp-restore-jobs")}catch(e){}`,
        }}
      />
      <noscript>
        <StaticJobsList
          jobs={cards}
          total={total}
          active={strip.active}
          companies={strip.companies}
          listCompanies={listCompanies}
          newThisWeek={strip.newThisWeek}
          access="guest"
          alertHref="/alerts"
        />
      </noscript>
      <JobsClient
        initialJobs={cards}
        filterIndex={index}
        indexMode={indexMode}
        initialLocked={[]}
        initialPremiumEarly={premiumEarly}
        initialCompanies={strip.companies}
        initialNewThisWeek={strip.newThisWeek}
        initialAccess="guest"
        initialTotal={total}
        initialCategoryTotals={categoryCountsForJobs(index)}
        initialFacets={facets}
        initialQuery=""
        initialLocation=""
        initialCategory="All Roles"
        initialFilterKey={initialFilterKey}
      />
      </div>
    </div>
  );
}
