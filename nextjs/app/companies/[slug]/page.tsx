import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import CompanyLogo from "../../../components/CompanyLogo";
import { createCompanySlug } from "../../../lib/jobs";
import type { Company } from "../../../types";
import { isOnNicheJob } from "../../../lib/nicheScope";
import { companySalarySpan, isBoilerplateDescription } from "../../../lib/companyBoard";
import { loadPublicCompanyBySlug } from "../../../lib/publicCompany";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { toPublicJobCard, withoutHiddenStatuses } from "../../../lib/publicListPreview";
import { listingsForViewer } from "../../../lib/listingWindow";
import { viewerTier } from "../../../lib/viewerTier";
import CompanyRoleBoard from "../../../components/CompanyRoleBoard";
import { publicCategoryLabel } from "../../../lib/categories";
import { cardPlaceLabel, shownWorkMode } from "../../../lib/workMode";

// Ensure a consistent runtime (avoid edge differences that can cause production-only crashes).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const oneParam = (value: string | string[] | undefined) => (typeof value === "string" ? value.trim() : "");

type CompanyFetchResult = Awaited<ReturnType<typeof loadPublicCompanyBySlug>>;
const loadCompany = cache(loadPublicCompanyBySlug);

const getBaseUrl = async () => getCanonicalSiteUrl();

