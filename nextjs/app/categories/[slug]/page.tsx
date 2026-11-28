import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCategoryHub, jobMatchesHub } from "../../../lib/categories";
import type { Job } from "../../../types";
import { getBoardCatalog } from "../../../lib/publicBoardCatalog";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { toPublicJobCard, withoutHiddenStatuses } from "../../../lib/publicListPreview";
import { publicPostedLabel } from "../../../lib/formatPosted";
import { listingsForViewer } from "../../../lib/listingWindow";
import { viewerTier } from "../../../lib/viewerTier";
import CategoryMark from "../../../components/CategoryMark";
import CategoryRoleList from "../../../components/CategoryRoleList";
import { companyLocationGroup } from "../../../lib/companyRoleFilters";
import { inferWorkMode } from "../../../lib/workMode";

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
  const place = placeRaw === "United States" || placeRaw === "Europe" || placeRaw === "Worldwide" || placeRaw === "Other locations" ? placeRaw : "";
  const work = workRaw === "Remote" || workRaw === "Hybrid" ? workRaw : "";
  const hub = getCategoryHub(slug)!;
  const countNote = `${jobs.length} ${jobs.length === 1 ? "role" : "roles"} you can open. ${intro}`;
  const roles = jobs.map((job) => {
    const card = toPublicJobCard(job);
    const posted = publicPostedLabel(job.timestamp, job.postedAt);
    const mode = inferWorkMode(job);
    const location = job.location && !(job.remotePolicy && job.location.toLowerCase().includes(job.remotePolicy.toLowerCase())) ? job.location : "";
    const meta = [job.company, location, mode && mode !== location ? mode : "", posted].filter(Boolean).join(" · ");
    return {
      id: job.id,
      title: card.title,
      company: job.company || "",
      logo: job.logo || "",
      website: job.companyWebsite || job.applyUrl || "",
      meta,
      salary: card.salaryLabel,
      href: card.href,
      applyUrl: job.applyUrl || "",
      place: companyLocationGroup(job),
      work: mode === "Remote" || mode === "Hybrid" ? mode : "",
    };
  });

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
            <div className="flex items-center gap-3">
              <CategoryMark slug={hub.slug} />
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900">{hubLabel}</h1>
            </div>
            <Link
              href={`/alerts?category=${encodeURIComponent(hub.slug)}`}
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Email alerts
            </Link>
          </div>

          {jobs.length > 0 ? (
            <CategoryRoleList roles={roles} idleNote={countNote} initialPlace={place} initialWork={work} />
          ) : (
            <div className="px-4 py-4 sm:px-5">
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

