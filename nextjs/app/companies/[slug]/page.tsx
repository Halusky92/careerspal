import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import CompanyLogo from "../../../components/CompanyLogo";
import SaveCompanyButton from "../../../components/SaveCompanyButton";
import { createCompanySlug } from "../../../lib/jobs";
import type { Company } from "../../../types";
import { isOnNicheJob } from "../../../lib/nicheScope";
import { formatLiveRoleCount, isBoilerplateDescription, readableCompanyText, type BoardCompany } from "../../../lib/companyBoard";
import { loadCompaniesForTier } from "../../../lib/companiesBoard";
import { loadPublicCompanyBySlug } from "../../../lib/publicCompany";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { withoutHiddenStatuses } from "../../../lib/publicListPreview";
import { listingsForViewer } from "../../../lib/listingWindow";
import { viewerTier } from "../../../lib/viewerTier";
import CompanyRoleBoard from "../../../components/CompanyRoleBoard";
import CompanyAlertCard from "../../../components/CompanyAlertCard";
import { getCategoryHub, type CategorySlug } from "../../../lib/categories";
import { pickRelatedCompanies } from "../../../lib/relatedCompanies";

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
      <div className="bg-[#282241] pb-8">
        <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
          <div className="rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-6 text-center text-[#231F33]">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">Company</div>
            <h1 className="mt-2 text-xl font-semibold text-[#231F33]">This page is temporarily unavailable</h1>
            <p className="mt-2 text-sm text-[#5F5A6B]">
              Please try again in a moment. You can still browse roles on the job board.
            </p>
            <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
              <Link
                href="/jobs"
                className="inline-flex h-9 items-center justify-center rounded-lg bg-[#0F766E] px-4 text-sm font-medium text-white hover:bg-[#0D9488]"
              >
                Browse jobs
              </Link>
              <Link
                href={`/companies/${slug}`}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-[#D5CDE3] bg-[#F1EEF7] px-4 text-sm font-medium text-[#231F33] hover:border-[#0F766E]"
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
  const companyName = company.name || "Company";
  const companyWebsite = (company.website || "").trim();
  const companyDescriptionRaw = readableCompanyText((company.longDescription || company.description) || "");
  const companyDescription = isBoilerplateDescription(companyDescriptionRaw) ? "" : companyDescriptionRaw;
  const companyLocation = (company.headquarters || "").trim();
  const employeeCount = (company.employeeCount || "").trim();
  const showVerified = Boolean(company.verified);
  const liveRolesLabel = formatLiveRoleCount(jobs.length) ?? "0 live roles";
  const companyFacts = [
    companyLocation ? `HQ ${companyLocation}` : "",
    employeeCount && employeeCount !== "—" ? employeeCount : "",
  ].filter(Boolean);
  const websiteHost = safeHost(companyWebsite);
  const showWebsite = Boolean(
    websiteHost && !/greenhouse\.io|lever\.co|ashbyhq\.com|smartrecruiters\.com|workable\.com/i.test(websiteHost),
  );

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
    <div className="bg-[#282241] pb-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
        <Link href="/companies" className="inline-flex items-center gap-1.5 text-xs font-medium text-white/70 hover:text-white">
          <span aria-hidden="true">←</span> All companies
        </Link>

        <header className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] px-3 py-3 text-[#231F33] sm:gap-4 sm:px-4 sm:py-3.5">
          <CompanyLogo
            name={companyName}
            logoUrl={company.logo}
            website={companyWebsite || undefined}
            className="flex h-12 w-fit max-w-[7.5rem] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#D5CDE3] bg-white p-1.5 sm:h-14 sm:max-w-[8.5rem]"
            imageClassName="h-9 w-auto max-h-full max-w-full object-contain sm:h-11"
            fallbackClassName="!h-9 !w-9 rounded-md text-sm sm:!h-11 sm:!w-11 sm:text-base"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="text-2xl font-semibold tracking-tight text-[#231F33] sm:text-3xl">{companyName}</h1>
              <p className="text-base font-semibold text-[#0F766E] sm:text-lg">{liveRolesLabel}</p>
              {showVerified ? (
                <span className="inline-flex shrink-0 items-center rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                  Verified
                </span>
              ) : null}
            </div>
            {companyFacts.length > 0 ? (
              <p className="mt-1 text-sm leading-5 text-[#5F5A6B]">{companyFacts.join(" · ")}</p>
            ) : null}
            {showWebsite ? (
              <a
                href={companyWebsite}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex text-sm font-medium text-[#0F766E] hover:underline"
              >
                {websiteHost}
              </a>
            ) : null}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2 self-center rounded-lg border border-[#D5CDE3] bg-[#F1EEF7] px-2.5 py-1.5">
            <SaveCompanyButton slug={slug} name={companyName} />
            <span className="text-sm font-medium text-[#231F33]">Save company</span>
          </div>
        </header>

        <CompanyRoleBoard
          jobs={jobs}
          companyName={companyName}
          initialQuery={roleQuery}
          initialPlace={placeQuery}
          initialCategory={categoryQuery}
          initialWork={workQuery}
          profile={null}
          sidebar={
            <>
            <CompanyAlertCard slug={slug} name={companyName} />

            {companyDescription && !companyDescription.toLowerCase().includes("coming soon") ? (
            <section id="about" className="rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33]">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">About</div>
              <h2 className="mt-1 text-base font-semibold text-[#231F33]">What they do</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5F5A6B]">
                {companyDescription}
              </p>
            </section>
            ) : null}

            {stack.length > 0 && (
              <section id="stack" className="rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33]">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">Stack</div>
                <h2 className="mt-1 text-base font-semibold text-[#231F33]">Tools and keywords seen in roles</h2>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {stack.map((t) => (
                    <span key={t} className="inline-flex items-center rounded-full border border-[#D5CDE3] bg-[#F1EEF7] px-2 py-0.5 text-[11px] font-medium text-[#5F5A6B]">
                      {t}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-xs text-[#5F5A6B]">
                  Derived from published role descriptions. Not guaranteed for every team.
                </p>
              </section>
            )}

            {benefits.length > 0 && (
              <section id="benefits" className="rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33]">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">Benefits</div>
                <h2 className="mt-1 text-base font-semibold text-[#231F33]">Benefits mentioned in roles</h2>
                <ul className="mt-3 grid grid-cols-1 gap-2">
                  {benefits.map((b) => (
                    <li key={b} className="rounded-lg border border-[#D5CDE3] bg-[#F1EEF7] px-3 py-2 text-sm text-[#231F33]">
                      {b}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {relatedCompanies.companies.length > 0 ? (
              <section aria-label="You might also be interested">
                <h2 className="text-sm font-semibold text-white">You might also be interested</h2>
                {relatedHubLabel ? (
                  <p className="mt-1 text-sm text-white/75">Other companies hiring in {relatedHubLabel}.</p>
                ) : null}
                <ul className="mt-3 grid grid-cols-1 gap-2">
                  {relatedCompanies.companies.map((item) => {
                    const roles = formatLiveRoleCount(item.liveRoles);
                    return (
                      <li key={item.slug} className="flex h-full items-center gap-2 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] px-3 py-2.5 text-[#231F33] shadow-[0_2px_8px_rgba(35,31,51,0.06)]">
                        <Link
                          href={`/companies/${item.slug}`}
                          className="flex min-w-0 flex-1 items-center gap-3 transition hover:opacity-90"
                        >
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-[#D5CDE3] bg-white">
                            <CompanyLogo
                              name={item.name}
                              logoUrl={item.logoUrl}
                              website={item.website || undefined}
                              className="h-full w-full overflow-hidden bg-white"
                              imageClassName="h-full w-full object-contain bg-white"
                              fallbackClassName="text-[10px]"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <div className="truncate text-sm font-semibold text-[#231F33]">{item.name}</div>
                              {item.verified ? (
                                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-emerald-800">
                                  Verified
                                </span>
                              ) : null}
                            </div>
                            {roles ? <div className="mt-0.5 text-[12px] text-[#5F5A6B]">{roles}</div> : null}
                          </div>
                        </Link>
                        <SaveCompanyButton slug={item.slug} name={item.name} className="shrink-0" />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}
            </>
          }
        />
      </div>
    </div>
  );
}
