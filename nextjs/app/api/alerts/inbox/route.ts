import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../../lib/supabaseServerAuth";
import { relationMissing } from "../../../../lib/companyAccessDb";
import { tierForPublicList } from "../../../../lib/boardAccess";
import { createJobSlug } from "../../../../lib/jobs";
import { watchesForUser, type SavedCompanyRow } from "../../../../lib/alerts/companyAlert";
import { alertJobIsOnNiche, withAlertJobDescriptions } from "../../../../lib/alerts/alertNiche";
import { newAlertRoles, type AlertMatchJob } from "../../../../lib/headerBell";
import { inboxCard, inboxCompanyOf, type InboxJobRow } from "../../../../lib/alerts/inboxCard";
import { alertJobsSince, INBOX_LOOKBACK_DAYS, loadPublishedAlertJobs } from "../../../../lib/alerts/loadAlertJobs";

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

  const loaded = await loadPublishedAlertJobs<InboxJobRow>(supabaseAdmin, {
    select:
      "id,title,location,salary,salary_min,salary_max,salary_currency,remote_policy,type,keywords,tags,tools,category,timestamp,published_at,created_at,posted_at_text,company_website,logo_url,companies(name,slug,logo_url,website,verified)",
    since: alertJobsSince(new Date(), INBOX_LOOKBACK_DAYS),
  });
  if (!loaded.ok) {
    return NextResponse.json({ error: "Failed to load jobs." }, { status: 500 });
  }
  const withBodies = await withAlertJobDescriptions(supabaseAdmin, loaded.jobs);
  if (!withBodies.ok) {
    return NextResponse.json({ error: "Failed to load jobs." }, { status: 500 });
  }

  const matched = withBodies.jobs.filter((job) => alertJobIsOnNiche(job));
  const jobs: AlertMatchJob[] = matched.map((job) => {
    const company = inboxCompanyOf(job);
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

  return NextResponse.json(
    { alertOn: true, roles, jobs: cards },
    { headers: { "Cache-Control": "private, no-store", Vary: "Cookie, Authorization" } },
  );
}
