import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import BackToBoard from "../../../components/BackToBoard";
import CompanyLogo from "../../../components/CompanyLogo";
import FormattedDescriptionStatic from "../../../components/FormattedDescriptionStatic";
import { extractJobDetailSections } from "../../../lib/sourcing/normalization/description";
import { publicCategoryLabel, resolveCategoryHub } from "../../../lib/categories";
import { createCompanySlug, createJobSlug, getJobIdFromSlug } from "../../../lib/jobs";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { mapSupabaseJob, type SupabaseJobRow } from "../../../lib/supabaseJobs";
import type { Job } from "../../../types";
import { isOnNicheJob } from "../../../lib/nicheScope";
import { formatJobSalary, jobSalaryBands, listingPayIsZero } from "../../../lib/formatSalary";
import { displayJobTitle } from "../../../lib/displayTitle";
import PublicRoleCard from "../../../components/PublicRoleCard";
import { formatShortPostedDate, publicPostedLabel } from "../../../lib/formatPosted";
import { visiblePostingTools } from "../../../lib/postingTools";
import { cardPlaceLabel, inferWorkMode, shownWorkMode } from "../../../lib/workMode";
import { isLiveBoardJob } from "../../../lib/liveBoard";
import { isEarlyAccessListing } from "../../../lib/listingWindow";
import { pickSimilarRoles } from "../../../lib/jobs/nextRole";
import { loadCachedBoardCatalog } from "../../../lib/publicBoardCatalog";
import { omitPublicApplyUrl } from "../../../lib/applyAccess";
import NewListingBadge from "../../../components/NewListingBadge";
import ApplyRoleButton from "../../../components/ApplyRoleButton";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { JOB_REPORT_REASON, jobReportScamHref, jobReportSupportHref } from "../../../lib/jobReport";
import { publicJobPostingLd } from "../../../lib/jobPostingLd";
import { jsonLdScriptHtml } from "../../../lib/jsonLdScript";
import { JobViewTracker } from "../../../components/JobAnalytics";
import CopyPageLink from "../../../components/CopyPageLink";
import FeaturedBadge from "../../../components/FeaturedBadge";
import { isPaidFeaturedListing } from "../../../lib/featuredListing";
import { formatLiveRoleCount, liveRolesForCompany, readableCompanyText } from "../../../lib/companyBoard";
import { jobListingSourceLabel } from "../../../lib/jobListingSource";
import { loadCompaniesForTier } from "../../../lib/companiesBoard";
import PublicSubscriberNote from "../../../components/PublicSubscriberNote";
import SignupPromptSeed from "../../../components/SignupPromptSeed";
import { signupPromptFromJob } from "../../../lib/signupPrompt";
import { getPublicSubscriberCount } from "../../../lib/countAlertSubscribers";
import {
  interpretApiFallback,
  interpretDirectLookup,
  JobLookupUnavailableError,
  lookupErrorFromUnknown,
} from "../../../lib/jobs/publicJobLookup";

export const runtime = "nodejs";
export const revalidate = 300;
export const dynamicParams = true;

/** Empty at build so a missing catalog cannot fail the deploy. New slugs cache on first request. */
export function generateStaticParams() {
  return [];
}

type PageProps = {
  params: Promise<{ slug: string }>;
};

const getBaseUrl = () => getCanonicalSiteUrl();

async function fetchPublicJobViaApi(jobId: string): Promise<{ status: number | null; job: Job | null }> {
  try {
    let baseUrl = getBaseUrl();
    // Canonicalize apex -> www for internal fetches (avoids redirect edge-cases).
    if (baseUrl.startsWith("https://careerspal.com")) baseUrl = baseUrl.replace("https://careerspal.com", "https://www.careerspal.com");
    if (baseUrl.startsWith("http://careerspal.com")) baseUrl = baseUrl.replace("http://careerspal.com", "https://www.careerspal.com");
    const res = await fetch(`${baseUrl}/api/jobs/${encodeURIComponent(jobId)}`, {
      headers: { accept: "application/json" },
      redirect: "follow",
    });
    if (!res.ok) return { status: res.status, job: null };
    const json = (await res.json()) as { job?: Job };
    return { status: res.status, job: json.job || null };
  } catch {
    return { status: null, job: null };
  }
}

