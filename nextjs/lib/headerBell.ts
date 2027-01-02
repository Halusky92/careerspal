import { tierForPublicList } from "./boardAccess";
import { alertLocations, jobMatchesSavedSearch, parseSavedSearch } from "./alertPrefs";
import { preferUnitedStates } from "./locationFilter";
import { isEarlyAccessListing, listedAtMs } from "./listingWindow";
import { jobsForCompanyWatch, type CompanyWatch } from "./alerts/companyAlert";

export const GATEWAY_PAYMENT_ACTIONS = [
  "board_access_paid",
  "board_access_renewed",
  "payment_received",
  "payment_confirmed",
  "gateway_payment",
] as const;

export type GatewayPayment = {
  id: string;
  when: string;
  who: string;
  email: string;
  amount: string;
  status: string;
  kind: string;
  address: string | null;
  absent: string[];
  sessionId: string;
};

export type PaymentSource = {
  id: string;
  at: string;
  action: string;
  status?: string | null;
  amountCents?: number | null;
  currency?: string | null;
  name?: string | null;
  email?: string | null;
  providerId?: string | null;
  metadata?: unknown;
};

export type AlertRole = {
  id: string;
  title: string;
  company: string;
  companySlug: string;
  href: string;
  source: "search" | "company";
  atMs: number;
};

export type AlertMatchJob = {
  id: string;
  title?: string | null;
  category?: string | null;
  location?: string | null;
  remote_policy?: string | null;
  salary?: string | null;
  tools?: unknown;
  tags?: unknown;
  keywords?: string | null;
  companyName?: string | null;
  companySlug?: string | null;
  timestamp?: number | null;
  published_at?: string | null;
  created_at?: string | null;
  href: string;
};

const ADDRESS_KEYS = ["address", "billingAddress", "billing_address", "customerAddress", "payerAddress", "payer_address"];

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function formatAddress(value: unknown): string {
  if (typeof value === "string") return value.trim();
  const row = record(value);
  const parts = ["line1", "line2", "city", "state", "postal_code", "postalCode", "country"]
    .map((key) => text(row[key]))
    .filter(Boolean);
  return parts.join(", ");
}

function addressFrom(meta: Record<string, unknown>): string {
  for (const key of ADDRESS_KEYS) {
    const formatted = formatAddress(meta[key]);
    if (formatted) return formatted;
  }
  return "";
}

function centsOf(meta: Record<string, unknown>, fallback?: number | null): number | null {
  for (const key of ["amountTotal", "amountPaid", "amount_cents", "amountCents"]) {
    const amount = Number(meta[key]);
    if (Number.isFinite(amount)) return amount;
  }
  return typeof fallback === "number" && Number.isFinite(fallback) ? fallback : null;
}

function money(cents: number | null, currency: string | null | undefined): string {
  if (cents == null) return "";
  const code = (currency || "usd").toUpperCase();
  const amount = (cents / 100).toFixed(2);
  return code === "USD" ? `$${amount}` : `${amount} ${code}`;
}

function kindOf(action: string): string {
  if (action === "payment_received") return "Job listing";
  if (action === "board_access_renewed") return "Premium renewal";
  if (action === "board_access_paid" || action === "payment_confirmed") return "Premium";
  return "Payment";
}

function paidAction(action: string) {
  return (
    action === "board_access_paid" ||
    action === "board_access_renewed" ||
    action === "payment_received" ||
    action === "payment_confirmed" ||
    action === "gateway_payment"
  );
}

/** Header Premium stays until the account is already Premium. */
export function showHeaderPremium(input: {
  loading: boolean;
  signedIn: boolean;
  role?: string | null;
  premiumUntil?: string | null;
  subscriptionStatus?: string | null;
}): boolean {
  if (input.loading) return false;
  if (!input.signedIn) return true;
  return (
    tierForPublicList({
      signedIn: true,
      role: input.role,
      premiumUntil: input.premiumUntil,
      subscriptionStatus: input.subscriptionStatus,
    }) !== "paid"
  );
}

