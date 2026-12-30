import { redactAnalyticsUrl } from "./publicAnalytics";
import { sanitizeUtmToken } from "./visitClassify";

const ALLOWED_EVENTS = new Set([
  "page_view",
  "signup_started",
  "signup_modal_view",
  "signup_completed",
  "compass_popup_view",
  "compass_popup_close",
  "compass_popup_click",
  "compass_popup_complete",
  "compass_popup_signup",
  "apply_click",
  "checkout_started",
  "premium_click",
  "paywall_view",
  "offer_view",
  "plan_select",
  "offer_expiry",
  "purchase",
  "continue_free",
  "employer_redirect",
  "search_limit_reached",
]);

export type TrackPayload = {
  path: string;
  referrer: string;
  event: string;
  sessionId: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  extra: Record<string, string> | null;
};

function cleanPath(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !value.trim()) return fallback;
  return redactAnalyticsUrl(value.split(/[?#]/, 1)[0] || "") || fallback;
}

function cleanExtra(value: unknown): Record<string, string> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const extra: Record<string, string> = {};
  for (const key of ["from", "purpose", "count", "zero", "jobId", "interval"] as const) {
    const raw = (value as Record<string, unknown>)[key];
    if (key === "count" || key === "zero") {
      if (typeof raw === "string" && /^\d{1,6}$/.test(raw)) extra[key] = raw;
      continue;
    }
    if (key === "jobId") {
      if (typeof raw === "string" && /^[a-zA-Z0-9-]{8,80}$/.test(raw)) extra[key] = raw;
      continue;
    }
    if (typeof raw === "string" && /^[a-z0-9_]{1,40}$/.test(raw)) extra[key] = raw;
  }
  return Object.keys(extra).length ? extra : null;
}

export function sanitizeTrackPayload(body: unknown): TrackPayload | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  const event = typeof record.event === "string" ? record.event.trim() : "";
  const allowed = ALLOWED_EVENTS.has(event) ? event : event ? "" : "page_view";
  if (!allowed) return null;
  return {
    path: cleanPath(record.path, "/"),
    referrer: cleanPath(record.referrer, ""),
    event: allowed,
    sessionId: typeof record.sessionId === "string" ? record.sessionId.slice(0, 80) : "",
    utmSource: sanitizeUtmToken(typeof record.utmSource === "string" ? record.utmSource : ""),
    utmMedium: sanitizeUtmToken(typeof record.utmMedium === "string" ? record.utmMedium : ""),
    utmCampaign: sanitizeUtmToken(typeof record.utmCampaign === "string" ? record.utmCampaign : ""),
    extra: cleanExtra(record.extra),
  };
}

export function readTrackBody(text: string): TrackPayload | null {
  if (!text.trim()) return null;
  try {
    return sanitizeTrackPayload(JSON.parse(text));
  } catch {
    return null;
  }
}
