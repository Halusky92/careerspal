import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import HomeClient, { PublishHomeLiveTotal } from "../HomeClient";
import HomeHero from "../../components/HomeHero";
import { Job } from "../../types";
import { createJobSlug } from "../../lib/jobs";
import { formatJobSalary } from "../../lib/formatSalary";
import { displayJobTitle } from "../../lib/displayTitle";
import { loadHomeCards } from "../../lib/homePreview";
import { loadPublicBoardCountGeneration } from "../../lib/publicBoardCounts";
import { loadCachedHomeBoard } from "../../lib/publicBoardCatalog";
import HomeBoardMotion from "../../components/HomeBoardMotion";
import { WhyLookHere } from "../../components/HomeSales";
import HomeDirectory from "../../components/HomeDirectory";
import type { StoredLocationMenu } from "../../lib/homeBoardCounts";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";

export const metadata: Metadata = {
  alternates: { canonical: getCanonicalSiteUrl() },
};

/**
 * Public HTML is cached at the edge.
 * The role cards are in that first response. They come from the cached card
 * read, not from a second catalog fetch after the hero paints.
 */
export const revalidate = 300;

function StaticHomeJobs({ jobs }: { jobs: Job[] }) {
  const top = jobs.slice(0, 4);

  return (
    <section className="cp-static-jobs hidden">
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">A few live roles</div>
        <ul className="mt-4 space-y-2">
          {top.map((job) => {
            const href = `/jobs/${createJobSlug({ id: job.id, title: job.title })}`;
            return (
              <li key={job.id} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                <Link href={href} className="block truncate text-sm font-semibold text-slate-900">
                  {displayJobTitle(job.title)}
                </Link>
                <div className="mt-0.5 text-xs text-slate-500 truncate">
                  {job.company} · {formatJobSalary(job)}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

async function HomeHeroBlock() {
  // Same catalog generation as /jobs and the public count APIs.
  const header = await loadPublicBoardCountGeneration().catch(() => null);
  return <HomeHero header={header} />;
}

async function HomeCards() {
  const [cards, ready, counts] = await Promise.all([
    loadHomeCards("public").catch(() => ({ cards: [] as Job[], pool: [] as Job[] })),
    loadCachedHomeBoard().catch(() => null),
    loadPublicBoardCountGeneration().catch(() => null),
  ]);
  const preview = cards.cards;
  const initialLocationMenu: StoredLocationMenu | null = ready?.locationMenu ?? null;
  return (
    <>
      <StaticHomeJobs jobs={preview} />
      <HomeClient
        initialJobs={preview}
        searchJobs={cards.pool}
        initialAccess="guest"
        initialLocationMenu={initialLocationMenu}
        employers={ready?.employers ?? []}
        directory={
          <Suspense key="home-directory" fallback={null}>
            <HomeDirectory />
          </Suspense>
        }
        boardRest={
          counts ? (
            <PublishHomeLiveTotal
              key="home-live-total"
              total={counts.active}
              companies={counts.companies}
              premium={counts.active}
              earlyByCategory={ready?.earlyByCategory ?? null}
            />
          ) : null
        }
      />
    </>
  );
}

export default function HomePage() {
  return (
    <HomeBoardMotion>
      <div className="cp-home-ground">
        <Suspense fallback={<HomeHero />}>
          <HomeHeroBlock />
        </Suspense>
        <WhyLookHere />
      </div>
      <HomeCards />
    </HomeBoardMotion>
  );
}
