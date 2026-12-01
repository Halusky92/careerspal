import { Suspense } from "react";
import Link from "next/link";
import HomeClient, { PublishHomeLiveTotal } from "../HomeClient";
import PublicSubscriberNote from "../../components/PublicSubscriberNote";
import HomeHero from "../../components/HomeHero";
import { Job } from "../../types";
import { createJobSlug } from "../../lib/jobs";
import { formatJobSalary } from "../../lib/formatSalary";
import { displayJobTitle } from "../../lib/displayTitle";
import { getPublicSubscriberCount } from "../../lib/countAlertSubscribers";
import { listingsForViewer } from "../../lib/listingWindow";
import { loadHomeCards } from "../../lib/homePreview";
import { viewerTier } from "../../lib/viewerTier";
import { topHiringEmployers } from "../../lib/companyBoard";
import { getBoardCatalog } from "../../lib/publicBoardCatalog";
import EmployerFlipGrid from "../../components/EmployerFlipGrid";

export const dynamic = "force-dynamic";

async function fetchPublishedJobs(): Promise<Job[]> {
  try {
    return await getBoardCatalog();
  } catch {
    return [];
  }
}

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
  return <PublicSubscriberNote count={count} className="mt-1.5 text-xs text-slate-500" />;
}

async function HomeBoardRest({ tier }: { tier: "guest" | "registered" | "paid" }) {
  const jobs = listingsForViewer(await fetchPublishedJobs(), tier);
  const companies = new Set(jobs.map((job) => (job.company || "").trim().toLowerCase()).filter(Boolean)).size;
  return (
    <>
      <PublishHomeLiveTotal total={jobs.length} companies={companies} />
      <EmployerFlipGrid employers={topHiringEmployers(jobs, 20)} />
    </>
  );
}

async function HomeData() {
  const tier = await viewerTier();
  const cards = await loadHomeCards(tier === "paid" ? "paid" : "public").catch(() => [] as Job[]);
  return (
    <>
      <StaticHomeJobs jobs={cards} />
      <HomeClient
        initialJobs={cards}
        initialAccess={tier}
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

export default function HomePage() {
  return (
    <>
      <HomeHero />
      <Suspense fallback={<HomeFallback />}>
        <HomeData />
      </Suspense>
    </>
  );
}
