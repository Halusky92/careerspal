import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { headers } from "next/headers";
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
import { omitPublicApplyUrl } from "../../../lib/applyAccess";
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
import { viewerTier } from "../../../lib/viewerTier";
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
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const getBaseUrl = () => getCanonicalSiteUrl();

async function fetchPublicJobViaApi(jobId: string): Promise<{ status: number | null; job: Job | null }> {
  try {
    let baseUrl = getBaseUrl();
    try {
      const h = await headers();
      const host = (h.get("x-forwarded-host") || h.get("host") || "").trim();
      const proto = (h.get("x-forwarded-proto") || "https").trim();
      if (host) baseUrl = `${proto}://${host}`;
    } catch {
      // ignore
    }
    // Canonicalize apex -> www for internal fetches (avoids redirect edge-cases).
    if (baseUrl.startsWith("https://careerspal.com")) baseUrl = baseUrl.replace("https://careerspal.com", "https://www.careerspal.com");
    if (baseUrl.startsWith("http://careerspal.com")) baseUrl = baseUrl.replace("http://careerspal.com", "https://www.careerspal.com");
    const res = await fetch(`${baseUrl}/api/jobs/${encodeURIComponent(jobId)}`, {
      cache: "no-store",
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

type ViewerTier = Awaited<ReturnType<typeof viewerTier>>;

const loadJobDetailExtras = cache(async (job: Job, tier: ViewerTier) => {
  const [similarRoles, subscriberCount] = await Promise.all([
    fetchSimilarRoles(job, tier),
    getPublicSubscriberCount(),
  ]);
  return { similarRoles, subscriberCount };
});

async function SimilarRoles({ job, tier }: { job: Job; tier: ViewerTier }) {
  const { similarRoles } = await loadJobDetailExtras(job, tier);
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
  tier,
  alertsHref,
}: {
  job: Job;
  tier: ViewerTier;
  alertsHref: string;
}) {
  const { subscriberCount } = await loadJobDetailExtras(job, tier);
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

async function debugResolveJob(slug: string) {
  const jobId = getJobIdFromSlug(slug);
  const out: Record<string, unknown> = {
    slug,
    jobId,
    hasSupabaseAdmin: Boolean(supabaseAdmin),
  };

  try {
    const h = await headers();
    out.request = {
      host: h.get("host"),
      xfHost: h.get("x-forwarded-host"),
      xfProto: h.get("x-forwarded-proto"),
      xfFor: h.get("x-forwarded-for"),
    };
  } catch {
    // ignore
  }

  if (jobId && supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from("jobs")
      .select("id,status,created_at,published_at")
      .eq("id", jobId)
      .maybeSingle();
    out.supabase = {
      hasData: Boolean(data),
      error: error ? { message: error.message, code: (error as unknown as { code?: string }).code } : null,
      data,
    };
  }

  if (jobId) {
    const siteUrl =
      (process.env.NEXT_PUBLIC_SITE_URL && process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "")) || null;
    const vercelUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null;
    out.env = { siteUrl, vercelUrl };

    try {
      const r = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, {
        cache: "no-store",
        headers: { accept: "application/json" },
      });
      const txt = await r.text();
      out.apiRelative = {
        status: r.status,
        cacheControl: r.headers.get("cache-control"),
        location: r.headers.get("location"),
        bodyStart: txt.slice(0, 240),
      };
    } catch (e) {
      out.apiRelative = { error: String((e as Error)?.message || e) };
    }
  }

  return out;
}

async function fetchSimilarRoles(job: Job, tier: ViewerTier): Promise<Job[]> {
  try {
    return pickSimilarRoles(job, await loadCachedBoardCatalog(), tier);
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const loaded = await loadPublicJob(slug);
  if (loaded.outcome !== "found") {
    return { robots: { index: false, follow: false } };
  }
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

export default async function JobDetailPage({ params, searchParams }: PageProps) {
  const [{ slug }, tier] = await Promise.all([params, viewerTier()]);
  const loaded = await loadPublicJob(slug);
  if (loaded.outcome === "unavailable") throw new JobLookupUnavailableError();
  const job = loaded.outcome === "found" ? loaded.job : null;
  let debug = "";
  let ua = "";
  try {
    const h = await headers();
    debug = (h.get("x-cp-debug") || "").trim();
    ua = (h.get("user-agent") || "").toLowerCase();
  } catch {
    // ignore
  }
  if (!debug) {
    const query = (await searchParams) || {};
    debug =
      typeof query.debug === "string"
        ? query.debug
        : Array.isArray(query.debug)
          ? query.debug[0]
          : "";
  }
  // Last resort for diagnostics: allow debug rendering for our scripted probes.
  if (!debug && ua.includes("cp-debug")) debug = "1";

  if (job && debug !== "1") {
    const canonicalSlug = createJobSlug({ id: job.id, title: job.title || "role" });
    if (slug !== canonicalSlug) permanentRedirect(`/jobs/${canonicalSlug}`);
  }

  if (!job) {
    if (debug === "1") {
      const info = await debugResolveJob(slug);
      return (
        <div className="min-h-screen">
          <div className="max-w-4xl mx-auto px-6 pt-16 pb-24">
            <div className="rounded-[2.75rem] border border-slate-200/60 bg-white shadow-[0_18px_55px_rgba(15,23,42,0.06)] p-10">
              <h1 className="text-2xl font-black text-slate-900">Job resolve debug</h1>
              <p className="mt-2 text-sm text-slate-600 font-medium">
                This view is only shown with <span className="font-mono">?debug=1</span>.
              </p>
              <pre className="mt-6 text-xs leading-relaxed bg-slate-50 border border-slate-200/70 rounded-2xl p-5 overflow-auto">
                {JSON.stringify(info, null, 2)}
              </pre>
              <div className="mt-6">
                <Link
                  href="/jobs"
                  className="inline-flex items-center justify-center px-6 py-3 rounded-2xl bg-teal-600 text-white font-black shadow-xl shadow-teal-100"
                >
                  Back to jobs
                </Link>
              </div>
            </div>
          </div>
        </div>
      );
    }
    notFound();
  }

  const canonicalSlug = createJobSlug({ id: job.id, title: job.title || "role" });
  const canonicalPath = `/jobs/${canonicalSlug}`;
  const canonicalUrl = `${getBaseUrl()}${canonicalPath}`;

  const jobPostingLd = publicJobPostingLd(
    { ...job, description: sanitizeDescription(job.description) || job.description },
    canonicalUrl,
  );
  // JSON-LD uses the Apply URL on the server. The page, RSC payload, and similar cards do not.
  const listing = omitPublicApplyUrl(job);

  const early = isEarlyAccessListing(listing);
  const companySlug = (job.companySlug || "").toString().trim();
  const companyHref = `/companies/${(companySlug && companySlug !== "undefined" && companySlug !== "null"
    ? companySlug
    : createCompanySlug({ name: job.company || "Company" })).trim()}`;
  const companyRolesLabel = await loadCompaniesForTier(tier === "paid" ? "paid" : "guest")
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
      <SignupPromptSeed entry={signupPromptFromJob(listing, canonicalPath)} />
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
                      {isPaidFeaturedListing(listing) ? <FeaturedBadge job={listing} size="md" /> : <NewListingBadge job={listing} />}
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
                        tier={tier}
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
                  tier={tier}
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
              <RoleAlerts job={listing} tier={tier} alertsHref={alertsHref} />
            </Suspense>
          </aside>
        </div>

        <Suspense fallback={null}>
          <SimilarRoles job={listing} tier={tier} />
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
            tier={tier}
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
