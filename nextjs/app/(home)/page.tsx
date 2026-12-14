import { Suspense } from "react";
import Link from "next/link";
import HomeClient, { PublishHomeLiveTotal } from "../HomeClient";
import PublicSubscriberNote from "../../components/PublicSubscriberNote";
import HomeHero from "../../components/HomeHero";
import type { BoardStripStats } from "../../lib/boardStrip";
import { Job } from "../../types";
import { createJobSlug } from "../../lib/jobs";
import { formatJobSalary } from "../../lib/formatSalary";
import { displayJobTitle } from "../../lib/displayTitle";
import { getPublicSubscriberCount } from "../../lib/countAlertSubscribers";
import { loadHomeCards } from "../../lib/homePreview";
import { viewerTier } from "../../lib/viewerTier";
import { loadHomeBoardSnapshot } from "../../lib/publicBoardCatalog";
import EmployerFlipGrid from "../../components/EmployerFlipGrid";
import HomeBoardMotion from "../../components/HomeBoardMotion";
import type { HiringEmployer } from "../../lib/companyBoard";
import type { StoredLocationMenu } from "../../lib/homeBoardCounts";

export const dynamic = "force-dynamic";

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

async function HomeSubscriberNote() {
  const count = await getPublicSubscriberCount();
  return <PublicSubscriberNote count={count} className="truncate text-[11px] leading-4 text-slate-500" />;
}

async function HomeBoardRest({ tier }: { tier: "guest" | "registered" | "paid" }) {
  let active = 0;
  let companies = 0;
  let premium = 0;
  let earlyByCategory: Record<string, number> | null = null;
  let employers: HiringEmployer[] = [];
  try {
    const board = await loadHomeBoardSnapshot(tier);
    active = board.active;
    companies = board.companies;
    employers = board.employers;
    premium = board.premium;
    earlyByCategory = board.earlyByCategory;
  } catch {
    return <EmployerFlipGrid employers={[]} />;
  }
  return (
    <>
      <PublishHomeLiveTotal total={active} companies={companies} premium={premium} earlyByCategory={earlyByCategory} />
      <EmployerFlipGrid employers={employers} />
    </>
  );
}

async function HomeData() {
  const tier = await viewerTier();
  const [cards, board] = await Promise.all([
    loadHomeCards(tier === "paid" ? "paid" : "public").catch(() => [] as Job[]),
    loadHomeBoardSnapshot(tier).catch(() => null),
  ]);
  const initialLocationMenu: StoredLocationMenu | null = board?.locationMenu ?? null;
  const preview = tier === "guest" ? [] : cards;
  return (
    <>
      <StaticHomeJobs jobs={preview} />
      <HomeClient
        initialJobs={preview}
        initialAccess={tier}
        initialLocationMenu={initialLocationMenu}
        subscriberNote={
          <Suspense fallback={null}>
            <HomeSubscriberNote />
          </Suspense>
        }
        boardRest={
          <Suspense fallback={null}>
            <HomeBoardRest tier={tier} />
          </Suspense>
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

export default async function HomePage() {
  let header: BoardStripStats | null = null;
  try {
    header = (await loadHomeBoardSnapshot("guest")).header;
  } catch {
    header = null;
  }
  return (
    <HomeBoardMotion>
      <HomeHero header={header} />
      <Suspense fallback={<HomeFallback />}>
        <HomeData />
      </Suspense>
    </HomeBoardMotion>
  );
}
