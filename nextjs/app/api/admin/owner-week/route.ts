import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../../lib/supabaseServerAuth";
import { visitorKey } from "../../../../lib/siteTraffic";
import { isCurrentAnalyticsMethod } from "../../../../lib/analyticsMethod";
import { resolvePremiumStripeKey } from "../../../../lib/boardAccess";
import { monthlyRecurringCents, ownerWeekWindow, shapeOwnerWeek } from "../../../../lib/ownerWeek";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ViewLog = {
  created_at: string;
  metadata?: { ipHash?: string | null; sessionId?: string | null; visitorKey?: string | null; method?: string | null } | null;
};

function stripeKey(): string {
  const premium = resolvePremiumStripeKey();
  if (premium) return premium;
  const shared = (process.env.STRIPE_SECRET_KEY || "").trim();
  return shared.startsWith("sk_") ? shared : "";
}

async function pageViewsSince(fromIso: string): Promise<ViewLog[] | null> {
  if (!supabaseAdmin) return null;
  const pageSize = 1000;
  let offset = 0;
  const logs: ViewLog[] = [];
  while (true) {
    const { data, error } = await supabaseAdmin
      .from("audit_logs")
      .select("created_at,metadata")
      .eq("action", "page_view")
      .gte("created_at", fromIso)
      .order("created_at", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) return null;
    if (!data || data.length === 0) break;
    logs.push(...(data as ViewLog[]).filter((log) => isCurrentAnalyticsMethod(log.metadata?.method)));
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return logs;
}

async function countCreated(table: "profiles", fromIso: string): Promise<number | null> {
  if (!supabaseAdmin) return null;
  const { count, error } = await supabaseAdmin
    .from(table)
    .select("id", { count: "exact", head: true })
    .gte("created_at", fromIso);
  if (error || count == null) return null;
  return count;
}

async function alertRows(): Promise<Array<{ user_id: string | null; created_at: string | null }> | null> {
  if (!supabaseAdmin) return null;
  const pageSize = 1000;
  let offset = 0;
  const rows: Array<{ user_id: string | null; created_at: string | null }> = [];
  while (true) {
    const { data, error } = await supabaseAdmin
      .from("alerts")
      .select("user_id,created_at")
      .order("created_at", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) return null;
    if (!data || data.length === 0) break;
    rows.push(...(data as Array<{ user_id: string | null; created_at: string | null }>));
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return rows;
}

async function confirmedAccountIds(ids: string[]): Promise<Set<string> | null> {
  if (!supabaseAdmin) return null;
  const confirmed = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const { data, error } = await supabaseAdmin.from("profiles").select("id,email").in("id", chunk);
    if (error) return null;
    for (const row of data || []) {
      const record = row as { id?: string | null; email?: string | null };
      const email = String(record.email || "").trim().toLowerCase();
      if (record.id && email) confirmed.add(record.id);
    }
  }
  return confirmed;
}

async function payingSubscriptions(): Promise<Array<{ id: string }> | null> {
  if (!supabaseAdmin) return null;
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("stripe_subscription_id,stripe_subscription_status")
    .in("stripe_subscription_status", ["active", "trialing"]);
  if (error) return null;
  const ids = new Set<string>();
  for (const row of data || []) {
    const id = String((row as { stripe_subscription_id?: string | null }).stripe_subscription_id || "").trim();
    if (id) ids.add(id);
  }
  return [...ids].map((id) => ({ id }));
}

async function cancellationsSince(fromIso: string): Promise<number | null> {
  if (!supabaseAdmin) return null;
  const { data, error } = await supabaseAdmin
    .from("audit_logs")
    .select("metadata")
    .eq("action", "board_access_canceled")
    .gte("created_at", fromIso);
  if (error) return null;
  const people = new Set<string>();
  let unnamed = 0;
  for (const row of data || []) {
    const metadata = (row as { metadata?: { profileId?: string | null } | null }).metadata;
    const id = String(metadata?.profileId || "").trim();
    if (id) people.add(id);
    else unnamed += 1;
  }
  return people.size + unnamed;
}

async function mrrCents(subscriptions: Array<{ id: string }>): Promise<number | null> {
  if (subscriptions.length === 0) return 0;
  const key = stripeKey();
  if (!key) return null;
  const stripe = new Stripe(key, { apiVersion: "2026-01-28.clover" });
  let total = 0;
  for (const subscription of subscriptions) {
    try {
      const record = await stripe.subscriptions.retrieve(subscription.id);
      if (record.status !== "active" && record.status !== "trialing") continue;
      const purpose = (record.metadata?.purpose || "").trim();
      if (purpose && purpose !== "board_access") continue;
      if (record.items.data.length === 0) return null;
      for (const item of record.items.data) {
        const cents = monthlyRecurringCents({
          unitAmount: item.price.unit_amount,
          interval: item.price.recurring?.interval || null,
          intervalCount: item.price.recurring?.interval_count,
          quantity: item.quantity,
        });
        if (cents == null) return null;
        total += cents;
      }
    } catch {
      return null;
    }
  }
  return total;
}

export async function GET(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (auth?.profile?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    const window = ownerWeekWindow();
    return NextResponse.json(
      shapeOwnerWeek({
        windowLabel: window.label,
        visits: null,
        visitViews: null,
        registrations: null,
        confirmedAlerts: null,
        newAlerts: null,
        paying: null,
        churn: null,
        mrrCents: null,
      }),
    );
  }

  const window = ownerWeekWindow();
  const fromIso = window.start.toISOString();
  const [views, registrations, alerts, paying, churn] = await Promise.all([
    pageViewsSince(fromIso),
    countCreated("profiles", fromIso),
    alertRows(),
    payingSubscriptions(),
    cancellationsSince(fromIso),
  ]);

  const userIds = [...new Set((alerts || []).map((row) => row.user_id).filter((id): id is string => Boolean(id)))];
  const confirmedIds = alerts ? await confirmedAccountIds(userIds) : null;
  const confirmedAlerts = confirmedIds ? confirmedIds.size : null;
  const newAlerts = confirmedIds
    ? (alerts || []).filter((row) => row.user_id && confirmedIds.has(row.user_id) && row.created_at && row.created_at >= fromIso)
        .reduce((ids, row) => ids.add(row.user_id as string), new Set<string>()).size
    : null;
  const mrr = paying ? await mrrCents(paying) : null;

  const unique = views
    ? new Set(views.map((log) => visitorKey(log)).filter(Boolean)).size
    : null;

  return NextResponse.json(
    shapeOwnerWeek({
      windowLabel: window.label,
      visits: unique,
      visitViews: views ? views.length : null,
      registrations,
      confirmedAlerts,
      newAlerts,
      paying: paying ? paying.length : null,
      churn,
      mrrCents: mrr,
    }),
  );
}
