import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Job } from "../types";
import { getCanonicalSiteUrl } from "../lib/alerts/siteUrl";
import { categoryCountsForJobs, getCategoryHub } from "../lib/categories";
import { createJobSlug } from "../lib/jobs";
import { displayJobTitle } from "../lib/displayTitle";
import { jsonLdScriptHtml } from "../lib/jsonLdScript";
import { loadCachedBoardCatalog } from "../lib/publicBoardCatalog";
import { indexableProfessionPages, professionJobsForGoogle } from "../lib/professionPages";
import { indexableRemoteRolePages } from "../lib/remoteRolePages";
import { professionSalaryStat } from "../lib/professionPages";
import {
  indexableTitleHubPages,
  titleHubBySlug,
  titleHubPageIsIndexable,
} from "../lib/titleHubPages";
import { indexableUnitedStatesMarketPages } from "../lib/unitedStatesMarketPages";
import { salaryRoleForBoard } from "../lib/salaryBoardCache";
import { boardStripStats } from "../lib/boardStrip";
import JobsClient from "../app/jobs/JobsClient";
import type { BoardListIntro } from "./FindJobs";
import FamilyBoardHeader from "./FamilyBoardHeader";
import { seoAlertsHref } from "../lib/seoAlertsHref";
import { publicBoardModel } from "../lib/boardFilterIndex";
import { boardFacets, boardFilterKey, EMPTY_BOARD_FILTERS, type BoardListFilters } from "../lib/boardListQuery";

const loadCatalog = cache(async (): Promise<Job[]> => {
  try {
    return await loadCachedBoardCatalog();
  } catch {
    return [];
  }
});

const loadShipped = cache(async () => indexableTitleHubPages(await loadCatalog()));

