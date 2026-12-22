import { createHash } from "crypto";

const CRAWLER =
  /googlebot|google-inspectiontool|storebot-google|bingbot|bingpreview|duckduckbot|yandex(?:bot|images)|baiduspider|applebot|slurp|ia_archiver/i;

const BOT =
  /bot|crawler|spider|crawling|facebookexternalhit|whatsapp|telegram|preview|lighthouse|headless|pingdom|uptimerobot|ahrefs|semrush|gptbot|claudebot|bytespider|curl|wget|python-requests|scrapy|httpclient|go-http-client/i;

export type TrafficKind = "human" | "crawler" | "bot";

export const VISIT_SOURCES = ["google", "linkedin", "reddit", "bing", "direct", "referral", "other"] as const;
export type VisitSource = (typeof VISIT_SOURCES)[number];

export const visitSourceLabel = (source: string) => {
  switch (source) {
    case "google":
      return "Google";
    case "linkedin":
      return "LinkedIn";
    case "reddit":
      return "Reddit";
    case "bing":
      return "Bing";
    case "direct":
      return "Direct";
    case "referral":
      return "Referral";
    case "other":
      return "Other";
    default:
      return source;
  }
};

/** Request header only. A JSON body user agent is never used for this decision. */
export function requestUserAgent(request: Request) {
  return (request.headers.get("user-agent") || "").trim().slice(0, 300);
}

export function classifyTrafficAgent(userAgent?: string | null): TrafficKind {
  const ua = (userAgent || "").trim();
  if (ua.length < 12) return "bot";
  if (CRAWLER.test(ua)) return "crawler";
  if (BOT.test(ua)) return "bot";
  return "human";
}

export function isCountedHuman(userAgent?: string | null) {
  return classifyTrafficAgent(userAgent) === "human";
}

export function hashAnalyticsValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function visitorKeyFrom(sessionId?: string | null, ip?: string | null) {
  const session = String(sessionId || "").trim();
  if (/^[a-zA-Z0-9_-]{8,80}$/.test(session)) {
    return hashAnalyticsValue(`s:${session}`).slice(0, 32);
  }
  const address = String(ip || "").trim();
  if (address && address !== "unknown") {
    return hashAnalyticsValue(`i:${address}`).slice(0, 32);
  }
  return "";
}

export function sanitizeUtmToken(value?: string | null) {
  const token = String(value || "")
    .trim()
    .toLowerCase()
    .slice(0, 40);
  return /^[a-z0-9._-]{1,40}$/.test(token) ? token : "";
}

export function countryFromHeaders(headers: Headers) {
  const raw = (headers.get("x-vercel-ip-country") || headers.get("cf-ipcountry") || "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(raw) ? raw : "ZZ";
}

const hostOf = (referrer?: string | null) => {
  const value = String(referrer || "").trim();
  if (!value) return "";
  try {
    return new URL(value).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

const sourceFromToken = (token: string): VisitSource | null => {
  if (!token) return null;
  if (token.includes("google")) return "google";
  if (token.includes("linkedin") || token === "lnkd" || token.includes("lnkd.in")) return "linkedin";
  if (token.includes("reddit")) return "reddit";
  if (token.includes("bing")) return "bing";
  return "other";
};

const sourceFromHost = (host: string): VisitSource | null => {
  if (!host) return null;
  if (host === "google.com" || host.endsWith(".google.com") || host.includes(".google.")) return "google";
  if (host === "linkedin.com" || host.endsWith(".linkedin.com") || host === "lnkd.in") return "linkedin";
  if (host === "reddit.com" || host.endsWith(".reddit.com") || host === "redd.it") return "reddit";
  if (host === "bing.com" || host.endsWith(".bing.com")) return "bing";
  if (host.includes("careerspal.com") || host === "localhost" || host.endsWith(".localhost")) return null;
  return "referral";
};

export function classifyVisitSource(input: {
  referrer?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
}): VisitSource {
  const utm = sanitizeUtmToken(input.utmSource) || sanitizeUtmToken(input.utmMedium);
  const fromUtm = sourceFromToken(utm);
  if (fromUtm) return fromUtm;
  const host = hostOf(input.referrer);
  const fromHost = sourceFromHost(host);
  if (fromHost) return fromHost;
  return "direct";
}

export function clientIpFromRequest(request: Request) {
  const realIp = request.headers.get("x-real-ip")?.trim() || "";
  if (realIp && realIp.length <= 64 && !realIp.includes(",") && /^[\da-f:.]+$/i.test(realIp)) {
    return realIp;
  }
  const forwarded = request.headers.get("x-forwarded-for") || "";
  const first = forwarded.split(",")[0]?.trim() || "";
  if (first && first.length <= 64 && /^[\da-f:.]+$/i.test(first)) return first;
  return "unknown";
}
