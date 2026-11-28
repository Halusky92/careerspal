import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCategoryHub, jobMatchesHub } from "../../../lib/categories";
import type { Job } from "../../../types";
import { getBoardCatalog } from "../../../lib/publicBoardCatalog";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { previewListedJobs, toPublicJobCard, withoutHiddenStatuses } from "../../../lib/publicListPreview";
import { publicPostedLabel } from "../../../lib/formatPosted";
import { listingsForViewer } from "../../../lib/listingWindow";
import { viewerTier } from "../../../lib/viewerTier";
import CompanyRoleFilters from "../../../components/CompanyRoleFilters";
import { COMPANY_LOCATION_GROUPS, companyRoleFacets, filterCompanyRoles } from "../../../lib/companyRoleFilters";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const oneParam = (value: string | string[] | undefined) => (typeof value === "string" ? value.trim() : "");

const getBaseUrl = () => getCanonicalSiteUrl();

async function fetchPublishedJobsForHub(hubSlug: string): Promise<{ hubLabel: string; intro: string; jobs: Job[]; preference: string } | null> {
  const hub = getCategoryHub(hubSlug);
  if (!hub) return null;

  let jobs: Job[] = [];
  try {
    jobs = (await getBoardCatalog()).filter((job) => jobMatchesHub(job, hub));
  } catch {
    jobs = [];
  }
  return { hubLabel: hub.label, intro: hub.intro, jobs, preference: hub.slug };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const hub = getCategoryHub(slug);
  if (!hub) return {};

  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/categories/${hub.slug}`;
  const title = `${hub.label} roles — CareersPal`;
  // Keep copy neutral: DB taxonomy may be broader than the slug (especially TEMP mappings).
  const description = `Browse published ${hub.label} roles on CareersPal.`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export const dynamic = "force-dynamic";

export default async function CategoryPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = (await searchParams) || {};
  const result = await fetchPublishedJobsForHub(slug);
  if (!result) notFound();

  const { hubLabel, intro, jobs: loadedJobs, preference } = result;
  const jobs = listingsForViewer(withoutHiddenStatuses(loadedJobs), await viewerTier());
  const placeRaw = oneParam(query.place);
  const workRaw = oneParam(query.work);
  const place = (COMPANY_LOCATION_GROUPS as readonly string[]).includes(placeRaw) ? placeRaw : "";
  const work = workRaw === "Remote" || workRaw === "Hybrid" ? workRaw : "";
  const roleFilters = { q: "", place, category: "", work } as const;
  const facets = companyRoleFacets(jobs, roleFilters);
  const visibleJobs = filterCompanyRoles(jobs, roleFilters);
  const previewJobs = previewListedJobs(visibleJobs, visibleJobs.length);
  const hub = getCategoryHub(slug)!;
  const filtersOn = Boolean(place || work);
  const countNote = filtersOn
    ? `${visibleJobs.length} of ${jobs.length} roles match.`
    : `${jobs.length} ${jobs.length === 1 ? "role" : "roles"} you can open. ${intro}`;

  return (
    <div className="bg-[#F8F9FD] pb-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5">
        <div className="flex items-center justify-between gap-4">
          <Link href="/categories" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900">
            <span aria-hidden="true">←</span> Categories
          </Link>
          <Link
            href={`/jobs?category=${encodeURIComponent(preference)}`}
            className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 hover:border-slate-300"
          >
            Open on the board
          </Link>
        </div>

        <div className="mt-5 rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-4 border-b border-slate-100 px-4 py-5 sm:flex-row sm:items-end sm:justify-between sm:px-5">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900">{hubLabel}</h1>
              <p className="mt-2 text-sm text-slate-600" data-company-role-count data-company-role-note={countNote}>
                {countNote}
              </p>
            </div>
            <Link
              href={`/alerts?category=${encodeURIComponent(hub.slug)}`}
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Email alerts
            </Link>
          </div>

          {jobs.length > 0 ? (
            <CompanyRoleFilters
              slug={hub.slug}
              action={`/categories/${hub.slug}`}
              showCategories={false}
              query=""
              place={place}
              category=""
              work={work}
              total={facets.total}
              categories={[]}
              workModes={facets.work}
              locations={facets.locations}
            />
          ) : null}

          <div className="px-4 py-4 sm:px-5">
            {jobs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
                <p className="text-sm font-medium text-slate-900">No live roles in this category right now.</p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Link
                    href="/jobs"
                    className="inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-black"
                  >
                    Browse jobs
                  </Link>
                  <Link
                    href={`/alerts?category=${encodeURIComponent(hub.slug)}`}
                    className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800"
                  >
                    Email alerts
                  </Link>
                </div>
              </div>
            ) : visibleJobs.length === 0 ? (
              <p className="text-sm text-slate-600">No roles match these filters.</p>
            ) : (
              <>
              <ul className="divide-y divide-slate-100">
                {previewJobs.map((job) => {
                  const card = toPublicJobCard(job);
                  const posted = publicPostedLabel(job.timestamp, job.postedAt);
                  return (
                    <li key={job.id} data-company-role={job.title} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <Link href={card.href} className="text-sm font-semibold text-slate-900 hover:text-indigo-700">
                            {card.title}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                            <span className="truncate">{job.company}</span>
                            {job.location ? (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="truncate">{job.location}</span>
                              </>
                            ) : null}
                            {job.remotePolicy && !String(job.location || "").toLowerCase().includes(job.remotePolicy.toLowerCase()) ? (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="truncate">{job.remotePolicy}</span>
                              </>
                            ) : null}
                            {posted ? (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="truncate">{posted}</span>
                              </>
                            ) : null}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-sm font-semibold tabular-nums text-slate-900">{card.salaryLabel}</div>
                          <Link href={card.href} className="mt-1 inline-flex text-xs font-medium text-indigo-700 hover:text-indigo-800">
                            View
                          </Link>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

