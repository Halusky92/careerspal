import { ANALYTICS_METHOD, isCurrentAnalyticsMethod } from "./analyticsMethod";
import { utcDateKey } from "./jobListingStats";
import { VISIT_SOURCES, visitSourceLabel, type VisitSource } from "./visitClassify";

export type AnalyticsMeta = {
  visitorKey?: string | null;
  sessionId?: string | null;
  ipHash?: string | null;
  path?: string | null;
  source?: string | null;
  country?: string | null;
  method?: string | null;
  profileId?: string | null;
  stripeSessionId?: string | null;
  jobId?: string | null;
};

export type AnalyticsLog = {
  created_at: string;
  action?: string | null;
  metadata?: AnalyticsMeta | null | undefined;
};

export type PeriodCounts = {
  totalViews: number;
  uniqueVisitors: number;
  newVisitors: number;
  returningVisitors: number;
  applyClicks: number;
  applyUsers: number;
};

export type FunnelStage = {
  key: string;
  label: string;
  events: number;
  users: number;
};

export type NamedCount = {
  key: string;
  label: string;
  visitors: number;
  views: number;
};

export function logVisitorKey(log: AnalyticsLog) {
  return String(log.metadata?.visitorKey || log.metadata?.sessionId || log.metadata?.ipHash || "").trim();
}

export function paidUserKey(log: AnalyticsLog) {
  return String(log.metadata?.stripeSessionId || log.metadata?.profileId || logVisitorKey(log) || "").trim();
}

const inRange = (iso: string, fromMs: number, toMs: number) => {
  const time = Date.parse(iso);
  return Number.isFinite(time) && time >= fromMs && time < toMs;
};

export function splitMethodLogs(logs: AnalyticsLog[]) {
  const current: AnalyticsLog[] = [];
  const legacy: AnalyticsLog[] = [];
  for (const log of logs) {
    if (isCurrentAnalyticsMethod(log.metadata?.method)) current.push(log);
    else legacy.push(log);
  }
  return { current, legacy };
}

export function uniqueCount(logs: AnalyticsLog[], keyFn: (log: AnalyticsLog) => string = logVisitorKey) {
  const keys = new Set<string>();
  for (const log of logs) {
    const key = keyFn(log);
    if (key) keys.add(key);
  }
  return keys.size;
}

export function periodVisitorCounts(
  pageViews: AnalyticsLog[],
  firstSeen: Map<string, string>,
  fromIso: string,
  toIso: string,
): Pick<PeriodCounts, "totalViews" | "uniqueVisitors" | "newVisitors" | "returningVisitors"> {
  const fromMs = Date.parse(fromIso);
  const toMs = Date.parse(toIso);
  const seen = new Set<string>();
  let views = 0;
  for (const log of pageViews) {
    if (!inRange(log.created_at, fromMs, toMs)) continue;
    views += 1;
    const key = logVisitorKey(log);
    if (key) seen.add(key);
  }
  let newcomers = 0;
  let returning = 0;
  for (const key of seen) {
    const first = firstSeen.get(key);
    const firstMs = first ? Date.parse(first) : NaN;
    if (!Number.isFinite(firstMs) || firstMs >= fromMs) newcomers += 1;
    else returning += 1;
  }
  return {
    totalViews: views,
    uniqueVisitors: seen.size,
    newVisitors: newcomers,
    returningVisitors: returning,
  };
}

export function firstSeenFromVisitors(
  visitors: Array<{ visitor_key?: string | null; first_seen_at?: string | null }>,
) {
  const map = new Map<string, string>();
  for (const row of visitors) {
    const key = String(row.visitor_key || "").trim();
    const first = String(row.first_seen_at || "").trim();
    if (key && first) map.set(key, first);
  }
  return map;
}

export function firstSeenFromPageViews(pageViews: AnalyticsLog[]) {
  const map = new Map<string, string>();
  for (const log of pageViews) {
    const key = logVisitorKey(log);
    if (!key) continue;
    const prev = map.get(key);
    if (!prev || log.created_at < prev) map.set(key, log.created_at);
  }
  return map;
}

const stage = (key: string, label: string, logs: AnalyticsLog[], keyFn?: (log: AnalyticsLog) => string): FunnelStage => ({
  key,
  label,
  events: logs.length,
  users: uniqueCount(logs, keyFn),
});

