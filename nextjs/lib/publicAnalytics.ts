type AnalyticsEnv = {
  vercelEnv?: string;
  staging?: string;
  nodeEnv?: string;
};

type RedactedEvent = {
  type?: string;
  url: string;
  route?: string | null;
};

const SENSITIVE_PREFIXES = ["/auth", "/account", "/dashboard", "/admin", "/checkout", "/apply"];

export function pathnameOfAnalyticsUrl(url: string): string {
  if (url.startsWith("http://") || url.startsWith("https://")) {
    try {
      return new URL(url).pathname || "/";
    } catch {
      return "/";
    }
  }
  return url.startsWith("/") ? url : `/${url}`;
}

export function isSensitiveAnalyticsPath(url: string): boolean {
  const path = pathnameOfAnalyticsUrl(url);
  return SENSITIVE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/** Production deployments of the live project only. Preview, local, and staging stay out. */
export function shouldCollectPublicAnalytics(env: AnalyticsEnv): boolean {
  return env.vercelEnv === "production" && env.staging !== "1" && env.nodeEnv === "production";
}

/** Drop the query string and hash so tokens, emails, and session ids never leave the page. */
export function redactAnalyticsUrl(url: string): string | null {
  if (!url) return null;
  const withoutHash = url.split("#", 1)[0] ?? "";
  const withoutQuery = withoutHash.split("?", 1)[0]?.trim() ?? "";
  if (!withoutQuery || withoutQuery.includes("@")) return null;
  return withoutQuery;
}

export function redactPageView<T extends RedactedEvent>(event: T): T | null {
  const url = redactAnalyticsUrl(event.url);
  if (!url) return null;
  if (event.type === "event") {
    return { ...event, url: isSensitiveAnalyticsPath(url) ? "/" : url };
  }
  if (isSensitiveAnalyticsPath(url)) return null;
  if (event.route == null || event.route === "") return { ...event, url };
  const route = redactAnalyticsUrl(event.route);
  if (!route || isSensitiveAnalyticsPath(route)) return null;
  return { ...event, url, route };
}