function money(amount: number) {
  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(amount))}`;
}

export async function titleHubMetadata(slug: string): Promise<Metadata> {
  const shipped = await loadShipped();
  const entry = shipped.find((item) => item.page.slug === slug);
  if (!entry) return { robots: { index: false, follow: false } };
  const title = `${entry.page.heading} — CareersPal`;
  const description = `${entry.count} ${entry.page.label} ${entry.count === 1 ? "role is" : "roles are"} public on CareersPal. Salary is the figure stored on each listing.`;
  const canonical = `${getCanonicalSiteUrl()}${entry.page.path}`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

const TITLE_HUB_LIST_FILTERS: BoardListFilters = { ...EMPTY_BOARD_FILTERS, sort: "newest" };

function TitleHubBoard({
  jobs,
  path,
  boardIntro,
  companies,
  newThisWeek,
}: {
  jobs: Job[];
  path: string;
  boardIntro: BoardListIntro;
  companies: number;
  newThisWeek: number;
}) {
  const model = publicBoardModel(jobs, Date.now(), TITLE_HUB_LIST_FILTERS);
  const facets = boardFacets(model.index, TITLE_HUB_LIST_FILTERS);
  return (
    <JobsClient
      initialJobs={model.cards}
      filterIndex={model.index}
      indexMode={model.indexMode}
      initialLocked={[]}
      initialCompanies={companies}
      initialNewThisWeek={newThisWeek}
      initialAccess="guest"
      initialTotal={model.total}
      initialCategoryTotals={categoryCountsForJobs(model.index)}
      initialFacets={facets}
      initialQuery=""
      initialLocation=""
      initialCategory="All Roles"
      initialFilterKey={boardFilterKey(TITLE_HUB_LIST_FILTERS)}
      initialSort="newest"
      hideCategory
      freezeCatalog
      boardPath={path}
      boardIntro={boardIntro}
    />
  );
}

function salaryDetail(jobs: Job[]): { count: number; text: string } | null {
  const stat = professionSalaryStat(jobs);
  if (!stat) return null;
  const span = stat.low === stat.high ? "" : ` The stored yearly ranges span ${money(stat.low)} to ${money(stat.high)}.`;
  return {
    count: stat.count,
    text: `Median midpoint from ${stat.count} of these listings with a USD yearly range: ${money(stat.median)} a year.${span} USD only. Not a market-wide survey.`,
  };
}

export default async function TitleHubScreen({ slug }: { slug: string }) {
  const page = titleHubBySlug(slug);
  if (!page) notFound();
  const [catalog, shipped] = await Promise.all([loadCatalog(), loadShipped()]);
  const entry = shipped.find((item) => item.page.slug === page.slug);
  if (!entry || !titleHubPageIsIndexable(entry.count, page.path)) notFound();

  const hub = getCategoryHub(page.hub);
  const others = shipped.filter((item) => item.page.slug !== page.slug);
  const relatedRemote = indexableRemoteRolePages(catalog).filter((item) => item.page.path === page.remotePath);
  const relatedProfession = indexableProfessionPages(catalog).filter((item) => item.page.path === page.remotePath);
  const salaryRole = page.salarySlug ? await salaryRoleForBoard(page.salarySlug).catch(() => null) : null;
  const unitedStates = indexableUnitedStatesMarketPages(catalog).find((item) => item.page.globalPath === page.path);
  const baseUrl = getCanonicalSiteUrl();
  const canonical = `${baseUrl}${page.path}`;
  const offered = professionJobsForGoogle(entry.jobs);
  const model = publicBoardModel(entry.jobs);
  const strip = boardStripStats(model.index);
  const openCount = model.total;
  const countNote = `${openCount} ${openCount === 1 ? "role" : "roles"} you can open.`;
  const salary = salaryDetail(entry.jobs);
  const boardIntro: BoardListIntro = {
    actionHref: "/jobs",
    actionLabel: "All jobs",
    actionTone: "solid",
  };
  const itemList =
    offered.length > 0
      ? {
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: offered.length,
            itemListElement: offered.map((job, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: displayJobTitle(job.title),
              url: `${baseUrl}/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`,
            })),
          },
        }
      : {};

  return (
    <div className="bg-[#282241] pb-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScriptHtml({
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: page.heading,
            description: `${entry.count} public ${page.label} roles on CareersPal.`,
            url: canonical,
            isPartOf: { "@type": "WebSite", name: "CareersPal", url: baseUrl },
            ...itemList,
          }),
        }}
      />
      <FamilyBoardHeader
        title={page.heading}
        line={`${page.titlesLine} Remote and hybrid roles stay on this list. Pay is the figure stored on that listing. ${countNote}`}
        detail={salary?.text ?? null}
        count={openCount}
        countAttribute="data-title-hub-count"
        salaryCount={salary?.count ?? null}
        alertsHref={seoAlertsHref({ category: hub?.slug })}
        active={strip.active}
        newThisWeek={strip.newThisWeek}
        companies={strip.companies}
      />
      <div className="pt-1">
        <TitleHubBoard
          jobs={entry.jobs}
          path={page.path}
          boardIntro={boardIntro}
          companies={strip.companies}
          newThisWeek={strip.newThisWeek}
        />
      </div>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <nav className="mt-2" aria-label="Related boards">
          <h2 className="text-sm font-semibold text-white">Related</h2>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm text-white/80">
            {hub ? (
              <li>
                <Link href={`/categories/${hub.slug}`} prefetch className="hover:text-white">
                  All {hub.label} roles
                </Link>
              </li>
            ) : null}
            {page.parentPath && page.parentLabel ? (
              <li>
                <Link href={page.parentPath} prefetch className="hover:text-white">
                  {page.parentLabel}
                </Link>
              </li>
            ) : null}
            {relatedProfession.map((item) => (
              <li key={item.page.path}>
                <Link href={item.page.path} prefetch className="hover:text-white">
                  Remote {item.page.label} jobs
                </Link>
              </li>
            ))}
            {relatedRemote.map((item) => (
              <li key={item.page.path}>
                <Link href={item.page.path} prefetch className="hover:text-white">
                  {item.page.h1}
                </Link>
              </li>
            ))}
            {unitedStates ? (
              <li>
                <Link href={unitedStates.page.path} prefetch className="hover:text-white">
                  {unitedStates.page.heading}
                </Link>
              </li>
            ) : null}
            {salaryRole ? (
              <li>
                <Link href={`/salary-insights/${salaryRole.slug}`} prefetch className="hover:text-white">
                  {salaryRole.label} pay on the board
                </Link>
              </li>
            ) : null}
            <li>
              <Link href="/jobs" prefetch className="hover:text-white">
                All jobs
              </Link>
            </li>
            {others.map((item) => (
              <li key={item.page.path}>
                <Link href={item.page.path} prefetch className="hover:text-white">
                  {item.page.heading}
                  <span className="text-white/60"> · {item.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
