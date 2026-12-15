import type { Metadata } from "next";
import Link from "next/link";
import { CATEGORY_HUBS, categoryAvailability } from "../../lib/categories";
import { indexableRemoteRolePages } from "../../lib/remoteRolePages";
import { indexableProfessionPages, professionHeading } from "../../lib/professionPages";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";
import { getBoardCatalog } from "../../lib/publicBoardCatalog";
import CategoryMark from "../../components/CategoryMark";
import PremiumPlanChoices from "../../components/PremiumPlanChoices";
import { BOARD_PREMIUM_PRICE, formatPremiumUsd, premiumCheckoutOpen, resolvePremiumStripeKey } from "../../lib/boardAccess";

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

export default async function CategoriesPage() {
  const jobs = await getBoardCatalog().catch(() => []);
  const counts = categoryAvailability(jobs, "guest");
  const open = counts.open;
  const maxOpen = Math.max(1, ...CATEGORY_HUBS.map((hub) => open[hub.slug] || 0));
  const remotePages = indexableRemoteRolePages(jobs);
  const professions = indexableProfessionPages(jobs);
  const checkoutOpen = premiumCheckoutOpen(undefined, resolvePremiumStripeKey());
  const monthly = formatPremiumUsd(BOARD_PREMIUM_PRICE);

  return (
    <div className="bg-[#282241] pb-10">
      <section className="bg-[#282241] text-white">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-200">CareersPal</p>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h1 className="text-3xl font-semibold tracking-tight">Categories</h1>
              <p className="mt-2 text-sm leading-6 text-indigo-100/80">
                The number is how many roles are on the board.
              </p>
            </div>
            <Link
              href="/jobs"
              prefetch
              className="inline-flex h-11 items-center justify-center rounded-md bg-teal-600 px-5 text-sm font-semibold text-white hover:bg-teal-500"
            >
              Browse jobs
            </Link>
          </div>
          <div className="mt-6 max-w-xl rounded-xl bg-white/10 p-4 ring-1 ring-white/15">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#e4c56a]">Premium</p>
            <p className="mt-2 text-sm leading-6 text-indigo-100/90">
              Premium sends an email after each search. Premium is {monthly} a month. Cancel any time.
            </p>
            <PremiumPlanChoices
              from="categories"
              layout="priced"
              tone="inverse"
              checkoutOpen={checkoutOpen}
              className="mt-4"
            />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORY_HUBS.map((hub) => {
            const count = open[hub.slug] || 0;
            const share = Math.max(8, Math.round((count / maxOpen) * 100));
            return (
              <Link
                key={hub.slug}
                href={`/categories/${hub.slug}`}
                unstable_dynamicOnHover
                className="group rounded-2xl border border-white/20 bg-[#302943] p-4 transition-colors hover:border-teal-300"
              >
                <div className="flex items-center gap-3">
                  <CategoryMark slug={hub.slug} />
                  <div className="min-w-0 flex-1">
                    <div className="text-base font-semibold text-white">{hub.label}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-semibold tabular-nums leading-none text-[#5eead4]">{count}</div>
                    <div className="mt-1 text-xs text-white/70">{count === 1 ? "role" : "roles"}</div>
                  </div>
                </div>
                <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full rounded-full bg-teal-600" style={{ width: `${share}%` }} />
                </div>
              </Link>
            );
          })}
        </div>

        {remotePages.length > 0 ? (
          <div className="mt-4 rounded-2xl border border-white/20 bg-[#302943] px-4 py-4">
            <h2 className="text-sm font-semibold text-white">Remote roles</h2>
            <p className="mt-1 max-w-2xl text-sm leading-5 text-white/80">
              Remote listings from the jobs board. A page is linked here when at least three matching roles are public.
            </p>
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {remotePages.map((entry) => (
                <li key={entry.page.path}>
                  <Link
                    href={entry.page.path}
                    unstable_dynamicOnHover
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-[#282241] px-3 py-3 hover:border-teal-300"
                  >
                    <span className="text-sm font-semibold text-white">{entry.page.h1}</span>
                    <span className="text-sm tabular-nums text-[#5eead4]">{entry.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {professions.length > 0 ? (
          <div className="mt-4 rounded-2xl border border-white/20 bg-[#302943] px-4 py-4">
            <h2 className="text-sm font-semibold text-white">Professions</h2>
            <p className="mt-1 max-w-2xl text-sm leading-5 text-white/80">
              Remote listings for one profession. A page is linked here when at least five matching roles are public.
            </p>
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {professions.map((entry) => (
                <li key={entry.page.path}>
                  <Link
                    href={entry.page.path}
                    unstable_dynamicOnHover
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-[#282241] px-3 py-3 hover:border-teal-300"
                  >
                    <span className="text-sm font-semibold text-white">{professionHeading(entry.page)}</span>
                    <span className="text-sm tabular-nums text-[#5eead4]">{entry.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-white/20 bg-[#302943] px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-white">Email for one of these categories</div>
            <p className="mt-1 max-w-xl text-sm leading-5 text-white/80">
              A free account sends that search once a week, on Tuesday. Premium sends it after each search.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link
              href="/alerts"
              prefetch
              className="inline-flex h-10 items-center rounded-lg bg-teal-600 px-4 text-sm font-medium text-white hover:bg-teal-500"
            >
              Email alerts
            </Link>
            <Link
              href="/salary-insights"
              prefetch
              className="inline-flex h-10 items-center rounded-lg border border-white/25 bg-[#282241] px-4 text-sm font-medium text-white hover:border-teal-300"
            >
              Pay on the board
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
