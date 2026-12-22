import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../../lib/supabaseServerAuth";
import { utcDateKey } from "../../../../lib/jobListingStats";
import { buildDailySiteTraffic } from "../../../../lib/siteTraffic";
import { countConfirmedAlertRecipients } from "../../../../lib/countAlertSubscribers";
import { ANALYTICS_METHOD, ANALYTICS_METHOD_DATE, ANALYTICS_METHOD_LABEL } from "../../../../lib/analyticsMethod";
import {
  buildFunnel,
  conversionRate,
  countByCountry,
  countBySource,
  filterLogs,
  firstSeenFromPageViews,
  firstSeenFromVisitors,
  periodVisitorCounts,
  splitMethodLogs,
  todayBounds,
  uniqueCount,
  utcDayBounds,
  type AnalyticsLog,
} from "../../../../lib/analyticsFunnel";

export const runtime = "nodejs";

type ViewLog = AnalyticsLog & {
  metadata?: AnalyticsLog["metadata"] & { path?: string | null };
};

const pageBucket = (raw?: string | null) => {
  const path = (raw || "/").split("?")[0] || "/";
  if (path === "/") return { key: "/", label: "Home" };
  if (path === "/jobs") return { key: "/jobs", label: "Jobs board" };
  if (path.startsWith("/jobs/")) return { key: "/jobs/*", label: "Job pages" };
  if (path === "/companies") return { key: "/companies", label: "Companies" };
  if (path.startsWith("/companies/")) return { key: "/companies/*", label: "Company pages" };
  if (path === "/people") return { key: "/people", label: "People" };
  if (path.startsWith("/p/")) return { key: "/p/*", label: "Seeker profiles" };
  if (path.startsWith("/alerts")) return { key: "/alerts", label: "Alerts" };
  if (path.startsWith("/account")) return { key: "/account", label: "Account" };
  if (path.startsWith("/post-a-job") || path.startsWith("/checkout")) return { key: "/post-a-job", label: "Post a job" };
  if (path.startsWith("/dashboard")) return { key: "/dashboard", label: "Dashboards" };
  if (path.startsWith("/pricing") || path.startsWith("/hire")) return { key: "/hire", label: "Pricing / hire" };
  return { key: path, label: path };
};

