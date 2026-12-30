import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import HoverLink from "../../components/HoverLink";
import { CATEGORY_HUBS, categoryAvailability } from "../../lib/categories";
import { indexableRemoteRolePages } from "../../lib/remoteRolePages";
import { indexableProfessionPages, professionHeading } from "../../lib/professionPages";
import { indexableTitleHubPages } from "../../lib/titleHubPages";
import { indexableUnitedStatesMarketPages } from "../../lib/unitedStatesMarketPages";
import { indexableSeoSlicePages } from "../../lib/seoSlicePages";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";
import { loadCachedBoardCatalog } from "../../lib/publicBoardCatalog";
import { loadPublicBoardHeaderStats } from "../../lib/publicBoardCounts";
import CategoryMark from "../../components/CategoryMark";
import Compass from "../../components/Compass";
import PublicBoardHeader from "../../components/PublicBoardHeader";

const getBaseUrl = () => getCanonicalSiteUrl();

export async function generateMetadata(): Promise<Metadata> {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/categories`;
  const title = "Categories — CareersPal";
  const description =
    "Browse roles by category: Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff.";

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export const revalidate = 300;

export default function CategoriesPage() {
  return (
    <div className="bg-[#282241] pb-10">
      <section className="bg-[#282241] text-white">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6ee7b7]">CareersPal</p>
          <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <h1 className="text-3xl font-semibold tracking-tight">Categories</h1>
              <p className="mt-2 text-sm leading-6 text-white/75">These are what the categories hold.</p>
              <Suspense fallback={null}>
                <CategoryBoardCounts />
              </Suspense>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link
                href="/jobs"
                prefetch
                className="inline-flex h-11 items-center justify-center rounded-md bg-[#0D9488] px-5 text-sm font-semibold text-white hover:bg-[#0F766E]"
              >
                Browse jobs
              </Link>
              <Link
                href="/onboard"
                prefetch
                className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-white/20 bg-[#302943] px-5 text-sm font-semibold text-white hover:border-[#0D9488]"
              >
                <Compass className="h-4 w-4 text-[#6ee7b7]" />
                Compass
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 pb-2 sm:px-6 lg:px-8">
        <Suspense fallback={<HubGrid open={null} maxOpen={1} />}>
          <CategoryBoard />
        </Suspense>

        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#D5CDE3] bg-[#E9E5F0] px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-[#231F33]">Email for one of these categories</div>
            <p className="mt-1 max-w-xl text-sm leading-5 text-[#5F5A6B]">
              A free account gets one email on Tuesday. Premium sends instant matches from saved filters, and those stop when the membership ends.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link
              href="/alerts"
              prefetch
              className="inline-flex h-10 items-center rounded-lg bg-[#0D9488] px-4 text-sm font-medium text-white hover:bg-[#0F766E]"
            >
              Email alerts
            </Link>
            <Link
              href="/salary-insights"
              prefetch
              className="inline-flex h-10 items-center rounded-lg border border-[#D5CDE3] bg-[#F8F7FC] px-4 text-sm font-medium text-[#231F33] hover:bg-[#F1EEF7]"
            >
              Pay on the board
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

async function CategoryBoardCounts() {
  const header = await loadPublicBoardHeaderStats().catch(() => null);
  if (!header) return null;
  return (
    <PublicBoardHeader
      variant="inline"
      className="mt-4"
      active={header.active}
      newThisWeek={header.newThisWeek}
      companies={header.companies}
    />
  );
}

function HubGrid({
  open,
  maxOpen,
}: {
  open: Record<string, number> | null;
  maxOpen: number;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {CATEGORY_HUBS.map((hub) => {
        const count = open ? open[hub.slug] || 0 : null;
        const share = count == null ? 0 : Math.max(8, Math.round((count / maxOpen) * 100));
        return (
          <HoverLink
            key={hub.slug}
            href={`/categories/${hub.slug}`}
            prefetch
            className="group rounded-2xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33] transition-colors hover:border-[#0D9488] hover:bg-[#F1EEF7]"
          >
            <div className="flex items-center gap-3">
              <CategoryMark slug={hub.slug} />
              <div className="min-w-0 flex-1">
                <div className="text-base font-semibold text-[#231F33]">{hub.label}</div>
              </div>
              <div className="text-right">
                {count == null ? (
                  <div className="ml-auto h-7 w-10 rounded bg-[#D5CDE3]" aria-hidden="true" />
                ) : (
                  <div className="text-2xl font-semibold tabular-nums leading-none text-[#0F766E]">{count}</div>
                )}
                {count == null ? null : <div className="mt-1 text-xs text-[#5F5A6B]">{count === 1 ? "role" : "roles"}</div>}
              </div>
            </div>
            <div className="mt-4 h-1 overflow-hidden rounded-full bg-[#D5CDE3]">
              <div className="h-full rounded-full bg-[#0D9488]" style={{ width: `${share}%` }} />
            </div>
          </HoverLink>
        );
      })}
    </div>
  );
}

async function CategoryBoard() {
  const jobs = await loadCachedBoardCatalog().catch(() => []);
  const counts = categoryAvailability(jobs, "guest");
  const open = counts.open;
  const maxOpen = Math.max(1, ...CATEGORY_HUBS.map((hub) => open[hub.slug] || 0));
  const remotePages = indexableRemoteRolePages(jobs);
  const professions = indexableProfessionPages(jobs);
  const titleHubs = indexableTitleHubPages(jobs);
  const unitedStates = indexableUnitedStatesMarketPages(jobs);
  const slices = indexableSeoSlicePages(jobs);
  return (
    <>
      <HubGrid open={open} maxOpen={maxOpen} />
      {remotePages.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-[#D5CDE3] bg-[#E9E5F0] px-4 py-4">
          <h2 className="text-sm font-semibold text-[#231F33]">Remote roles</h2>
          <p className="mt-1 max-w-2xl text-sm leading-5 text-[#5F5A6B]">
            Remote listings from the jobs board. A page is linked here when at least three matching roles are public.
          </p>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {remotePages.map((entry) => (
              <li key={entry.page.path}>
                <HoverLink
                  href={entry.page.path}
                  prefetch
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] px-3 py-3 hover:border-[#0D9488] hover:bg-[#F1EEF7]"
                >
                  <span className="text-sm font-semibold text-[#231F33]">{entry.page.h1}</span>
                  <span className="text-sm tabular-nums text-[#0F766E]">{entry.count}</span>
                </HoverLink>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {titleHubs.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-[#D5CDE3] bg-[#E9E5F0] px-4 py-4">
          <h2 className="text-sm font-semibold text-[#231F33]">Role families</h2>
          <p className="mt-1 max-w-2xl text-sm leading-5 text-[#5F5A6B]">
            Remote and hybrid listings for one title family. A page is linked here when at least eight matching roles are public.
          </p>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {titleHubs.map((entry) => (
              <li key={entry.page.path}>
                <HoverLink
                  href={entry.page.path}
                  prefetch
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] px-3 py-3 hover:border-[#0D9488] hover:bg-[#F1EEF7]"
                >
                  <span className="text-sm font-semibold text-[#231F33]">{entry.page.heading}</span>
                  <span className="text-sm tabular-nums text-[#0F766E]">{entry.count}</span>
                </HoverLink>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {unitedStates.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-[#D5CDE3] bg-[#E9E5F0] px-4 py-4">
          <h2 className="text-sm font-semibold text-[#231F33]">United States</h2>
          <p className="mt-1 max-w-2xl text-sm leading-5 text-[#5F5A6B]">
            Live United States roles on CareersPal. A page is linked here when the United States list is large enough and at least three matching roles sit outside the United States.
          </p>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {unitedStates.map((entry) => (
              <li key={entry.page.path}>
                <HoverLink
                  href={entry.page.path}
                  prefetch
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] px-3 py-3 hover:border-[#0D9488] hover:bg-[#F1EEF7]"
                >
                  <span className="text-sm font-semibold text-[#231F33]">{entry.page.heading}</span>
                  <span className="text-sm tabular-nums text-[#0F766E]">{entry.count}</span>
                </HoverLink>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {slices.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-[#D5CDE3] bg-[#E9E5F0] px-4 py-4">
          <h2 className="text-sm font-semibold text-[#231F33]">Location, seniority, and pay</h2>
          <p className="mt-1 max-w-2xl text-sm leading-5 text-[#5F5A6B]">
            Live Operations roles by place, seniority, or stored listing-pay range. A page is linked here when enough matching roles are public.
          </p>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {slices.map((entry) => (
              <li key={entry.page.path}>
                <HoverLink
                  href={entry.page.path}
                  prefetch
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] px-3 py-3 hover:border-[#0D9488] hover:bg-[#F1EEF7]"
                >
                  <span className="text-sm font-semibold text-[#231F33]">{entry.page.heading}</span>
                  <span className="text-sm tabular-nums text-[#0F766E]">{entry.count}</span>
                </HoverLink>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {professions.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-[#D5CDE3] bg-[#E9E5F0] px-4 py-4">
          <h2 className="text-sm font-semibold text-[#231F33]">Professions</h2>
          <p className="mt-1 max-w-2xl text-sm leading-5 text-[#5F5A6B]">
            Remote listings for one profession. A page is linked here when at least five matching roles are public.
          </p>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {professions.map((entry) => (
              <li key={entry.page.path}>
                <HoverLink
                  href={entry.page.path}
                  prefetch
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] px-3 py-3 hover:border-[#0D9488] hover:bg-[#F1EEF7]"
                >
                  <span className="text-sm font-semibold text-[#231F33]">{professionHeading(entry.page)}</span>
                  <span className="text-sm tabular-nums text-[#0F766E]">{entry.count}</span>
                </HoverLink>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
