import { Suspense } from "react";
import Link from "next/link";
import HomeClient, { PublishHomeLiveTotal } from "../HomeClient";
import HomeHero from "../../components/HomeHero";
import { Job } from "../../types";
import { createJobSlug } from "../../lib/jobs";
import { formatJobSalary } from "../../lib/formatSalary";
import { displayJobTitle } from "../../lib/displayTitle";
import { loadHomeCards, type HomeCardLoad } from "../../lib/homePreview";
import { loadHomeBoardSnapshot } from "../../lib/publicBoardCatalog";
import HomeBoardMotion from "../../components/HomeBoardMotion";
import { WhyLookHere } from "../../components/HomeSales";
import HomeDirectory from "../../components/HomeDirectory";
import { heroFacesThatLoad } from "../../lib/heroProof";
import type { StoredLocationMenu } from "../../lib/homeBoardCounts";

/**
 * Public HTML is cached at the edge.
 * A cold visit was private and no-store, so the first byte waited on the board
 * snapshot, then every hero logo, then the card pages.
 */
export const revalidate = 60;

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

type HomeBoard = Awaited<ReturnType<typeof loadHomeBoardSnapshot>> | null;

async function HomeHeroBlock({ board }: { board: Promise<HomeBoard> }) {
  const ready = await board;
  const header = ready?.header ?? null;
  const employers = ready?.employers ?? [];
  return <HomeHero header={header} faces={await heroFacesThatLoad(employers)} />;
}

async function HomeData({
  cards,
  board,
}: {
  cards: Promise<HomeCardLoad>;
  board: Promise<HomeBoard>;
}) {
  const [loaded, ready] = await Promise.all([cards, board]);
  const initialLocationMenu: StoredLocationMenu | null = ready?.locationMenu ?? null;
  const preview = loaded.cards;
  return (
    <>
      <StaticHomeJobs jobs={preview} />
      <HomeClient
        initialJobs={preview}
        searchJobs={loaded.pool}
        initialAccess="guest"
        initialLocationMenu={initialLocationMenu}
        employers={ready?.employers ?? []}
        directory={<HomeDirectory />}
        boardRest={
          ready ? (
            <PublishHomeLiveTotal
              total={ready.active}
              companies={ready.companies}
              premium={ready.premium}
              earlyByCategory={ready.earlyByCategory}
            />
          ) : null
        }
      />
    </>
  );
}

function HomeFallback() {
  return (
    <section className="mx-auto max-w-3xl px-4 py-5 sm:px-6">
      <div className="mb-3 h-4 w-28 rounded bg-slate-100" />
      <div className="space-y-2">
        <div className="h-14 rounded-xl bg-slate-100" />
        <div className="h-14 rounded-xl bg-slate-100" />
        <div className="h-14 rounded-xl bg-slate-100" />
      </div>
    </section>
  );
}

export default function HomePage() {
  const board = loadHomeBoardSnapshot("guest").catch(() => null);
  const cards = loadHomeCards("public").catch(() => ({ cards: [] as Job[], pool: [] as Job[] }));
  return (
    <HomeBoardMotion>
      <div className="cp-home-ground">
        <Suspense fallback={<HomeHero />}>
          <HomeHeroBlock board={board} />
        </Suspense>
        <WhyLookHere />
      </div>
      <Suspense fallback={<HomeFallback />}>
        <HomeData cards={cards} board={board} />
      </Suspense>
    </HomeBoardMotion>
  );
}