/** Phone header: Premium only for a signed-in account that is not Premium yet. */
export function showMobileHeaderPremium(input: {
  loading: boolean;
  signedIn: boolean;
  role?: string | null;
  premiumUntil?: string | null;
  subscriptionStatus?: string | null;
}): boolean {
  if (!input.signedIn) return false;
  return showHeaderPremium(input);
}

export function collectGatewayPayments(rows: PaymentSource[]): GatewayPayment[] {
  const byKey = new Map<string, GatewayPayment>();
  const scored = new Map<string, number>();
  for (const row of rows) {
    if (!GATEWAY_PAYMENT_ACTIONS.includes(row.action as (typeof GATEWAY_PAYMENT_ACTIONS)[number])) continue;
    const meta = record(row.metadata);
    const name = text(row.name);
    const email = text(row.email);
    const address = addressFrom(meta);
    const cents = centsOf(meta, row.amountCents);
    const currency = text(meta.currency) || text(row.currency) || null;
    const absent: string[] = [];
    if (!name) absent.push("payer name");
    if (!email) absent.push("payer email");
    if (!address) absent.push("payer address");
    if (cents == null) absent.push("amount");
    const sessionId = text(meta.stripeSessionId) || text(meta.invoiceId) || text(row.providerId);
    const status = text(meta.paymentStatus) || text(meta.status) || text(row.status) || (paidAction(row.action) ? "paid" : "");
    const payment: GatewayPayment = {
      id: row.id,
      when: row.at,
      who: name,
      email,
      amount: money(cents, currency),
      status,
      kind: kindOf(row.action),
      address: address || null,
      absent,
      sessionId,
    };
    const key = sessionId || row.id;
    const score = (payment.amount ? 4 : 0) + (payment.email ? 2 : 0) + (payment.who ? 2 : 0) + (payment.address ? 1 : 0);
    const previous = scored.get(key) ?? -1;
    if (score < previous) continue;
    scored.set(key, score);
    byKey.set(key, payment);
  }
  return [...byKey.values()].sort((a, b) => Date.parse(b.when) - Date.parse(a.when));
}

export function newAlertRoles(input: {
  alerts: { query: string | null; createdAt?: string | null; lastRunAt?: string | null }[];
  watches: CompanyWatch[];
  jobs: AlertMatchJob[];
  paid: boolean;
  now?: number;
  limit?: number;
}): AlertRole[] {
  const now = input.now ?? Date.now();
  const limit = input.limit ?? 12;
  const visible = input.jobs.filter((job) => input.paid || !isEarlyAccessListing(job, now));
  const found = new Map<string, AlertRole>();

  const remember = (job: AlertMatchJob, source: AlertRole["source"]) => {
    if (found.has(job.id)) return;
    const atMs = listedAtMs(job) ?? (typeof job.timestamp === "number" ? job.timestamp : 0);
    found.set(job.id, {
      id: job.id,
      title: (job.title || "Role").trim(),
      company: (job.companyName || "").trim(),
      companySlug: (job.companySlug || "").trim(),
      href: job.href,
      source,
      atMs,
    });
  };

  for (const alert of input.alerts) {
    if (!alert.query) continue;
    const since = Date.parse(alert.lastRunAt || "") || Date.parse(alert.createdAt || "") || 0;
    const search = parseSavedSearch(alert.query);
    const strict = Boolean(alert.lastRunAt && Number.isFinite(Date.parse(alert.lastRunAt)));
    for (const job of visible) {
      const atMs = listedAtMs(job) ?? (typeof job.timestamp === "number" ? job.timestamp : 0);
      if (strict ? atMs <= since : atMs < since) continue;
      if (!jobMatchesSavedSearch(job, search)) continue;
      remember(job, "search");
    }
  }

  const companyHits = jobsForCompanyWatch(
    visible.map((job) => ({
      ...job,
      name: job.companyName,
      slug: job.companySlug,
      atMs: listedAtMs(job) ?? (typeof job.timestamp === "number" ? job.timestamp : 0),
    })),
    input.watches,
  );
  for (const job of companyHits) remember(job, found.get(job.id)?.source || "company");

  const ranked = [...found.values()].sort((a, b) => b.atMs - a.atMs);
  const placed = input.alerts.some((alert) => alert.query && alertLocations(parseSavedSearch(alert.query)).length > 0);
  if (placed) return ranked.slice(0, limit);
  const byId = new Map(visible.map((job) => [job.id, job]));
  return preferUnitedStates(
    ranked.map((role) => ({
      ...role,
      location: byId.get(role.id)?.location,
      remote_policy: byId.get(role.id)?.remote_policy,
    })),
  ).slice(0, limit);
}

