import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Job } from "../types";
import { getCanonicalSiteUrl } from "../lib/alerts/siteUrl";
import { createCompanySlug, createJobSlug } from "../lib/jobs";
import { displayJobTitle } from "../lib/displayTitle";
import { publicPostedLabel } from "../lib/formatPosted";
import { jsonLdScriptHtml } from "../lib/jsonLdScript";
import { getCategoryHub } from "../lib/categories";
import { getBoardCatalog } from "../lib/publicBoardCatalog";
import {
  indexableRemoteRolePages,
  jobsOnRemoteRolePage,
  remoteRolePageByPath,
  remoteRolePageIsIndexable,
  remoteRoleSalaryLabel,
} from "../lib/remoteRolePages";
import { isNewListing } from "../lib/listingWindow";
import { cardPlaceLabel, shownWorkMode } from "../lib/workMode";
import { isPaidFeaturedListing } from "../lib/featuredListing";
import CompanyLogo from "./CompanyLogo";
import WorkModeMark from "./WorkModeMark";
import FeaturedBadge from "./FeaturedBadge";
import NewListingBadge from "./NewListingBadge";
import { ApplyClickLink } from "./JobAnalytics";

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

function RoleCard({ job }: { job: Job }) {
  const title = displayJobTitle(job.title);
  const href = `/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`;
  const companyHref = `/companies/${(job.companySlug || "").trim() || createCompanySlug({ name: job.company || "Company" })}`;
  const workMode = shownWorkMode(job);
  const place = cardPlaceLabel(job);
  const posted = publicPostedLabel(job.timestamp, job.postedAt);
  const salary = remoteRoleSalaryLabel(job);
  const featured = isPaidFeaturedListing(job);
  const fresh = !featured && isNewListing(job);
  const elite = job.planType === "Elite Managed";
  const applyUrl = job.applyUrl || "";
  const showApply = applyUrl !== "#" && applyUrl.length > 0;
  const external = showApply && !applyUrl.startsWith("/") && !applyUrl.startsWith("mailto:");

  return (
    <article
      className={[
        "relative overflow-hidden rounded-xl border",
        featured
          ? elite
            ? "border-[#c6a15b] bg-[#fbf8f2] shadow-sm"
            : "border-[#ddd4ee] bg-[#f6f3fb] shadow-sm"
          : fresh
            ? "border-[#efe6d4] bg-[#fefcf6]"
            : "border-slate-200 bg-white",
      ].join(" ")}
    >
      {featured || fresh ? (
        <span className="absolute top-2 left-2 z-10">
          {featured ? <FeaturedBadge job={job} /> : <NewListingBadge job={job} />}
        </span>
      ) : null}
      <div className="flex items-start gap-2 px-3 py-1.5 lg:gap-2.5 lg:py-2">
        <div
          className={[
            "h-9 w-9 flex-shrink-0 overflow-hidden rounded-xl border border-slate-200/70 bg-white p-0.5 lg:h-11 lg:w-11 lg:rounded-2xl lg:p-1",
            featured || fresh ? "mt-4 lg:mt-5" : "mt-0.5",
          ].join(" ")}
        >
          <CompanyLogo
            name={job.company}
            logoUrl={job.logo}
            website={job.companyWebsite || job.applyUrl}
            className="h-full w-full overflow-hidden rounded-xl bg-white"
            imageClassName="h-full w-full object-contain"
            fallbackClassName="text-[10px]"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-[14px] font-bold leading-snug text-slate-900 sm:text-[15px]">
                <Link
                  href={href}
                  className="block hover:text-indigo-700 hover:underline decoration-indigo-300 underline-offset-2"
                >
                  {title}
                </Link>
              </h3>
              <div className="mt-1 text-[12px] font-semibold text-slate-700">
                <Link href={companyHref} className="hover:text-indigo-600 hover:underline decoration-indigo-300 underline-offset-2">
                  {job.company}
                </Link>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-medium text-slate-600">
                {workMode ? <WorkModeMark mode={workMode} type={job.type} /> : null}
                {place ? <span>{place}</span> : null}
                {posted ? <span>{posted}</span> : null}
                {job.companyVerified ? (
                  <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                    Verified
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 lg:mt-3">
            {salary ? <div className="min-w-0 text-[12px] font-bold text-slate-900 lg:hidden">{salary}</div> : null}
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {salary ? <span className="hidden text-sm font-bold text-slate-900 lg:block">{salary}</span> : null}
              {showApply ? (
                <ApplyClickLink
                  jobId={job.id}
                  href={applyUrl}
                  external={external}
                  className="inline-flex h-8 flex-shrink-0 items-center whitespace-nowrap rounded-lg bg-indigo-500 px-3 text-sm font-medium text-white hover:bg-indigo-600 lg:h-9 lg:px-4"
                >
                  Apply
                </ApplyClickLink>
              ) : (
                <Link
                  href={href}
                  className="inline-flex h-8 flex-shrink-0 items-center whitespace-nowrap rounded-lg bg-indigo-500 px-3 text-sm font-medium text-white hover:bg-indigo-600 lg:h-9 lg:px-4"
                >
                  View role
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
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
    <div className="bg-[#F8F9FD] pb-8">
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
        <Link href="/categories" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900">
          <span aria-hidden="true">←</span> Categories
        </Link>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">{page.h1}</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">{page.intro}</p>
            <p className="mt-2 text-sm font-medium text-slate-800" data-remote-role-count={jobs.length}>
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

        {jobs.length > 0 ? (
          <div className="mt-4 space-y-2 lg:space-y-3">
            {jobs.map((job) => (
              <RoleCard key={job.id} job={job} />
            ))}
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center">
            <p className="text-sm font-medium text-slate-900">No remote roles in this family are public right now.</p>
            <Link
              href="/jobs"
              className="mt-4 inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-black"
            >
              Browse jobs
            </Link>
          </div>
        )}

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
