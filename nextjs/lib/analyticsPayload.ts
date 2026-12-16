import { redactAnalyticsUrl } from "./publicAnalytics";

export type TrackPayload = {
  path: string;
  referrer: string;
  event: string;
  sessionId: string;
  userAgent: string;
  extra: Record<string, string> | null;
};

function cleanPath(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !value.trim()) return fallback;
  return redactAnalyticsUrl(value.split(/[?#]/, 1)[0] || "") || fallback;
}

function cleanExtra(value: unknown): Record<string, string> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const extra: Record<string, string> = {};
  for (const key of ["from", "purpose", "count", "zero"] as const) {
    const raw = (value as Record<string, unknown>)[key];
    if (key === "count" || key === "zero") {
      if (typeof raw === "string" && /^\d{1,6}$/.test(raw)) extra[key] = raw;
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
  return {
    path: cleanPath(record.path, "/"),
    referrer: cleanPath(record.referrer, ""),
    event: /^[a-z0-9_]{1,40}$/.test(event) ? event : "page_view",
    sessionId: typeof record.sessionId === "string" ? record.sessionId.slice(0, 80) : "",
    userAgent: typeof record.userAgent === "string" ? record.userAgent.slice(0, 300) : "",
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
