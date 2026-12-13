import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Job } from "../types";
import { getCanonicalSiteUrl } from "../lib/alerts/siteUrl";
import { getCategoryHub } from "../lib/categories";
import { createJobSlug } from "../lib/jobs";
import { displayJobTitle } from "../lib/displayTitle";
import { jsonLdScriptHtml } from "../lib/jsonLdScript";
import { getBoardCatalog } from "../lib/publicBoardCatalog";
import {
  indexableProfessionPages,
  professionBySlug,
  professionHeading,
  professionJobsForGoogle,
  professionLinkLabel,
  professionSalaryStat,
} from "../lib/professionPages";
import { indexableRemoteRolePages } from "../lib/remoteRolePages";
import { RoleCard } from "./RemoteRoleScreen";

const loadCatalog = cache(async (): Promise<Job[]> => {
  try {
    return await getBoardCatalog();
  } catch {
    return [];
  }
});

const loadShipped = cache(async () => indexableProfessionPages(await loadCatalog()));

function money(amount: number) {
  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(amount))}`;
}

export async function professionMetadata(slug: string): Promise<Metadata> {
  const shipped = await loadShipped();
  const entry = shipped.find((item) => item.page.slug === slug);
  if (!entry) return { robots: { index: false, follow: false } };
  const heading = professionHeading(entry.page);
  const title = `${heading} — CareersPal`;
  const description = `${entry.count} remote ${entry.page.label} ${entry.count === 1 ? "role is" : "roles are"} public on CareersPal. Salary is the figure stored on each listing.`;
  const canonical = `${getCanonicalSiteUrl()}${entry.page.path}`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

function SalaryLine({ jobs }: { jobs: Job[] }) {
  const stat = professionSalaryStat(jobs);
  if (!stat) return null;
  const span = stat.low === stat.high ? "" : ` The stored yearly ranges span ${money(stat.low)} to ${money(stat.high)}.`;
  return (
    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600" data-profession-salary={stat.count}>
      Median midpoint from {stat.count} of these listings with a USD yearly range: {money(stat.median)} a year.{span} USD only. Not a market-wide survey.
    </p>
  );
}

export default async function ProfessionScreen({ slug }: { slug: string }) {
  const page = professionBySlug(slug);
  if (!page) notFound();
  const [catalog, shipped] = await Promise.all([loadCatalog(), loadShipped()]);
  const entry = shipped.find((item) => item.page.slug === page.slug);
  if (!entry) notFound();

  const heading = professionHeading(page);
  const hub = getCategoryHub(page.hub);
  const others = shipped.filter((item) => item.page.slug !== page.slug);
  const relatedRemote = indexableRemoteRolePages(catalog).filter((item) => item.page.hub === page.hub);
  const baseUrl = getCanonicalSiteUrl();
  const canonical = `${baseUrl}${page.path}`;
  const offered = professionJobsForGoogle(entry.jobs);
  const countLabel = `${entry.count} remote ${entry.count === 1 ? "role" : "roles"}`;
  const itemList =
    offered.length > 0
      ? {
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: offered.length,
            itemListElement: offered.map((job, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: displayJobTitle(job.title),
              url: `${baseUrl}/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`,
            })),
          },
        }
      : {};

  return (
    <div className="bg-[#F8F9FD] pb-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScriptHtml({
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: heading,
            description: `${entry.count} remote ${page.label} roles public on CareersPal.`,
            url: canonical,
            isPartOf: { "@type": "WebSite", name: "CareersPal", url: baseUrl },
            ...itemList,
          }),
        }}
      />
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
        <Link href="/categories" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900">
          <span aria-hidden="true">←</span> Categories
        </Link>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">{heading}</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Public remote {page.label} roles on CareersPal. A role in its first 72 hours stays on Premium and is not listed here.
            </p>
            <p className="mt-2 text-sm font-medium text-slate-800" data-profession-count={entry.count}>
              {countLabel}
            </p>
            <SalaryLine jobs={entry.jobs} />
          </div>
          <Link
            href={`/jobs?category=${encodeURIComponent(page.hub)}&workMode=Remote`}
            className="inline-flex h-10 shrink-0 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 hover:border-slate-300"
          >
            {hub ? `All remote ${hub.label}` : "Open on the board"}
          </Link>
        </div>

        <div className="mt-4 space-y-2 lg:space-y-3">
          {entry.jobs.map((job) => (
            <RoleCard key={job.id} job={job} />
          ))}
        </div>

        <nav className="mt-6 rounded-2xl border border-slate-200 bg-white px-4 py-4" aria-label="Related professions">
          <h2 className="text-sm font-semibold text-slate-900">Related</h2>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm text-slate-700">
            {hub ? (
              <li>
                <Link href={`/categories/${hub.slug}`} className="hover:text-indigo-700">
                  All {hub.label} roles
                </Link>
              </li>
            ) : null}
            {relatedRemote.map((item) => (
              <li key={item.page.path}>
                <Link href={item.page.path} className="hover:text-indigo-700">
                  {item.page.h1}
                </Link>
              </li>
            ))}
            {others.map((item) => (
              <li key={item.page.path}>
                <Link href={item.page.path} className="hover:text-indigo-700">
                  {professionLinkLabel(item.page)}
                  <span className="text-slate-500"> · {item.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