/** Stored once the account has opened the bell, including when the list was empty. */
export const PAYMENTS_BELL_CLEAR = "payments:clear";

const SEEN_LIMIT = 200;
const SEEN_ID = /^[\w:.-]{1,180}$/;

export function paymentBellKey(payment: { id: string; sessionId?: string | null }) {
  const session = typeof payment.sessionId === "string" ? payment.sessionId.trim() : "";
  return session || payment.id;
}

export function trimSeenIds(ids: string[]) {
  if (ids.length <= SEEN_LIMIT) return ids;
  const clear = ids.includes(PAYMENTS_BELL_CLEAR);
  const rest = ids.filter((id) => id !== PAYMENTS_BELL_CLEAR);
  const kept = rest.slice(-(SEEN_LIMIT - (clear ? 1 : 0)));
  return clear ? [...kept, PAYMENTS_BELL_CLEAR] : kept;
}

export function normalizeSeenIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of ids) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (!SEEN_ID.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return trimSeenIds(out);
}

export function mergeBellSeen(stored: string[], incoming: string[]) {
  const base = normalizeSeenIds(stored);
  const extra = normalizeSeenIds(incoming).filter((id) => !base.includes(id));
  return trimSeenIds([...base, ...extra]);
}

/** Items still unseen. The empty line is listed only before this account has opened the bell. */
export function paymentBellListing<T extends { id: string; sessionId?: string | null }>(payments: T[], seenIds: string[]) {
  const seen = new Set(normalizeSeenIds(seenIds));
  const items = payments.filter((payment) => !seen.has(paymentBellKey(payment)));
  return { items, emptyNotice: items.length === 0 && seen.size === 0 };
}

/** Opening the bell marks every current item seen. A click on each row is not required. */
export function seenIdsAfterBellOpen<T extends { id: string; sessionId?: string | null }>(payments: T[], seenIds: string[]) {
  const listing = paymentBellListing(payments, seenIds);
  const next = normalizeSeenIds(seenIds);
  const seen = new Set(next);
  for (const payment of listing.items) {
    const key = paymentBellKey(payment);
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(key);
  }
  if (!seen.has(PAYMENTS_BELL_CLEAR)) next.push(PAYMENTS_BELL_CLEAR);
  return trimSeenIds(next);
}

/** The bell stays available while alerts are on, including after every current role is read. */
export function alertBellTarget(input: {
  alertOn: boolean;
  roles: Pick<AlertRole, "id" | "source">[];
  seenIds: string[];
}): { show: boolean; href: string | null; count: number } {
  if (!input.alertOn) return { show: false, href: null, count: 0 };
  const seen = new Set(input.seenIds);
  const unseen = input.roles.filter((role) => !seen.has(role.id));
  return { show: true, href: "/jobs", count: unseen.length };
}

export function mergeAlertSeen(seenIds: string[], ids: string[]) {
  return Array.from(new Set([...seenIds, ...ids.map((id) => id.trim()).filter(Boolean)]));
}

/** Jobs still listed after the panel X clears the current notifications. */
export function visibleAlertJobs<T extends { id: string }>(jobs: T[], clearedIds: string[]) {
  if (!clearedIds.length) return jobs;
  const cleared = new Set(clearedIds);
  return jobs.filter((job) => !cleared.has(job.id));
}
