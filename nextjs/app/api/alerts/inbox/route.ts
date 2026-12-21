import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../../lib/supabaseServerAuth";
import { relationMissing } from "../../../../lib/companyAccessDb";
import { tierForPublicList } from "../../../../lib/boardAccess";
import { isOnNicheJob } from "../../../../lib/nicheScope";
import { createJobSlug } from "../../../../lib/jobs";
import { watchesForUser, type SavedCompanyRow } from "../../../../lib/alerts/companyAlert";
import { newAlertRoles, type AlertMatchJob } from "../../../../lib/headerBell";
import { mapSupabaseJob, type SupabaseJobRow } from "../../../../lib/supabaseJobs";
import type { Job } from "../../../../types";

type CompanyJoin = {
  name?: string | null;
  slug?: string | null;
  logo_url?: string | null;
  website?: string | null;
  verified?: boolean | null;
};

type JobRow = AlertMatchJob & {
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

function oneCompany(row: JobRow): CompanyJoin | null {
  const companies = row.companies;
  return Array.isArray(companies) ? companies[0] || null : companies || null;
}

/** Card fields for roles that already matched. This does not choose a different set. */
function inboxCard(row: JobRow): Job {
  const company = oneCompany(row);
  return mapSupabaseJob({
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
}

function companyOf(row: JobRow) {
  const one = oneCompany(row);
  return { name: one?.name || "", slug: one?.slug || "" };
}

/** New roles for the alerts this account has switched on. No payment fields. */
export async function GET(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile?.id) {
    return NextResponse.json({ alertOn: false, roles: [] });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const profileId = auth.profile.id;
  const [alertsQuery, companiesQuery, billingQuery] = await Promise.all([
    supabaseAdmin.from("alerts").select("id, query, created_at, last_run_at").eq("user_id", profileId),
    supabaseAdmin.from("saved_companies").select("user_id, company_slug, created_at, last_notified_at").eq("user_id", profileId),
    supabaseAdmin.from("profiles").select("role, board_premium_until, stripe_subscription_status").eq("id", profileId).maybeSingle(),
  ]);

  const alerts = alertsQuery.data || [];
  const watches = companiesQuery.error && relationMissing(companiesQuery.error) ? [] : ((companiesQuery.data || []) as SavedCompanyRow[]);
  const alertOn = alerts.length > 0 || watches.length > 0;
  if (!alertOn) {
    return NextResponse.json({ alertOn: false, roles: [] });
  }

  const billing = billingQuery.data as { role?: string | null; board_premium_until?: string | null; stripe_subscription_status?: string | null } | null;
  const paid =
    tierForPublicList({
      signedIn: true,
      role: billing?.role || auth.profile.role,
      premiumUntil: billing?.board_premium_until,
      subscriptionStatus: billing?.stripe_subscription_status,
    }) === "paid";

  const since = new Date(Date.now() - 21 * 24 * 60 * 60 * 1000).toISOString();
  const { data: recent } = await supabaseAdmin
    .from("jobs")
    .select("id,title,location,salary,salary_min,salary_max,salary_currency,remote_policy,type,keywords,tags,tools,category,timestamp,published_at,created_at,posted_at_text,apply_url,company_website,logo_url,companies(name,slug,logo_url,website,verified)")
    .eq("status", "published")
    .or(`published_at.gte.${since},created_at.gte.${since}`)
    .order("timestamp", { ascending: false })
    .limit(80);

  const matched = ((recent || []) as JobRow[]).filter((job) => isOnNicheJob(job));
  const jobs: AlertMatchJob[] = matched.map((job) => {
    const company = companyOf(job);
    return {
      id: job.id,
      title: job.title,
      category: job.category,
      location: job.location,
      remote_policy: job.remote_policy,
      salary: job.salary,
      tools: job.tools,
      tags: job.tags,
      keywords: job.keywords,
      companyName: company.name,
      companySlug: company.slug,
      timestamp: job.timestamp,
      published_at: job.published_at,
      created_at: job.created_at,
      href: `/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`,
    };
  });

  const roles = newAlertRoles({
    alerts: alerts.map((row) => ({ query: row.query, createdAt: row.created_at, lastRunAt: row.last_run_at })),
    watches: watchesForUser(watches, profileId, Date.now()),
    jobs,
    paid,
  }).map(({ atMs: _atMs, ...role }) => role);

  const byId = new Map(matched.map((row) => [row.id, row]));
  const cards = roles.flatMap((role) => {
    const row = byId.get(role.id);
    return row ? [inboxCard(row)] : [];
  });

  return NextResponse.json({ alertOn: true, roles, jobs: cards });
}
