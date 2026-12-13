import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import CompanyLogo from "../../../components/CompanyLogo";
import { createCompanySlug } from "../../../lib/jobs";
import type { Company } from "../../../types";
import { isOnNicheJob } from "../../../lib/nicheScope";
import { companySalarySpan, formatLiveRoleCount, isBoilerplateDescription, readableCompanyText, type BoardCompany } from "../../../lib/companyBoard";
import { loadCompaniesForTier } from "../../../lib/companiesBoard";
import { loadPublicCompanyBySlug } from "../../../lib/publicCompany";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { toPublicJobCard, withoutHiddenStatuses } from "../../../lib/publicListPreview";
import { listingsForViewer } from "../../../lib/listingWindow";
import { viewerTier } from "../../../lib/viewerTier";
import CompanyRoleBoard from "../../../components/CompanyRoleBoard";
import { getCategoryHub, publicCategoryLabel, type CategorySlug } from "../../../lib/categories";
import { longerPublicCardClass } from "../../../lib/longerPublicCard";
import { pickRelatedCompanies } from "../../../lib/relatedCompanies";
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
    const desc = readableCompanyText(result.company.description || "");
    const description = !desc || isBoilerplateDescription(desc) ? `Live Ops and Systems roles from ${companyName} on CareersPal.` : desc.slice(0, 240);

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
  const tier = await viewerTier();
  const jobs = listingsForViewer(withoutHiddenStatuses(rawJobs.filter((job) => isOnNicheJob(job))), tier);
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
  const companyDescriptionRaw = readableCompanyText((company.longDescription || company.description) || "");
  const companyDescription = isBoilerplateDescription(companyDescriptionRaw) ? "" : companyDescriptionRaw;
  const companyLocation = (company.headquarters || "").trim();
  const employeeCount = (company.employeeCount || "").trim();
  const showVerified = Boolean(company.verified);

  const stack = Array.from(
    new Set(
      jobs
        .flatMap((j) => (j.tools && j.tools.length > 0 ? j.tools : j.tags || []))
        .map((v) => readableCompanyText((v || "").toString()))
        .filter(Boolean),
    ),
  ).slice(0, 18);

  const benefits = Array.from(
    new Set(
      jobs
        .flatMap((j) => (j.benefits || []) as string[])
        .map((v) => readableCompanyText((v || "").toString()))
        .filter(Boolean),
    ),
  ).slice(0, 18);

  let relatedCompanies: { hub: CategorySlug | null; companies: BoardCompany[] } = {
    hub: null,
    companies: [],
  };
  try {
    const hiring = await loadCompaniesForTier(tier === "paid" ? "paid" : "guest");
    relatedCompanies = pickRelatedCompanies({ slug, name: company.name }, jobs, hiring);
  } catch (error) {
    console.error("[companies/[slug]] related_failed", { slug, error: (error as Error)?.message || String(error) });
  }
  const relatedHubLabel = relatedCompanies.hub ? getCategoryHub(relatedCompanies.hub)?.label || null : null;

  return (
    <div className="bg-[#f4f6f8] pb-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
        <Link href="/companies" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-teal-800">
          <span aria-hidden="true">←</span> All companies
        </Link>

        <header className={`mt-3 flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5 ${longerPublicCardClass}`}>
          <div className="h-32 w-32 shrink-0 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-[0_8px_20px_rgba(42,35,68,0.06)]">
            <CompanyLogo
              name={companyName}
              logoUrl={company.logo}
              website={companyWebsite || undefined}
              className="h-full w-full overflow-hidden rounded-xl bg-white"
              imageClassName="h-full w-full object-contain"
              fallbackClassName="text-lg"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-950">{companyName}</h1>
              {showVerified ? (
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-emerald-700">
                  Verified
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {jobs.length} live {jobs.length === 1 ? "role" : "roles"}
              {pay.label ? <span className="text-slate-400"> · </span> : null}
              {pay.label ? <span className="font-semibold tabular-nums text-emerald-700">{pay.label}</span> : null}
            </p>
            {(companyLocation || (employeeCount && employeeCount !== "—")) ? (
              <p className="mt-1 text-sm text-slate-500">
                {[companyLocation ? `HQ ${companyLocation}` : "", employeeCount && employeeCount !== "—" ? employeeCount : ""].filter(Boolean).join(" · ")}
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <a href="#roles" className="inline-flex h-9 items-center justify-center rounded-lg bg-teal-600 px-3.5 text-sm font-medium text-white hover:bg-teal-700">
                View roles
              </a>
              {companyWebsite && safeHost(companyWebsite) && !/greenhouse\.io|lever\.co|ashbyhq\.com|smartrecruiters\.com|workable\.com/i.test(safeHost(companyWebsite)) ? (
                <a
                  href={companyWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-800 hover:border-teal-600 hover:text-teal-800"
                >
                  Company website
                </a>
              ) : null}
            </div>
          </div>
        </header>

        <CompanyRoleBoard
          roles={roleCards}
          companyName={companyName}
          initialQuery={roleQuery}
          initialPlace={placeQuery}
          initialCategory={categoryQuery}
          initialWork={workQuery}
          profile={null}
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
              <section id="stack" className={`rounded-xl border p-4 sm:p-5 ${longerPublicCardClass}`}>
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
                <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {benefits.map((b) => (
                    <li key={b} className="rounded-lg border border-slate-200 bg-[#f8faf9] px-3 py-2 text-sm text-slate-700">
                      {b}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            </>
          }
        />

        {relatedCompanies.companies.length > 0 ? (
          <section className="mt-4" aria-label="You might also be interested">
            <h2 className="text-sm font-semibold text-slate-900">You might also be interested</h2>
            {relatedHubLabel ? (
              <p className="mt-1 text-sm text-slate-600">Other companies hiring in {relatedHubLabel}.</p>
            ) : null}
            <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {relatedCompanies.companies.map((item) => {
                const roles = formatLiveRoleCount(item.liveRoles);
                return (
                  <li key={item.slug}>
                    <Link
                      href={`/companies/${item.slug}`}
                      className={`flex h-full items-center gap-3 rounded-xl border p-3.5 transition-colors hover:border-teal-600 ${longerPublicCardClass}`}
                    >
                      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white p-0.5">
                        <CompanyLogo
                          name={item.name}
                          logoUrl={item.logoUrl}
                          website={item.website || undefined}
                          className="h-full w-full overflow-hidden rounded-md bg-white"
                          imageClassName="h-full w-full object-contain"
                          fallbackClassName="text-[10px]"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <div className="truncate text-sm font-semibold text-slate-900">{item.name}</div>
                          {item.verified ? (
                            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-emerald-700">
                              Verified
                            </span>
                          ) : null}
                        </div>
                        {roles ? <div className="mt-0.5 text-[12px] text-slate-500">{roles}</div> : null}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
