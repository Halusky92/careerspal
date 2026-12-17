import { Job, PlanType } from "../types";
import { isBoilerplateDescription, isForeignCompanyBlurb } from "./companyBoard";
import { acceptedCompanyWebsite, isAshbyOrgLogo, isWeakCompanyLogo, logoForCompany } from "./companyLogoUrl";

export type SupabaseCompanyRow = {
  name?: string | null;
  slug?: string | null;
  logo_url?: string | null;
  website?: string | null;
  description?: string | null;
  verified?: boolean | null;
} | null;

export type SupabaseJobRow = {
  id: string;
  title: string | null;
  description: string | null;
  location: string | null;
  remote_policy: string | null;
  type: string | null;
  salary: string | null;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string | null;
  posted_at_text: string | null;
  timestamp: number | null;
  published_at?: string | null;
  created_at?: string | null;
  category: string | null;
  apply_url: string | null;
  company_description: string | null;
  company_website: string | null;
  logo_url: string | null;
  tags: unknown;
  tools: unknown;
  benefits: unknown;
  keywords: string | null;
  match_score: number | null;
  is_featured: boolean | null;
  status: string | null;
  plan_type: string | null;
  plan_price: number | null;
  plan_currency: string | null;
  views: number | null;
  matches: number | null;
  stripe_payment_status?: string | null;
  stripe_session_id?: string | null;
  company_id?: string | null;
  origin?: string | null;
  companies?: SupabaseCompanyRow;
};

function toStringArray(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((v) => (v == null ? "" : String(v))).map((s) => s.trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    // Accept either CSV-ish or newline-ish strings from legacy imports.
    return value
      .split(/[\n,;]+/g)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

const companyLabel = (row: SupabaseJobRow) => {
  const joined = String(row.companies?.name || "").trim();
  if (joined) return joined;
  const fallback = String(row.company_description || "").split("\n")[0].trim();
  return fallback.length > 0 && fallback.length <= 80 ? fallback : "";
};

function displayedJobLogo(jobLogo?: string | null, companyLogo?: string | null) {
  const job = (jobLogo || "").trim();
  const company = (companyLogo || "").trim();
  if (isAshbyOrgLogo(company) && (!job || isWeakCompanyLogo(job))) return company;
  if (job && !isWeakCompanyLogo(job)) return job;
  if (company && !isWeakCompanyLogo(company)) return company;
  return job || company;
}

export const mapSupabaseJob = (row: SupabaseJobRow): Job => {
  const company = companyLabel(row);
  const companyWebsite = acceptedCompanyWebsite(company, row.company_website || row.companies?.website, row.companies?.slug) || undefined;
  return {
  id: row.id,
  title: row.title || "",
  company,
  companySlug: row.companies?.slug || undefined,
  companyId: row.company_id || undefined,
  origin: row.origin || undefined,
  logo: logoForCompany(displayedJobLogo(row.logo_url, row.companies?.logo_url), companyWebsite),
  location: row.location || "",
  // Keep conservative: if we don't have a confident type stored, show Unknown rather than guessing.
  type: (row.type as Job["type"]) || "Unknown",
  salary: row.salary || "",
  salaryMin: typeof row.salary_min === "number" ? row.salary_min : null,
  salaryMax: typeof row.salary_max === "number" ? row.salary_max : null,
  salaryCurrency: row.salary_currency || null,
  postedAt: row.posted_at_text && !/^just now$/i.test(row.posted_at_text) ? row.posted_at_text : "",
  category: row.category || "Operations",
  description: row.description || "",
  tags: toStringArray(row.tags),
  tools: toStringArray(row.tools),
  companyVerified: Boolean(row.companies?.verified),
  isFeatured: Boolean(row.is_featured),
  planType: (row.plan_type || undefined) as Job["planType"],
  plan:
    typeof row.plan_price === "number"
      ? { type: (row.plan_type || "Standard") as PlanType, price: row.plan_price }
      : undefined,
  remotePolicy: row.remote_policy || "",
  applyUrl: row.apply_url || "#",
  companyDescription: (() => {
    const own = (row.company_description || "").trim();
    const fromCompany = (row.companies?.description || "").trim();
    const picked = own || fromCompany;
    const name = row.companies?.name || "";
    if (!picked || isBoilerplateDescription(picked) || isForeignCompanyBlurb(picked, name)) return undefined;
    return picked;
  })(),
  benefits: toStringArray(row.benefits),
  matchScore: row.match_score || undefined,
  timestamp: row.timestamp || undefined,
  publishedAt: row.published_at || undefined,
  createdAt: row.created_at || undefined,
  status: row.status || "draft",
  views: row.views || 0,
  matches: row.matches || 0,
  companyWebsite,
  keywords: row.keywords || undefined,
  stripePaymentStatus: row.stripe_payment_status || undefined,
  stripeSessionId: row.stripe_session_id || undefined,
};
};