export function buildFunnel(input: {
  visits: AnalyticsLog[];
  jobViews: AnalyticsLog[];
  signupStarted: AnalyticsLog[];
  signupCompleted: AnalyticsLog[];
  applyClicks: AnalyticsLog[];
  checkoutStarted: AnalyticsLog[];
  paid: AnalyticsLog[];
}): FunnelStage[] {
  const paidUnique = new Map<string, AnalyticsLog>();
  for (const log of input.paid) {
    const key = paidUserKey(log);
    if (key && !paidUnique.has(key)) paidUnique.set(key, log);
  }
  const paidLogs = [...paidUnique.values()];
  return [
    stage("visit", "Visit", input.visits),
    stage("job_view", "Job view", input.jobViews),
    stage("signup_started", "Registration start", input.signupStarted),
    stage("signup_completed", "Registration complete", input.signupCompleted),
    stage("apply", "Apply", input.applyClicks),
    stage("checkout", "Checkout open", input.checkoutStarted),
    {
      key: "paid",
      label: "Paid Premium",
      events: paidLogs.length,
      users: paidLogs.length,
    },
  ];
}

export function conversionRate(paidUsers: number, visitors: number) {
  if (visitors <= 0) return null;
  return paidUsers / visitors;
}

const landingByVisitor = (pageViews: AnalyticsLog[]) => {
  const map = new Map<string, AnalyticsLog>();
  for (const log of pageViews) {
    const key = logVisitorKey(log);
    if (!key) continue;
    const prev = map.get(key);
    if (!prev || log.created_at < prev.created_at) map.set(key, log);
  }
  return map;
};

export function countBySource(pageViews: AnalyticsLog[]): NamedCount[] {
  const landing = landingByVisitor(pageViews);
  const visitors = new Map<string, number>();
  const views = new Map<string, number>();
  for (const log of pageViews) {
    const source = String(log.metadata?.source || "direct");
    views.set(source, (views.get(source) || 0) + 1);
  }
  for (const log of landing.values()) {
    const source = String(log.metadata?.source || "direct");
    visitors.set(source, (visitors.get(source) || 0) + 1);
  }
  const keys = new Set([...VISIT_SOURCES, ...visitors.keys(), ...views.keys()]);
  return [...keys]
    .map((key) => ({
      key,
      label: visitSourceLabel(key),
      visitors: visitors.get(key) || 0,
      views: views.get(key) || 0,
    }))
    .filter((row) => row.visitors > 0 || row.views > 0 || VISIT_SOURCES.includes(row.key as VisitSource))
    .sort((a, b) => b.visitors - a.visitors || b.views - a.views);
}

export function countByCountry(pageViews: AnalyticsLog[]): NamedCount[] {
  const landing = landingByVisitor(pageViews);
  const visitors = new Map<string, number>();
  const views = new Map<string, number>();
  for (const log of pageViews) {
    const country = String(log.metadata?.country || "ZZ");
    views.set(country, (views.get(country) || 0) + 1);
  }
  for (const log of landing.values()) {
    const country = String(log.metadata?.country || "ZZ");
    visitors.set(country, (visitors.get(country) || 0) + 1);
  }
  return [...new Set([...visitors.keys(), ...views.keys()])]
    .map((key) => ({
      key,
      label: key === "ZZ" ? "Unknown" : key,
      visitors: visitors.get(key) || 0,
      views: views.get(key) || 0,
    }))
    .sort((a, b) => b.visitors - a.visitors || b.views - a.views)
    .slice(0, 20);
}

export function filterLogs(logs: AnalyticsLog[], fromIso: string, toIso: string) {
  const fromMs = Date.parse(fromIso);
  const toMs = Date.parse(toIso);
  return logs.filter((log) => inRange(log.created_at, fromMs, toMs));
}

export function utcDayBounds(now: Date, daysBack: number) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const start = new Date(end.getTime() - daysBack * 24 * 60 * 60 * 1000);
  return { fromIso: start.toISOString(), toIso: end.toISOString() };
}

export function todayBounds(now: Date) {
  return utcDayBounds(now, 1);
}

export { ANALYTICS_METHOD, utcDateKey };
