import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Job } from "../types";
import { getCanonicalSiteUrl } from "../lib/alerts/siteUrl";
import { createJobSlug } from "../lib/jobs";
import { displayJobTitle } from "../lib/displayTitle";
import { jsonLdScriptHtml } from "../lib/jsonLdScript";
import { categoryCountsForJobs, getCategoryHub } from "../lib/categories";
import { loadCachedBoardCatalog } from "../lib/publicBoardCatalog";
import { publicBoardModel } from "../lib/boardFilterIndex";
import { boardFacets, boardFilterKey, EMPTY_BOARD_FILTERS } from "../lib/boardListQuery";
import {
  indexableRemoteRolePages,
  jobsOnRemoteRolePage,
  remoteRolePageByPath,
  remoteRolePageIsIndexable,
} from "../lib/remoteRolePages";
import { indexableTitleHubPages, titleHubForRemotePath } from "../lib/titleHubPages";
import { boardStripStats } from "../lib/boardStrip";
import JobsClient from "../app/jobs/JobsClient";
import type { BoardListIntro } from "./FindJobs";
import FamilyBoardHeader from "./FamilyBoardHeader";
import { seoAlertsHref } from "../lib/seoAlertsHref";

export async function remoteRoleMetadata(path: string): Promise<Metadata> {
  const page = remoteRolePageByPath(path);
  if (!page) return {};
  const jobs = jobsOnRemoteRolePage(await loadCatalog(), page);
  const indexable = remoteRolePageIsIndexable(jobs.length, page.path);
  const canonical = `${getCanonicalSiteUrl()}${page.path}`;
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical },
    openGraph: { title: page.title, description: page.description, url: canonical, type: "website" },
    twitter: { card: "summary", title: page.title, description: page.description },
    robots: indexable ? undefined : { index: false, follow: true },
  };
}

const loadCatalog = cache(async (): Promise<Job[]> => {
  try {
    return await loadCachedBoardCatalog();
  } catch {
    return [];
  }
});

function RemoteRoleBoard({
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
  const model = publicBoardModel(jobs);
  const facets = boardFacets(model.index, EMPTY_BOARD_FILTERS);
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
      initialFilterKey={boardFilterKey(EMPTY_BOARD_FILTERS)}
      hideCategory
      freezeCatalog
      boardPath={path}
      boardIntro={boardIntro}
    />
  );
}

export default async function RemoteRoleScreen({ path }: { path: string }) {
  const page = remoteRolePageByPath(path);
  if (!page) notFound();
  const catalog = await loadCatalog();
  const jobs = jobsOnRemoteRolePage(catalog, page);
  const hubLabel = getCategoryHub(page.hub)?.label || "these";
  const others = indexableRemoteRolePages(catalog).filter((entry) => entry.page.path !== page.path);
  const titleHub = titleHubForRemotePath(page.path);
  const shippedHub = titleHub
    ? indexableTitleHubPages(catalog).find((item) => item.page.slug === titleHub.slug)
    : null;
  const baseUrl = getCanonicalSiteUrl();
  const canonical = `${baseUrl}${page.path}`;
  const model = publicBoardModel(jobs);
  const strip = boardStripStats(model.index);
  const openCount = model.total;
  const countNote = `${openCount} ${openCount === 1 ? "role" : "roles"} you can open.`;
  const boardIntro: BoardListIntro = {
    actionHref: page.boardHref || `/jobs?category=${encodeURIComponent(page.hub)}&workMode=Remote`,
    actionLabel: page.boardLabel || "Open on the board",
    actionTone: "light",
  };

  return (
    <div className="bg-[#282241] pb-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScriptHtml({
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: page.h1,
            description: page.description,
            url: canonical,
            isPartOf: { "@type": "WebSite", name: "CareersPal", url: baseUrl },
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: jobs.length,
              itemListElement: jobs.map((job, index) => ({
                "@type": "ListItem",
                position: index + 1,
                name: displayJobTitle(job.title),
                url: `${baseUrl}/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`,
              })),
            },
          }),
        }}
      />
      <FamilyBoardHeader
        title={page.h1}
        line={`${page.intro} ${countNote}`}
        count={openCount}
        countAttribute="data-remote-role-count"
        alertsHref={seoAlertsHref({ category: page.hub, workMode: "remote" })}
        active={strip.active}
        newThisWeek={strip.newThisWeek}
        companies={strip.companies}
      />
      <div className="pt-1">
        <RemoteRoleBoard
          jobs={jobs}
          path={page.path}
          boardIntro={boardIntro}
          companies={strip.companies}
          newThisWeek={strip.newThisWeek}
        />
      </div>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <nav className="mt-2 rounded-2xl border border-slate-200 bg-white px-4 py-4" aria-label="Related boards">
          <h2 className="text-sm font-semibold text-slate-900">Related</h2>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm text-slate-700">
            <li>
              <Link href={`/categories/${page.hub}`} className="hover:text-indigo-700">
                All {hubLabel} roles
              </Link>
            </li>
            {shippedHub ? (
              <li>
                <Link href={shippedHub.page.path} className="hover:text-indigo-700">
                  {shippedHub.page.heading}
                </Link>
              </li>
            ) : null}
            {others.map((entry) => (
              <li key={entry.page.path}>
                <Link href={entry.page.path} className="hover:text-indigo-700">
                  {entry.page.h1}
                  <span className="text-slate-500"> · {entry.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
