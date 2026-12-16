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
import { getBoardCatalog } from "../lib/publicBoardCatalog";
import { publicBoardModel } from "../lib/boardFilterIndex";
import { boardFacets, boardFilterKey, EMPTY_BOARD_FILTERS } from "../lib/boardListQuery";
import {
  indexableRemoteRolePages,
  jobsOnRemoteRolePage,
  remoteRolePageByPath,
  remoteRolePageIsIndexable,
} from "../lib/remoteRolePages";
import JobsClient from "../app/jobs/JobsClient";

export async function remoteRoleMetadata(path: string): Promise<Metadata> {
  const page = remoteRolePageByPath(path);
  if (!page) return {};
  const jobs = jobsOnRemoteRolePage(await loadCatalog(), page);
  const indexable = remoteRolePageIsIndexable(jobs.length);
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
    return await getBoardCatalog();
  } catch {
    return [];
  }
});

function RemoteRoleBoard({ jobs, path }: { jobs: Job[]; path: string }) {
  const model = publicBoardModel(jobs);
  const facets = boardFacets(model.index, EMPTY_BOARD_FILTERS);
  return (
    <JobsClient
      initialJobs={model.cards}
      filterIndex={model.index}
      indexMode={model.indexMode}
      initialLocked={[]}
      initialCompanies={0}
      initialNewThisWeek={0}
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
  const baseUrl = getCanonicalSiteUrl();
  const canonical = `${baseUrl}${page.path}`;
  const countLabel = `${jobs.length} remote ${jobs.length === 1 ? "role" : "roles"}`;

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
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
        <Link href="/categories" className="inline-flex items-center gap-2 text-sm font-medium text-white/75 hover:text-white">
          <span aria-hidden="true">←</span> Categories
        </Link>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-tight text-white">{page.h1}</h1>
            <p className="mt-2 text-sm leading-6 text-white/80">{page.intro}</p>
            <p className="mt-2 text-sm font-medium text-white" data-remote-role-count={jobs.length}>
              {countLabel}
            </p>
          </div>
          <Link
            href={`/jobs?category=${encodeURIComponent(page.hub)}&workMode=Remote`}
            className="inline-flex h-10 shrink-0 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 hover:border-slate-300"
          >
            {page.boardLabel || "Open on the board"}
          </Link>
        </div>

        <div className="mt-4">
          <RemoteRoleBoard jobs={jobs} path={page.path} />
        </div>

        <nav className="mt-6 rounded-2xl border border-slate-200 bg-white px-4 py-4" aria-label="Related boards">
          <h2 className="text-sm font-semibold text-slate-900">Related</h2>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm text-slate-700">
            <li>
              <Link href={`/categories/${page.hub}`} className="hover:text-indigo-700">
                All {hubLabel} roles
              </Link>
            </li>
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