const countPages = (logs: AnalyticsLog[]) => {
  const map = new Map<string, { label: string; views: number }>();
  logs.forEach((log) => {
    const bucket = pageBucket(log.metadata?.path);
    const prev = map.get(bucket.key) || { label: bucket.label, views: 0 };
    prev.views += 1;
    map.set(bucket.key, prev);
  });
  return [...map.entries()]
    .map(([key, value]) => ({ path: key, label: value.label, views: value.views }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 12);
};

const fetchActionLogs = async (action: string, fromIso: string) => {
  if (!supabaseAdmin) return [];
  const pageSize = 1000;
  let offset = 0;
  const logs: ViewLog[] = [];
  while (true) {
    const { data } = await supabaseAdmin
      .from("audit_logs")
      .select("created_at,action,metadata")
      .eq("action", action)
      .gte("created_at", fromIso)
      .order("created_at", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (!data || data.length === 0) break;
    logs.push(...(data as ViewLog[]));
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return logs;
};

const fetchVisitors = async (fromIso: string) => {
  if (!supabaseAdmin) return { rows: [] as Array<{ visitor_key: string; first_seen_at: string }>, available: false };
  const pageSize = 1000;
  let offset = 0;
  const rows: Array<{ visitor_key: string; first_seen_at: string }> = [];
  while (true) {
    const { data, error } = await supabaseAdmin
      .from("site_visitors")
      .select("visitor_key,first_seen_at")
      .gte("last_seen_at", fromIso)
      .order("first_seen_at", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) return { rows: [], available: false };
    if (!data || data.length === 0) break;
    rows.push(...(data as Array<{ visitor_key: string; first_seen_at: string }>));
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return { rows, available: true };
};

const periodBlock = (
  pageViews: AnalyticsLog[],
  applyLogs: AnalyticsLog[],
  firstSeen: Map<string, string>,
  fromIso: string,
  toIso: string,
) => {
  const views = filterLogs(pageViews, fromIso, toIso);
  const applies = filterLogs(applyLogs, fromIso, toIso);
  const visitors = periodVisitorCounts(views, firstSeen, fromIso, toIso);
  return {
    ...visitors,
    applyClicks: applies.length,
    applyUsers: uniqueCount(applies),
  };
};

export async function GET(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (auth?.profile?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const now = new Date();
  const monthStart = utcDayBounds(now, 30).fromIso;
  const today = todayBounds(now);
  const week = utcDayBounds(now, 7);
  const month = utcDayBounds(now, 30);
  const methodStart = `${ANALYTICS_METHOD_DATE}T00:00:00.000Z`;
  const until = today.toIso;

  const [
    pageLogs,
    jobViewLogs,
    applyLogs,
    signupStarted,
    signupCompleted,
    checkoutStarted,
    boardPaid,
    paymentConfirmed,
    visitors,
    subscribers,
  ] = await Promise.all([
    fetchActionLogs("page_view", monthStart),
    fetchActionLogs("view", monthStart),
    fetchActionLogs("apply_click", monthStart),
    fetchActionLogs("signup_started", monthStart),
    fetchActionLogs("signup_completed", monthStart),
    fetchActionLogs("checkout_started", monthStart),
    fetchActionLogs("board_access_paid", monthStart),
    fetchActionLogs("payment_confirmed", monthStart),
    fetchVisitors(monthStart),
    countConfirmedAlertRecipients(),
  ]);

  const pageSplit = splitMethodLogs(pageLogs);
  const jobSplit = splitMethodLogs(jobViewLogs);
  const applySplit = splitMethodLogs(applyLogs);
  const signupStartSplit = splitMethodLogs(signupStarted);
  const signupDoneSplit = splitMethodLogs(signupCompleted);
  const checkoutSplit = splitMethodLogs(checkoutStarted);
  const paidSplit = splitMethodLogs([...boardPaid, ...paymentConfirmed]);

  const firstSeen = visitors.available
    ? firstSeenFromVisitors(visitors.rows)
    : firstSeenFromPageViews(pageSplit.current);
  if (!visitors.available) {
    for (const [key, value] of firstSeenFromPageViews(pageSplit.current)) {
      if (!firstSeen.has(key)) firstSeen.set(key, value);
    }
  }

  const currentPages = pageSplit.current as ViewLog[];
  const todayLogs = filterLogs(currentPages, today.fromIso, today.toIso) as ViewLog[];
  const weekLogs = filterLogs(currentPages, week.fromIso, week.toIso) as ViewLog[];
  const monthLogs = filterLogs(currentPages, month.fromIso, month.toIso) as ViewLog[];
  const methodLogs = filterLogs(currentPages, methodStart, until);

  const periods = {
    today: periodBlock(currentPages, applySplit.current, firstSeen, today.fromIso, today.toIso),
    week: periodBlock(currentPages, applySplit.current, firstSeen, week.fromIso, week.toIso),
    month: periodBlock(currentPages, applySplit.current, firstSeen, month.fromIso, month.toIso),
    all: periodBlock(currentPages, applySplit.current, firstSeen, methodStart, until),
  };

  const weekDays = buildDailySiteTraffic(weekLogs, filterLogs(applySplit.current, week.fromIso, week.toIso), 7, now);

  const funnelFor = (fromIso: string, toIso: string) => {
    const visits = filterLogs(currentPages, fromIso, toIso);
    const paid = filterLogs(paidSplit.current, fromIso, toIso);
    const funnel = buildFunnel({
      visits,
      jobViews: filterLogs(jobSplit.current, fromIso, toIso),
      signupStarted: filterLogs(signupStartSplit.current, fromIso, toIso),
      signupCompleted: filterLogs(signupDoneSplit.current, fromIso, toIso),
      applyClicks: filterLogs(applySplit.current, fromIso, toIso),
      checkoutStarted: filterLogs(checkoutSplit.current, fromIso, toIso),
      paid,
    });
    const visitUsers = funnel.find((row) => row.key === "visit")?.users || 0;
    const paidUsers = funnel.find((row) => row.key === "paid")?.users || 0;
    return {
      stages: funnel,
      conversionToPremium: conversionRate(paidUsers, visitUsers),
    };
  };

  const breakdownFor = (fromIso: string, toIso: string) => {
    const views = filterLogs(currentPages, fromIso, toIso);
    return {
      sources: countBySource(views),
      countries: countByCountry(views),
    };
  };

  return NextResponse.json({
    method: {
      id: ANALYTICS_METHOD,
      date: ANALYTICS_METHOD_DATE,
      label: ANALYTICS_METHOD_LABEL,
      firstSeenFrom: visitors.available ? "site_visitors" : "page_log",
    },
    periods,
    weekDays,
    subscribers,
    funnel: funnelFor(month.fromIso, month.toIso),
    funnels: {
      today: funnelFor(today.fromIso, today.toIso),
      week: funnelFor(week.fromIso, week.toIso),
      month: funnelFor(month.fromIso, month.toIso),
      all: funnelFor(methodStart, until),
    },
    breakdowns: {
      today: breakdownFor(today.fromIso, today.toIso),
      week: breakdownFor(week.fromIso, week.toIso),
      month: breakdownFor(month.fromIso, month.toIso),
      all: breakdownFor(methodStart, until),
    },
    pages: {
      today: countPages(todayLogs),
      week: countPages(weekLogs),
      month: countPages(monthLogs),
    },
    legacy: {
      label: "Before 22 Dec 2026. Older method. Not mixed with the current figures.",
      views: pageSplit.legacy.length,
      uniqueVisitors: uniqueCount(pageSplit.legacy),
      applyClicks: applySplit.legacy.length,
      paidEvents: boardPaid.filter((log) => !log.metadata?.method).length + paymentConfirmed.filter((log) => !log.metadata?.method).length,
    },
    todayKey: utcDateKey(now),
    methodLogs: methodLogs.length,
  });
}
