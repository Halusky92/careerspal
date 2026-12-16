import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../../lib/supabaseServerAuth";
import { relationMissing } from "../../../../lib/companyAccessDb";
import { tierForPublicList } from "../../../../lib/boardAccess";
import { isOnNicheJob } from "../../../../lib/nicheScope";
import { createJobSlug } from "../../../../lib/jobs";
import { watchesForUser, type SavedCompanyRow } from "../../../../lib/alerts/companyAlert";
import { newAlertRoles, type AlertMatchJob } from "../../../../lib/headerBell";

type JobRow = AlertMatchJob & {
  companies?: { name?: string | null; slug?: string | null } | Array<{ name?: string | null; slug?: string | null }> | null;
};

function companyOf(row: JobRow) {
  const companies = row.companies;
  const one = Array.isArray(companies) ? companies[0] : companies;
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
    .select("id,title,location,salary,remote_policy,keywords,tags,tools,category,timestamp,published_at,created_at,companies(name,slug)")
    .eq("status", "published")
    .or(`published_at.gte.${since},created_at.gte.${since}`)
    .order("timestamp", { ascending: false })
    .limit(80);

  const jobs: AlertMatchJob[] = ((recent || []) as JobRow[])
    .filter((job) => isOnNicheJob(job))
    .map((job) => {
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

  return NextResponse.json({ alertOn: true, roles });
}
