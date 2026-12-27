import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import JobsClient from "../../jobs/JobsClient";
import PublicBoardHeader from "../../../components/PublicBoardHeader";
import { CATEGORY_SLUGS, categoryAvailability, categoryCountsForJobs, getCategoryHub, jobMatchesHub } from "../../../lib/categories";
import type { Job } from "../../../types";
import { loadCachedBoardCatalog } from "../../../lib/publicBoardCatalog";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { publicBoardModel } from "../../../lib/boardFilterIndex";
import { boardStripStats } from "../../../lib/boardStrip";
import { boardFacets, boardFilterKey, EMPTY_BOARD_FILTERS } from "../../../lib/boardListQuery";
import { seoAlertsHref } from "../../../lib/seoAlertsHref";
import { indexableTitleHubPages } from "../../../lib/titleHubPages";
import { indexableUnitedStatesMarketPages } from "../../../lib/unitedStatesMarketPages";

type PageProps = {
  params: Promise<{ slug: string }>;
};

const getBaseUrl = () => getCanonicalSiteUrl();

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const hub = getCategoryHub(slug);
  if (!hub) return {};

  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/categories/${hub.slug}`;
  const title = `${hub.label} roles — CareersPal`;
  const description = `Browse published ${hub.label} roles on CareersPal.`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export const revalidate = 300;
export const dynamicParams = false;

export function generateStaticParams() {
  return CATEGORY_SLUGS.map((slug) => ({ slug }));
}

function CategoryShell({ label, intro }: { label: string; intro: string }) {
  return (
    <div className="min-h-[100dvh]">
      <section className="border-b border-white/10 bg-[#282241] text-white">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{label}</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-indigo-100/80">{intro}</p>
        </div>
      </section>
    </div>
  );
}

async function CategoryBoard({ hub }: { hub: NonNullable<ReturnType<typeof getCategoryHub>> }) {
  // One cached board, shared with the other category pages. The browser does not wait on a fresh query.
  let catalog: Job[] = [];
  let categoryJobs: Job[] = [];
  try {
    catalog = await loadCachedBoardCatalog();
    categoryJobs = catalog.filter((job) => jobMatchesHub(job, hub));
  } catch {
    catalog = [];
    categoryJobs = [];
  }
  const titleHubs = indexableTitleHubPages(catalog).filter((entry) => entry.page.hub === hub.slug);
  const unitedStates = indexableUnitedStatesMarketPages(catalog).filter(
    (entry) => entry.page.hub === hub.slug && !entry.page.titlePattern,
  );

  const model = publicBoardModel(categoryJobs);
  const strip = boardStripStats(model.index);
  const earlyCount = categoryAvailability(categoryJobs, "guest").early[hub.slug] || 0;
  const filters = { ...EMPTY_BOARD_FILTERS, category: hub.slug };
  const facets = boardFacets(model.index, filters);
  const openCount = model.total;
  const countNote = `${openCount} ${openCount === 1 ? "role" : "roles"} you can open.`;

  return (
    <div>
      <section className="border-b border-white/10 bg-[#282241] text-white">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link href="/categories" prefetch className="inline-flex items-center gap-2 text-sm font-medium text-teal-100 hover:text-white">
              <span aria-hidden="true">←</span> Categories
            </Link>
            <Link
              href={seoAlertsHref({ category: hub.slug })}
              className="inline-flex h-9 items-center rounded-md bg-teal-600 px-3 text-sm font-semibold text-white hover:bg-teal-500"
            >
              Email alerts
            </Link>
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{hub.label}</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-indigo-100/80">
            {hub.intro} {countNote}
          </p>
          <PublicBoardHeader
            variant="inline"
            className="mt-4"
            active={strip.active}
            newThisWeek={strip.newThisWeek}
            companies={strip.companies}
          />
        </div>
      </section>
      {unitedStates.length > 0 ? (
        <nav className="mx-auto max-w-6xl px-4 pt-4 sm:px-6" aria-label="United States">
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-white/80">
            {unitedStates.map((entry) => (
              <li key={entry.page.path}>
                <Link href={entry.page.path} prefetch className="hover:text-white">
                  {entry.page.heading}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {titleHubs.length > 0 ? (
        <nav className="mx-auto max-w-6xl px-4 pt-4 sm:px-6" aria-label="Role families">
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-white/80">
            {titleHubs.map((entry) => (
              <li key={entry.page.path}>
                <Link href={entry.page.path} prefetch className="hover:text-white">
                  {entry.page.heading}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <div className="pt-1">
        <JobsClient
          initialJobs={model.cards}
          filterIndex={model.index}
          indexMode={model.indexMode}
          initialLocked={[]}
          initialPremiumEarly={{ [hub.slug]: earlyCount }}
          initialCompanies={strip.companies}
          initialNewThisWeek={strip.newThisWeek}
          initialAccess="guest"
          initialTotal={model.total}
          initialCategoryTotals={categoryCountsForJobs(model.index)}
          initialFacets={facets}
          initialQuery=""
          initialLocation=""
          initialCategory={hub.slug}
          initialFilterKey={boardFilterKey(filters)}
          lockedCategory={hub.slug}
          boardPath={`/categories/${hub.slug}`}
        />
      </div>
    </div>
  );
}

export default async function CategoryPage({ params }: PageProps) {
  const { slug } = await params;
  const hub = getCategoryHub(slug);
  if (!hub) notFound();
  return (
    <Suspense fallback={<CategoryShell label={hub.label} intro={hub.intro} />}>
      <CategoryBoard hub={hub} />
    </Suspense>
  );
}
