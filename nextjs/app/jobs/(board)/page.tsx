import type { Metadata } from "next";
import { Suspense } from "react";
import JobsClient from "../JobsClient";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { Job } from "../../../types";
import PublicRoleCard from "../../../components/PublicRoleCard";
import { boardAccessHeadline, boardCompanyCount } from "../../../lib/boardAccess";
import { boardStripStats, publicBoardHeaderStats, type BoardStripStats } from "../../../lib/boardStrip";
import BoardStatsStrip from "../../../components/BoardStatsStrip";
import PublicBoardHeader from "../../../components/PublicBoardHeader";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { BOARD_FIRST_PAINT, publicBoardModel, toViewerCard } from "../../../lib/boardFilterIndex";
import { categoryAvailability, categoryCountsForJobs, normalizeBoardCategory } from "../../../lib/categories";
import { boardFacets, boardFilterKey, EMPTY_BOARD_FILTERS, filterAndSortBoard } from "../../../lib/boardListQuery";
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
    <section className="cp-jobs-board cp-dark-board cp-static-jobs bg-[#282241] py-4">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <BoardStatsStrip
          active={active}
          companies={companies}
          newThisWeek={newThisWeek}
          access={access}
          alertHref={alertHref}
        />
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="text-xs font-black uppercase tracking-widest text-white/70">Jobs</div>
          <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-[10px] font-black uppercase tracking-widest text-slate-600">
            {typeof total === "number" && total > 0 ? `${total} roles` : "Reviewed before publish"}
          </div>
        </div>

        <div className="cp-job-stack mt-4">
          {preview.map((job) => (
            <PublicRoleCard key={job.id} job={job} />
          ))}
        </div>

        {typeof total === "number" && total > preview.length && (
          <div className="mt-4">
            <div className="text-xs font-bold text-slate-500">{headline}</div>
          </div>
        )}
      </div>
    </section>
  );
}

function JobsFirstScreen() {
  return (
    <section className="cp-jobs-board cp-dark-board bg-[#282241] py-4">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="text-xs font-black uppercase tracking-widest text-white/70">Jobs</div>
          <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-[10px] font-black uppercase tracking-widest text-slate-600">
            Reviewed before publish
          </div>
        </div>
      </div>
    </section>
  );
}

async function JobsBoard({ category }: { category: string }) {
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
  const narrowed = category !== "All Roles";
  const filters = narrowed ? { ...EMPTY_BOARD_FILTERS, category } : EMPTY_BOARD_FILTERS;
  const narrowedJobs = narrowed ? filterAndSortBoard(index, filters) : null;
  const visibleJobs = narrowedJobs ? narrowedJobs.slice(0, BOARD_FIRST_PAINT).map((job) => toViewerCard(job)) : cards;
  const visibleTotal = narrowedJobs ? narrowedJobs.length : total;
  const facets = boardFacets(index, filters);
  const strip = boardStripStats(index);
  const listCompanies = boardCompanyCount(index);
  const initialFilterKey = boardFilterKey(filters);

  return (
    <div>
      {headerReady && headerStats ? (
        <PublicBoardHeader active={headerStats.active} newThisWeek={headerStats.newThisWeek} companies={headerStats.companies} />
      ) : null}
      <div className="pt-1">
      <noscript>
        <StaticJobsList
          jobs={visibleJobs}
          total={visibleTotal}
          active={strip.active}
          companies={strip.companies}
          listCompanies={listCompanies}
          newThisWeek={strip.newThisWeek}
          access="guest"
          alertHref="/alerts"
        />
      </noscript>
      <JobsClient
        initialJobs={visibleJobs}
        filterIndex={index}
        indexMode={indexMode}
        initialLocked={[]}
        initialPremiumEarly={premiumEarly}
        initialCompanies={strip.companies}
        initialNewThisWeek={strip.newThisWeek}
        initialAccess="guest"
        initialTotal={visibleTotal}
        initialCategoryTotals={categoryCountsForJobs(index)}
        initialFacets={facets}
        initialQuery=""
        initialLocation=""
        initialCategory={filters.category}
        initialFilterKey={initialFilterKey}
      />
      </div>
    </div>
  );
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = (await searchParams) || {};
  const raw = params.category;
  const category = normalizeBoardCategory(typeof raw === "string" ? raw : Array.isArray(raw) ? raw.join(",") : "");
  return (
    <div>
      <style>{`html.cp-restore-jobs body{visibility:hidden}`}</style>
      <script
        dangerouslySetInnerHTML={{
          __html: `try{var p=JSON.parse(sessionStorage.getItem("cp_jobs_return")||"null");if(p&&p.scrollY>0)document.documentElement.classList.add("cp-restore-jobs")}catch(e){}`,
        }}
      />
      <Suspense fallback={<JobsFirstScreen />}>
        <JobsBoard category={category} />
      </Suspense>
    </div>
  );
}