const plainText = (value: string) =>
  value
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const sanitizeDescription = (value?: string | null) => {
  if (!value) return "";
  const lines = value.split("\n");
  const cleaned = lines.filter((line) => {
    const trimmed = line.trim().toLowerCase();
    if (!trimmed) return true;
    if (trimmed.startsWith("import-") || trimmed.startsWith("import/")) return false;
    if (trimmed.includes("import-") && !trimmed.includes(" ")) return false;
    return true;
  });
  return cleaned.join("\n").trim();
};

const makeDescription = (job: Job) => {
  const bits: string[] = [];
  if (job.salary) bits.push(`Salary: ${formatJobSalary(job)}.`);
  if (job.location) bits.push(`Location: ${job.location}.`);
  const mode = inferWorkMode(job);
  if (mode) bits.push(`Work mode: ${mode}.`);
  const category = publicCategoryLabel(job);
  if (category) bits.push(`Category: ${category}.`);
  const base = bits.join(" ");
  const desc = plainText(sanitizeDescription(job.description) || "");
  const clipped = desc.length > 240 ? `${desc.slice(0, 240).trim()}…` : desc;
  return [base, clipped].filter(Boolean).join(" ").trim();
};

async function fetchPublishedJobBySlug(slug: string): Promise<
  { outcome: "found"; job: Job } | { outcome: "missing" } | { outcome: "unavailable" }
> {
  const jobId = getJobIdFromSlug(slug);
  let row: Job | null = null;
  let error: { code?: string | null; message?: string | null } | null = null;

  if (jobId && supabaseAdmin) {
    try {
      const result = await supabaseAdmin
        .from("jobs")
        .select(
          "id,title,description,location,remote_policy,type,salary,salary_min,salary_max,salary_currency,posted_at_text,timestamp,published_at,created_at,category,apply_url,company_description,company_website,logo_url,tags,tools,benefits,keywords,match_score,is_featured,status,plan_type,plan_price,plan_currency,origin,views,matches,companies(name,slug,logo_url,website,description,verified)",
        )
        .eq("id", jobId)
        .single();
      error = result.error ? lookupErrorFromUnknown(result.error) : null;
      if (result.data && !result.error) row = mapSupabaseJob(result.data as SupabaseJobRow);
    } catch (caught) {
      error = lookupErrorFromUnknown(caught);
    }
  }

  const direct = interpretDirectLookup({
    jobId,
    configured: Boolean(jobId && supabaseAdmin),
    row,
    error,
    isPublic: Boolean(row && row.status === "published" && isOnNicheJob(row) && !listingPayIsZero(row)),
  });
  if (direct.outcome === "found") return direct;
  if (direct.outcome === "missing") return { outcome: "missing" };
  if (!jobId) return { outcome: "missing" };

  const api = await fetchPublicJobViaApi(jobId);
  const fallback = interpretApiFallback({
    reason: direct.reason,
    status: api.status,
    job: api.job,
    isPublic: Boolean(api.job && api.job.status === "published" && isOnNicheJob(api.job) && !listingPayIsZero(api.job)),
  });
  if (fallback.outcome === "found") return fallback;
  if (fallback.outcome === "missing") return { outcome: "missing" };
  return { outcome: "unavailable" };
}

const loadPublicJob = cache(fetchPublishedJobBySlug);

const jobApplyButtonClass =
  "inline-flex w-full items-center justify-center rounded-xl bg-[#0F766E] px-6 py-3.5 text-sm font-medium text-white hover:bg-[#0D9488]";
const jobApplyStickyClass =
  "inline-flex h-11 items-center justify-center whitespace-nowrap rounded-xl bg-[#0F766E] px-5 text-sm font-medium text-white hover:bg-[#0D9488]";

const loadJobDetailExtras = cache(async (job: Job) => {
  const [similarRoles, subscriberCount] = await Promise.all([
    fetchSimilarRoles(job),
    getPublicSubscriberCount(),
  ]);
  return { similarRoles, subscriberCount };
});