const plainText = (value: string) =>
  value
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const safeHost = (value?: string | null) => {
  const raw = (value || "").trim();
  if (!raw || raw === "#") return "";
  try {
    const url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    return url.hostname.replace(/^www\./, "");
  } catch {
    return raw.replace(/^https?:\/\//, "").replace(/^www\./, "");
  }
};

async function fetchCompanyAndJobs(slug: string): Promise<CompanyFetchResult> {
  try {
    return await loadCompany(slug);
  } catch (error) {
    console.error("[companies/[slug]] load_failed", { slug, error: (error as Error)?.message || String(error) });
    return { kind: "error" };
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  try {
    const { slug } = await params;
    const result = await fetchCompanyAndJobs(slug);
    if (result.kind !== "ok") return {};

    const baseUrl = await getBaseUrl();
    const companyName = result.company.name || "Company";
    const canonicalSlug = slug || createCompanySlug({ name: companyName });
    const canonicalPath = `/companies/${canonicalSlug}`;
    const canonicalUrl = `${baseUrl}${canonicalPath}`;

    const title = `${companyName} — Ops & Systems roles | CareersPal`;
    const desc = plainText(result.company.description || "");
    const description = !desc || isBoilerplateDescription(desc) ? `Live RevOps and operations roles from ${companyName} on CareersPal.` : desc.slice(0, 240);

    const imageUrl = result.company.logo
      ? result.company.logo.startsWith("http")
        ? result.company.logo
        : `${baseUrl}${result.company.logo}`
      : undefined;

    return {
      title,
      description,
      alternates: { canonical: canonicalUrl },
      openGraph: {
        title,
        description,
        url: canonicalUrl,
        type: "website",
        images: imageUrl ? [{ url: imageUrl }] : undefined,
      },
      twitter: {
        card: imageUrl ? "summary_large_image" : "summary",
        title,
        description,
        images: imageUrl ? [imageUrl] : undefined,
      },
    };
  } catch (e) {
    console.error("[companies/[slug]] generateMetadata_failed", { error: (e as any)?.message || String(e) });
    return {};
  }
}

export default async function CompanyPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = (await searchParams) || {};
  const roleQuery = oneParam(query.q);
  const rawPlace = oneParam(query.place);
  const placeQuery = rawPlace === "Worldwide" || rawPlace === "Other locations" ? "" : rawPlace;
  const categoryQuery = oneParam(query.category);
  const workQuery = oneParam(query.work) === "Hybrid" ? "Hybrid" : oneParam(query.work) === "Remote" ? "Remote" : "";
  let result: CompanyFetchResult | null = null;
  try {
    result = await fetchCompanyAndJobs(slug);
  } catch (e) {
    console.error("[companies/[slug]] render_failed", { slug, error: (e as any)?.message || String(e) });
  }
  if (!result || result.kind === "error") {
    // Prefer a clean fallback over crashing into the global error boundary.
    return (
      <div className="bg-[#F8F9FD] pb-8">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-10">
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Company</div>
            <h1 className="mt-2 text-xl font-semibold text-slate-900">This page is temporarily unavailable</h1>
            <p className="mt-2 text-sm text-slate-600">
              Please try again in a moment. You can still browse roles on the job board.
            </p>
            <div className="mt-5 flex flex-col sm:flex-row gap-2 justify-center">
              <Link
                href="/jobs"
                className="inline-flex h-9 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-black"
              >
                Browse jobs
              </Link>
              <Link
                href={`/companies/${slug}`}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 hover:border-indigo-200 hover:text-indigo-700"
              >
                Retry
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (result.kind === "not_found") notFound();

  const { company, jobs: rawJobs } = result;
  const jobs = listingsForViewer(withoutHiddenStatuses(rawJobs.filter((job) => isOnNicheJob(job))), await viewerTier());
  const roleCards = jobs.map((job) => {
    const card = toPublicJobCard(job);
    const mode = shownWorkMode(job);
    return {
      id: job.id,
      title: card.title,
      location: cardPlaceLabel(job),
      postedAt: card.postedAt,
      salary: card.salaryLabel,
      href: card.href,
      rawLocation: job.location || "",
      remotePolicy: job.remotePolicy || "",
      work: mode === "Remote" || mode === "Hybrid" ? mode : "",
      category: publicCategoryLabel(job) || "",
    };
  });
  const pay = companySalarySpan(jobs.map((job) => job.salary || ""));
  const companyName = company.name || "Company";
  const companyWebsite = (company.website || "").trim();
  const companyDescriptionRaw = ((company.longDescription || company.description) || "").trim();
  const companyDescription = isBoilerplateDescription(companyDescriptionRaw) ? "" : companyDescriptionRaw;
  const companyLocation = (company.headquarters || "").trim();
  const employeeCount = (company.employeeCount || "").trim();
  const showVerified = Boolean(company.verified);

  const stack = Array.from(
    new Set(
      jobs
        .flatMap((j) => (j.tools && j.tools.length > 0 ? j.tools : j.tags || []))
        .map((v) => (v || "").toString().trim())
        .filter(Boolean),
    ),
  ).slice(0, 18);

  const benefits = Array.from(
    new Set(
      jobs
        .flatMap((j) => (j.benefits || []) as string[])
        .map((v) => (v || "").toString().trim())
        .filter(Boolean),
    ),
  ).slice(0, 18);

  return (
    <div className="bg-[#F8F9FD] pb-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
        <Link href="/companies" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-indigo-700">
          <span aria-hidden="true">←</span> All companies
        </Link>

        <CompanyRoleBoard
          roles={roleCards}
          companyName={companyName}
          initialQuery={roleQuery}
          initialPlace={placeQuery}
          initialCategory={categoryQuery}
          initialWork={workQuery}
          profile={
            <>
              <div className="p-4 border-b border-slate-100">
                <div className="w-11 h-11 rounded-lg overflow-hidden bg-white border border-slate-200 p-1">
                  <CompanyLogo
                    name={companyName}
                    logoUrl={company.logo}
                    website={companyWebsite || undefined}
                    className="w-full h-full rounded-md overflow-hidden bg-white"
                    imageClassName="w-full h-full object-contain"
                    fallbackClassName="text-[10px]"
                  />
                </div>

                <h1 className="mt-3 text-lg font-semibold text-slate-900 tracking-tight">{companyName}</h1>

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {showVerified && (
                    <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-emerald-700">
                      Verified
                    </span>
                  )}
                  <span className="text-[11px] text-slate-500">
                    {jobs.length} live role{jobs.length === 1 ? "" : "s"}
                  </span>
                </div>
                {pay.label ? (
                  <p className="mt-2 text-sm font-semibold tabular-nums text-emerald-700">{pay.label}</p>
                ) : null}

                <div className="mt-3 space-y-1.5 text-sm text-slate-700">
                  {companyLocation && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-500">HQ</span>
                      <span className="text-slate-900">{companyLocation}</span>
                    </div>
                  )}
                  {employeeCount && employeeCount !== "—" && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-500">Size</span>
                      <span className="text-slate-900">{employeeCount}</span>
                    </div>
                  )}
                  {companyWebsite && safeHost(companyWebsite) && !/greenhouse\.io|lever\.co|ashbyhq\.com/i.test(safeHost(companyWebsite)) && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-500">Website</span>
                      <a
                        href={companyWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-indigo-700 hover:underline underline-offset-2"
                      >
                        {safeHost(companyWebsite)}
                      </a>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-col gap-1.5">
                  <a
                    href="#roles"
                    className="inline-flex h-9 items-center justify-center rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
                  >
                    View roles
                  </a>
                  {companyWebsite && !/greenhouse\.io|lever\.co|ashbyhq\.com/i.test(safeHost(companyWebsite)) ? (
                    <a
                      href={companyWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:border-indigo-200 hover:text-indigo-700"
                    >
                      Visit website
                    </a>
                  ) : null}
                  <Link
                    href="/post-a-job"
                    className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:border-indigo-200 hover:text-indigo-700"
                  >
                    Post a job
                  </Link>
                </div>
              </div>

              <div className="px-4 py-3 flex flex-wrap gap-1.5">
                {companyDescription && !companyDescription.toLowerCase().includes("coming soon") ? (
                <a href="#about" className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-indigo-200 hover:text-indigo-700">
                  About
                </a>
                ) : null}
                {stack.length > 0 && (
                  <a href="#stack" className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-indigo-200 hover:text-indigo-700">
                    Stack
                  </a>
                )}
                {benefits.length > 0 && (
                  <a href="#benefits" className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-indigo-200 hover:text-indigo-700">
                    Benefits
                  </a>
                )}
                <a href="#roles" className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-indigo-200 hover:text-indigo-700">
                  Roles
                </a>
              </div>
            </>
          }
          extra={
            <>
            {companyDescription && !companyDescription.toLowerCase().includes("coming soon") ? (
            <section id="about" className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">About</div>
              <h2 className="mt-1 text-base font-semibold text-slate-900">What they do</h2>
              <p className="mt-2 text-sm text-slate-700 leading-relaxed">
                {companyDescription}
              </p>
            </section>
            ) : null}

            {stack.length > 0 && (
              <section id="stack" className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Stack</div>
                <h2 className="mt-1 text-base font-semibold text-slate-900">Tools & keywords seen in roles</h2>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {stack.map((t) => (
                    <span key={t} className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {t}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Derived from published role descriptions. Not guaranteed for every team.
                </p>
              </section>
            )}

            {benefits.length > 0 && (
              <section id="benefits" className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Benefits</div>
                <h2 className="mt-1 text-base font-semibold text-slate-900">Benefits mentioned in roles</h2>
                <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm text-slate-700">
                  {benefits.map((b) => (
                    <li key={b} className="flex items-start gap-1.5">
                      <span className="text-emerald-600 mt-0.5">✓</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            </>
          }
        />
      </div>
    </div>
  );
}
