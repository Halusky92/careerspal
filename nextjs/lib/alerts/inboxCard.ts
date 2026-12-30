import { omitPublicApplyUrl } from "../applyAccess";
import { mapSupabaseJob, type SupabaseJobRow } from "../supabaseJobs";
import type { Job } from "../../types";
import type { AlertMatchJob } from "../headerBell";

type CompanyJoin = {
  name?: string | null;
  slug?: string | null;
  logo_url?: string | null;
  website?: string | null;
  verified?: boolean | null;
};

export type InboxJobRow = AlertMatchJob & {
  type?: string | null;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string | null;
  posted_at_text?: string | null;
  apply_url?: string | null;
  company_website?: string | null;
  logo_url?: string | null;
  companies?: CompanyJoin | CompanyJoin[] | null;
};

function oneCompany(row: InboxJobRow): CompanyJoin | null {
  const companies = row.companies;
  return Array.isArray(companies) ? companies[0] || null : companies || null;
}

/** Card fields for roles that already matched. Non-Premium accounts do not receive the Apply URL. */
export function inboxCard(row: InboxJobRow, paid: boolean): Job {
  const company = oneCompany(row);
  const card = mapSupabaseJob({
    id: row.id,
    title: row.title || "",
    description: "",
    location: row.location || "",
    remote_policy: row.remote_policy || "",
    type: row.type || null,
    salary: row.salary || "",
    salary_min: row.salary_min ?? null,
    salary_max: row.salary_max ?? null,
    salary_currency: row.salary_currency ?? null,
    posted_at_text: row.posted_at_text || null,
    timestamp: typeof row.timestamp === "number" ? row.timestamp : null,
    published_at: row.published_at || null,
    created_at: row.created_at || null,
    category: row.category || null,
    apply_url: row.apply_url || null,
    company_description: null,
    company_website: row.company_website || null,
    logo_url: row.logo_url || null,
    tags: row.tags,
    tools: row.tools,
    benefits: null,
    keywords: row.keywords || null,
    match_score: null,
    is_featured: false,
    status: "published",
    plan_type: null,
    plan_price: null,
    plan_currency: null,
    views: null,
    matches: null,
    companies: company,
  } as SupabaseJobRow);
  return paid ? card : omitPublicApplyUrl(card);
}

export function inboxCompanyOf(row: InboxJobRow) {
  const one = oneCompany(row);
  return { name: one?.name || "", slug: one?.slug || "" };
}