async function SimilarRoles({ job }: { job: Job }) {
  const { similarRoles } = await loadJobDetailExtras(job);
  const roles = similarRoles.filter((role) => role.id !== job.id);
  if (roles.length === 0) return null;
  return (
    <section className="cp-dark-board mt-4" aria-label="Similar roles">
      <h2 className="text-sm font-semibold text-white">Similar roles</h2>
      <div className="mt-3 flex flex-nowrap items-start gap-3 overflow-x-auto">
        {roles.slice(0, 3).map((role) => (
          <div key={role.id} className="w-[calc((100%-1.5rem)/3)] min-w-[16rem] shrink-0">
            <PublicRoleCard
              job={role}
              tight
              href={`/jobs/${createJobSlug({ id: role.id, title: role.title || "role" })}`}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

async function RoleAlerts({
  job,
  alertsHref,
}: {
  job: Job;
  alertsHref: string;
}) {
  const { subscriberCount } = await loadJobDetailExtras(job);
  return (
    <section className="rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33]">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">Job alerts</div>
      <h2 className="mt-1 text-base font-semibold text-[#231F33]">Email similar roles</h2>
      <p className="mt-2 text-sm leading-5 text-[#5F5A6B]">
        Once a week, on Tuesday, for the category, salary floor, and stored tools you choose, after a role is public. Premium sends instant matches from saved filters, and those stop when the membership ends.
      </p>
      <PublicSubscriberNote count={subscriberCount} className="mt-2 text-sm font-medium text-[#5F5A6B]" />
      <Link
        href={alertsHref}
        className="mt-3 inline-flex h-9 items-center justify-center rounded-lg bg-[#0F766E] px-3 text-sm font-medium text-white hover:bg-[#0D9488]"
      >
        Get alerts →
      </Link>
    </section>
  );
}

function publishedActivityLabel(job: Job): string | null {
  if (job.publishedAt) {
    const ms = Date.parse(job.publishedAt);
    if (Number.isFinite(ms)) {
      const label = formatShortPostedDate(ms);
      if (label) return label;
    }
  }
  if (typeof job.timestamp === "number" && Number.isFinite(job.timestamp)) {
    const label = formatShortPostedDate(job.timestamp);
    if (label) return label;
  }
  return publicPostedLabel(job.timestamp, job.postedAt) || null;
}

async function fetchSimilarRoles(job: Job): Promise<Job[]> {
  try {
    return pickSimilarRoles(job, await loadCachedBoardCatalog(), "guest");
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const loaded = await loadPublicJob(slug);
  if (loaded.outcome === "unavailable") {
    return { robots: { index: false, follow: false } };
  }
  if (loaded.outcome !== "found") notFound();
  const job = loaded.job;

  const baseUrl = getBaseUrl();
  const canonicalPath = `/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`;
  const canonicalUrl = `${baseUrl}${canonicalPath}`;

  const shownTitle = displayJobTitle(job.title);
  const title = `${shownTitle} at ${job.company} — ${formatJobSalary(job)} | CareersPal`;
  const description = makeDescription(job) || `${shownTitle} at ${job.company}.`;

  const imageUrl = job.logo ? (job.logo.startsWith("http") ? job.logo : `${baseUrl}${job.logo}`) : undefined;

  const live = isLiveBoardJob(job);
  const publicTitle = title;
  const publicDescription = description;
  return {
    title: publicTitle,
    description: publicDescription,
    alternates: { canonical: canonicalUrl },
    robots: !live ? { index: false, follow: true } : undefined,
    openGraph: {
      title: publicTitle,
      description: publicDescription,
      url: canonicalUrl,
      type: "article",
      images: imageUrl ? [{ url: imageUrl }] : undefined,
    },
    twitter: {
      card: imageUrl ? "summary_large_image" : "summary",
      title: publicTitle,
      description: publicDescription,
      images: imageUrl ? [imageUrl] : undefined,
    },
  };
}

export default async function JobDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const loaded = await loadPublicJob(slug);
  if (loaded.outcome === "unavailable") throw new JobLookupUnavailableError();
  const loadedJob = loaded.outcome === "found" ? loaded.job : null;

  if (loadedJob) {
    const canonicalSlug = createJobSlug({ id: loadedJob.id, title: loadedJob.title || "role" });
    if (slug !== canonicalSlug) permanentRedirect(`/jobs/${canonicalSlug}`);
  }

  if (!loadedJob) {
    notFound();
  }

  const canonicalSlug = createJobSlug({ id: loadedJob.id, title: loadedJob.title || "role" });
  const canonicalPath = `/jobs/${canonicalSlug}`;
  const canonicalUrl = `${getBaseUrl()}${canonicalPath}`;

  const jobPostingLd = publicJobPostingLd(
    { ...loadedJob, description: sanitizeDescription(loadedJob.description) || loadedJob.description },
    canonicalUrl,
  );
  const job = omitPublicApplyUrl(loadedJob);

  const early = isEarlyAccessListing(job);
  const companySlug = (job.companySlug || "").toString().trim();
  const companyHref = `/companies/${(companySlug && companySlug !== "undefined" && companySlug !== "null"
    ? companySlug
    : createCompanySlug({ name: job.company || "Company" })).trim()}`;
  const companyRolesLabel = await loadCompaniesForTier("guest")
    .then((companies) => formatLiveRoleCount(liveRolesForCompany(companies, job)))
    .catch(() => null);

  const stack = visiblePostingTools(job.tools, job.description || "");
  const benefits = (job.benefits || []).filter(Boolean).slice(0, 12);
  const workMode = shownWorkMode(job);
  const locationLabel = cardPlaceLabel(job);
  const categoryLabel = publicCategoryLabel(job);
  const displayType = job.type && job.type !== "Unknown" ? job.type : null;
  const postedLabel = publicPostedLabel(job.timestamp, job.postedAt);
  const roleSections = extractJobDetailSections(sanitizeDescription(job.description) || "");
  const alertHub = resolveCategoryHub(job);
  const alertsHref = alertHub ? `/alerts?category=${encodeURIComponent(alertHub.slug)}` : "/alerts";
  const listingReport = {
    jobId: job.id,
    jobUrl: `${getCanonicalSiteUrl()}/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`,
    company: job.company || "",
    reason: JOB_REPORT_REASON,
  };
  const salaryBands = jobSalaryBands(job);
  const salarySummary = formatJobSalary(job);
  const companyBlurb = readableCompanyText(job.companyDescription || "");
  const sourceLabel = jobListingSourceLabel(job.origin);
  const publishedLabel = publishedActivityLabel(job);
  const listingSurface = [
    "overflow-hidden rounded-xl border",
    isPaidFeaturedListing(job)
      ? job.planType === "Elite Managed"
        ? "border-[#E5D69E] bg-[#E9E5F0]"
        : "border-[#D5CDE3] bg-[#F1EEF7]"
      : early
        ? "border-[#E5D69E] bg-[#E9E5F0]"
        : "border-[#D5CDE3] bg-[#E9E5F0]",
  ].join(" ");

  return (
    <div className="min-h-dvh bg-[#282241] pb-8 max-lg:pb-28">
      <SignupPromptSeed entry={signupPromptFromJob(job, canonicalPath)} />
      <div>
      <JobViewTracker jobId={job.id} />
      {jobPostingLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScriptHtml(jobPostingLd) }} />
      ) : null}

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
        <div className="flex items-center justify-between gap-3">
          <BackToBoard
            jobId={job.id}
            className="inline-flex items-center gap-2 text-sm font-bold text-white/80 hover:text-white"
          >
            <span aria-hidden="true">←</span> Back to jobs
          </BackToBoard>
          <Link
            href={`/jobs?jobId=${encodeURIComponent(job.id)}`}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D5CDE3] bg-[#F8F7FC] px-3 py-1.5 text-xs font-medium text-[#231F33] hover:bg-[#F1EEF7]"
          >
            View on board →
          </Link>
        </div>

        <div className="mt-3 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(16rem,3fr)]">
          <div className="min-w-0 space-y-4">
            <div className={listingSurface}>
              <div className="border-b border-[#D5CDE3] p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-start gap-5">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 flex-shrink-0 overflow-hidden rounded-2xl border border-[#D5CDE3] bg-white p-1">
                    <CompanyLogo
                      name={job.company}
                      logoUrl={job.logo}
                      website={job.companyWebsite}
                      className="w-full h-full rounded-xl overflow-hidden bg-white"
                      imageClassName="w-full h-full object-contain"
                      fallbackClassName="text-[10px]"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {categoryLabel && (
                        <span className="inline-flex items-center rounded-full border border-[#D5CDE3] bg-[#F8F7FC] px-2.5 py-1 text-xs font-medium text-[#231F33]">
                          {categoryLabel}
                        </span>
                      )}
                      {displayType && (
                        <span className="inline-flex items-center rounded-full border border-[#D5CDE3] bg-[#F8F7FC] px-2.5 py-1 text-xs font-medium text-[#5F5A6B]">
                          {displayType}
                        </span>
                      )}
                      {workMode ? (
                        <span className="inline-flex items-center rounded-full border border-[#D5CDE3] bg-[#F8F7FC] px-2.5 py-1 text-xs font-medium text-[#0F766E]">
                          {workMode}
                        </span>
                      ) : null}
                      {locationLabel && (
                        <span className="inline-flex items-center rounded-full border border-[#D5CDE3] bg-[#F8F7FC] px-2.5 py-1 text-xs font-medium text-[#5F5A6B]">
                          {locationLabel}
                        </span>
                      )}
                      {postedLabel ? (
                        <span className="inline-flex items-center rounded-full border border-[#D5CDE3] bg-[#F8F7FC] px-2.5 py-1 text-xs font-medium text-[#5F5A6B]">
                          Posted {postedLabel}
                        </span>
                      ) : null}
                      {isPaidFeaturedListing(job) ? <FeaturedBadge job={job} size="md" /> : <NewListingBadge job={job} />}
                    </div>

                    <h1 className="mt-4 text-3xl font-black leading-tight tracking-tight text-[#231F33] sm:text-4xl">
                      {displayJobTitle(job.title)}
                    </h1>
                    <Link
                      href={companyHref}
                      className="mt-2 inline-flex text-sm font-semibold text-[#0F766E] underline-offset-2 hover:text-[#0D9488] hover:underline sm:text-base"
                    >
                      {job.company}
                    </Link>

                    <div className="mt-4 rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] px-4 py-3">
                      {salaryBands.length > 1 ? (
                        <ul className="space-y-1.5">
                          {salaryBands.map((band) => (
                            <li key={`${band.location}-${band.pay}`} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                              <span className="text-sm font-medium text-[#5F5A6B]">{band.location}</span>
                              <span className="text-lg font-semibold tracking-tight text-[#0F766E] sm:text-xl">{band.pay}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xl font-semibold tracking-tight text-[#0F766E] sm:text-2xl">{salarySummary}</p>
                      )}
                    </div>

                    <div className="mt-5 flex flex-col sm:flex-row gap-3">
                      <ApplyRoleButton
                        jobId={job.id}
                        note={false}
                        wrapClassName="inline-flex min-w-0 flex-1"
                        className={jobApplyButtonClass}
                      >
                        Apply now
                      </ApplyRoleButton>
                      <CopyPageLink className="inline-flex flex-1 items-center justify-center rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] px-6 py-3.5 text-sm font-medium text-[#231F33] hover:bg-[#F1EEF7]" />
                    </div>

                    <p className="mt-4 text-xs font-medium text-[#5F5A6B]">
                      Always verify role details on the official application page.
                    </p>
                    <p className="mt-2 text-xs font-medium text-[#5F5A6B]">
                      <Link href={jobReportSupportHref(listingReport)} className="font-semibold text-[#0F766E] hover:underline">
                        Report this listing
                      </Link>
                      {" · "}
                      <Link href={jobReportScamHref(listingReport)} className="font-semibold text-[#0F766E] hover:underline">
                        Scam alert
                      </Link>
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4 sm:p-6 space-y-5">
                {roleSections.map((section) => (
                  <section key={section.heading}>
                    <h2 className="cp-job-desc-heading">{section.heading}</h2>
                    <div className="mt-3">
                      <FormattedDescriptionStatic text={section.body} />
                    </div>
                  </section>
                ))}

                {stack.length > 0 && (
                  <section>
                    <h2 className="text-sm font-semibold text-[#231F33]">Tool stack</h2>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {stack.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center rounded-full border border-[#D5CDE3] bg-[#F8F7FC] px-2.5 py-1 text-xs font-medium text-[#231F33]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </section>
                )}

                {benefits.length > 0 && (
                  <section>
                    <h2 className="text-sm font-semibold text-[#231F33]">Benefits</h2>
                    <ul className="mt-3 grid grid-cols-1 gap-2 font-medium text-[#231F33] sm:grid-cols-2">
                      {benefits.map((b) => (
                        <li key={b} className="flex items-start gap-2">
                          <span className="mt-0.5 font-black text-[#0F766E]">✓</span>
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <ApplyRoleButton
                  jobId={job.id}
                  note={false}
                  wrapClassName="inline-flex min-w-0 sm:max-w-xs"
                  className={jobApplyButtonClass}
                >
                  Apply now
                </ApplyRoleButton>
              </div>
            </div>
          </div>

          <aside className="min-w-0 space-y-3 lg:sticky lg:top-20">
            <section className="rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33]">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">About the company</div>
              <div className="mt-3 flex items-start gap-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#D5CDE3] bg-white">
                  <CompanyLogo
                    name={job.company}
                    logoUrl={job.logo}
                    website={job.companyWebsite}
                    className="h-full w-full overflow-hidden bg-white"
                    imageClassName="h-full w-full object-contain bg-white"
                    fallbackClassName="text-[10px]"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link href={companyHref} className="truncate text-sm font-semibold text-[#231F33] hover:text-[#0F766E] hover:underline">
                      {job.company}
                    </Link>
                    {job.companyVerified ? (
                      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-emerald-800">
                        Verified
                      </span>
                    ) : null}
                  </div>
                  {companyRolesLabel ? <p className="mt-0.5 text-[12px] text-[#5F5A6B]">{companyRolesLabel}</p> : null}
                </div>
              </div>
              {companyBlurb ? <p className="mt-3 text-sm leading-5 text-[#5F5A6B]">{companyBlurb}</p> : null}
              <Link
                href={companyHref}
                className="mt-3 inline-flex text-sm font-medium text-[#0F766E] hover:underline"
              >
                View company profile
              </Link>
            </section>

            {publishedLabel || sourceLabel ? (
              <section className="rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33]">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">Job activity</div>
                <dl className="mt-3 space-y-2 text-sm">
                  {publishedLabel ? (
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-[#5F5A6B]">Published</dt>
                      <dd className="font-medium text-[#231F33]">{publishedLabel}</dd>
                    </div>
                  ) : null}
                  {sourceLabel ? (
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-[#5F5A6B]">Source</dt>
                      <dd className="font-medium text-[#231F33]">{sourceLabel}</dd>
                    </div>
                  ) : null}
                </dl>
              </section>
            ) : null}

            <Suspense fallback={null}>
              <RoleAlerts job={job} alertsHref={alertsHref} />
            </Suspense>
          </aside>
        </div>

        <Suspense fallback={null}>
          <SimilarRoles job={job} />
        </Suspense>
      </div>

      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#D5CDE3] bg-[#F1EEF7] lg:hidden">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs text-[#5F5A6B]">{job.company}</div>
            <div className="truncate text-sm font-semibold text-[#231F33]">{displayJobTitle(job.title)}</div>
          </div>
          <ApplyRoleButton
            jobId={job.id}
            note={false}
            wrapClassName="inline-flex"
            className={jobApplyStickyClass}
          >
            Apply now
          </ApplyRoleButton>
        </div>
      </div>
    </div>
  );
}
