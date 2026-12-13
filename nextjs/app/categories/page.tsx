import type { Metadata } from "next";
import Link from "next/link";
import { CATEGORY_HUBS, categoryAvailability } from "../../lib/categories";
import { indexableRemoteRolePages } from "../../lib/remoteRolePages";
import { indexableProfessionPages, professionHeading } from "../../lib/professionPages";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";
import { getBoardCatalog } from "../../lib/publicBoardCatalog";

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

function CategoryIcon({ slug }: { slug: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (slug === "systems") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
        <rect x="8" y="3" width="8" height="4" rx="1" {...common} />
        <rect x="3" y="17" width="6" height="4" rx="1" {...common} />
        <rect x="15" y="17" width="6" height="4" rx="1" {...common} />
        <path d="M12 7v4M6 17v-3h12v3M12 11v3" {...common} />
      </svg>
    );
  }
  if (slug === "automation") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
        <path d="M12 8a4 4 0 100 8 4 4 0 000-8z" {...common} />
        <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" {...common} />
      </svg>
    );
  }
  if (slug === "revops") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
        <path d="M4 5h16l-6 7v6l-4 2v-8L4 5z" {...common} />
      </svg>
    );
  }
  if (slug === "product-ops") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
        <rect x="3" y="4" width="18" height="14" rx="2" {...common} />
        <path d="M3 9h18M8 13h3M8 16h5" {...common} />
      </svg>
    );
  }
  if (slug === "chief-of-staff") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
        <circle cx="12" cy="12" r="8" {...common} />
        <path d="M12 8l1.2 2.4 2.6.4-1.9 1.8.5 2.6L12 14l-2.4 1.2.5-2.6-1.9-1.8 2.6-.4L12 8z" {...common} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
      <path d="M8 7h8M8 12h8M8 17h5" {...common} />
      <rect x="4" y="4" width="16" height="16" rx="2" {...common} />
    </svg>
  );
}

const ACCENT: Record<string, { bar: string; icon: string }> = {
  operations: { bar: "bg-sky-500", icon: "bg-sky-50 text-sky-700" },
  systems: { bar: "bg-emerald-500", icon: "bg-emerald-50 text-emerald-700" },
  automation: { bar: "bg-amber-500", icon: "bg-amber-50 text-amber-700" },
  revops: { bar: "bg-violet-500", icon: "bg-violet-50 text-violet-700" },
  "product-ops": { bar: "bg-indigo-500", icon: "bg-indigo-50 text-indigo-700" },
  "chief-of-staff": { bar: "bg-teal-500", icon: "bg-teal-50 text-teal-700" },
};

export default async function CategoriesPage() {
  const jobs = await getBoardCatalog().catch(() => []);
  const counts = categoryAvailability(jobs, "guest");
  const open = counts.open;
  const early = counts.early;
  const maxOpen = Math.max(1, ...CATEGORY_HUBS.map((hub) => open[hub.slug] || 0));
  const remotePages = indexableRemoteRolePages(jobs);
  const professions = indexableProfessionPages(jobs);

  return (
    <div className="bg-[#F8F9FD] pb-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Categories</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              The number is how many roles you can open. The first 72 hours are on Premium.
            </p>
          </div>
          <Link
            href="/jobs"
            className="inline-flex h-11 items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-medium text-white hover:bg-black"
          >
            Browse jobs
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CATEGORY_HUBS.map((hub) => {
            const count = open[hub.slug] || 0;
            const earlyCount = early[hub.slug] || 0;
            const accent = ACCENT[hub.slug] || { bar: "bg-slate-400", icon: "bg-slate-50 text-slate-700" };
            const share = Math.max(8, Math.round((count / maxOpen) * 100));
            return (
              <Link
                key={hub.slug}
                href={`/categories/${hub.slug}`}
                className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-slate-300"
              >
                <span className={`absolute inset-y-0 left-0 w-1 ${accent.bar}`} aria-hidden />
                <div className="flex items-center gap-3 pl-2">
                  <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accent.icon}`}>
                    <CategoryIcon slug={hub.slug} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-base font-semibold text-slate-900">{hub.label}</div>
                    {earlyCount > 0 ? (
                      <p className="mt-0.5 text-xs text-slate-500">{earlyCount} in the first 72 hours</p>
                    ) : null}
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-semibold tabular-nums leading-none text-slate-900">{count}</div>
                    <div className="mt-1 text-xs text-slate-500">{count === 1 ? "role" : "roles"}</div>
                  </div>
                </div>
                <div className="mt-4 ml-2 h-1 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${accent.bar}`} style={{ width: `${share}%` }} />
                </div>
              </Link>
            );
          })}
        </div>

        {remotePages.length > 0 ? (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Remote roles</h2>
            <p className="mt-1 max-w-2xl text-sm leading-5 text-slate-600">
              Remote listings from the jobs board. A page is linked here when at least three matching roles are public.
            </p>
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {remotePages.map((entry) => (
                <li key={entry.page.path}>
                  <Link
                    href={entry.page.path}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-3 hover:border-slate-300"
                  >
                    <span className="text-sm font-semibold text-slate-900">{entry.page.h1}</span>
                    <span className="text-sm tabular-nums text-slate-500">{entry.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {professions.length > 0 ? (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Professions</h2>
            <p className="mt-1 max-w-2xl text-sm leading-5 text-slate-600">
              Remote listings for one profession. A page is linked here when at least five matching roles are public.
            </p>
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {professions.map((entry) => (
                <li key={entry.page.path}>
                  <Link
                    href={entry.page.path}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-3 hover:border-slate-300"
                  >
                    <span className="text-sm font-semibold text-slate-900">{professionHeading(entry.page)}</span>
                    <span className="text-sm tabular-nums text-slate-500">{entry.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-slate-900">Email for one of these categories</div>
            <p className="mt-1 max-w-xl text-sm leading-5 text-slate-600">
              A free account sends that search once a week, on Tuesday, after the role is public. Premium sends it after each search, including the first 72 hours.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link
              href="/alerts"
              className="inline-flex h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Email alerts
            </Link>
            <Link
              href="/salary-insights"
              className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 hover:border-indigo-200"
            >
              Pay on the board
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

