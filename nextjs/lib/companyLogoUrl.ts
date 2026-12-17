/** Public logo URLs derived from a company website (no Clearbit). */

export function isAtsHostname(hostname: string): boolean {
  const h = hostname.replace(/^www\./i, "").toLowerCase();
  return (
    h.endsWith("greenhouse.io") ||
    h.endsWith("lever.co") ||
    h.endsWith("ashbyhq.com") ||
    h.endsWith("smartrecruiters.com") ||
    h.endsWith("myworkdayjobs.com") ||
    h.endsWith("workable.com")
  );
}

const DIRECTORY_HOSTS = [
  "linkedin.com",
  "g2.com",
  "crunchbase.com",
  "wikipedia.org",
  "glassdoor.com",
  "indeed.com",
  "wellfound.com",
  "builtin.com",
  "zoominfo.com",
  "owler.com",
  "pitchbook.com",
  "yelp.com",
  "trustpilot.com",
  "facebook.com",
  "instagram.com",
  "x.com",
  "twitter.com",
  "youtube.com",
];

/** A directory, social profile, or ATS host is not the company's own site. */
export function isNotCompanyWebsiteHost(hostname: string): boolean {
  const host = hostname.replace(/^www\./i, "").toLowerCase();
  if (!host || isAtsHostname(host)) return true;
  return DIRECTORY_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export function hostnameFromWebsite(website?: string | null): string | null {
  const raw = (website || "").trim();
  if (!raw || raw === "#" || raw.startsWith("mailto:") || raw.startsWith("/")) return null;
  try {
    const u = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    const host = u.hostname.replace(/^www\./i, "").toLowerCase();
    if (!host || isNotCompanyWebsiteHost(host)) return null;
    return host;
  } catch {
    return null;
  }
}

export function googleFaviconUrl(host: string, size = 128): string {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=${size}`;
}

export function duckDuckGoIconUrl(host: string): string {
  return `https://icons.duckduckgo.com/ip3/${host}.ico`;
}

const UTILITY_HOSTS = [
  "google.com",
  "gstatic.com",
  "googleapis.com",
  "googleusercontent.com",
  "googletagmanager.com",
  "jobpostingtoday.com",
  "e-verify.gov",
  "schema.org",
  "w3.org",
  "cloudflare.com",
  "amazonaws.com",
  "doubleclick.net",
  "sentry.io",
  "statuspage.io",
  "recaptcha.net",
];

function isUtilityHost(hostname: string) {
  return UTILITY_HOSTS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

/** A government or export-control site is never the employer's website. */
export function isGovernmentHost(hostname: string): boolean {
  const host = hostname.replace(/^www\./i, "").toLowerCase();
  return host.endsWith(".gov") || host.endsWith(".mil") || host.endsWith(".gc.ca") || host === "gov" || host === "mil";
}

function brandToken(value: string): string {
  return (value || "").toLowerCase().replace(/&amp;/gi, "").replace(/[^a-z0-9]/g, "");
}

/** The host is this company's own site when a domain label is the company name. */
export function hostMatchesCompany(name: string, host: string): boolean {
  const token = brandToken(name);
  if (token.length < 4) return false;
  const labels = host
    .toLowerCase()
    .split(".")
    .map((label) => label.replace(/-/g, ""))
    .filter((label) => label && label !== "com" && label !== "co" && label !== "io" && label !== "ai" && label !== "www");
  return labels.some((label) => label === token || (token.length >= 5 && label.includes(token)));
}

/**
 * A company site mentioned once, and only when it is that company's domain.
 * A compliance, government, or other external link in the posting is not the employer site.
 */
export function soleCompanyWebsiteFromText(value?: string | null, companyName?: string | null): string | null {
  const hosts = new Set<string>();
  for (const match of String(value || "").matchAll(/https?:\/\/[^\s"'<>]+/gi)) {
    const cleaned = match[0].replace(/&quot;?/gi, "").replace(/[),.;]+$/g, "");
    const host = hostnameFromWebsite(cleaned);
    if (!host || isUtilityHost(host) || isGovernmentHost(host)) continue;
    if (companyName && !hostMatchesCompany(companyName, host)) continue;
    hosts.add(host);
  }
  if (hosts.size !== 1) return null;
  return `https://${[...hosts][0]}`;
}

/**
 * The site shown for a company. A stored government host is replaced only when the
 * company slug is the brand, so a compliance link cannot stay up as the website.
 */
export function acceptedCompanyWebsite(name?: string | null, website?: string | null, slug?: string | null): string | null {
  const host = hostnameFromWebsite(website);
  if (host && !isGovernmentHost(host)) return `https://${host}`;
  const token = brandToken(slug || "");
  const brand = brandToken(name || "");
  if (host && isGovernmentHost(host) && token.length >= 4 && token === brand) return `https://${token}.com`;
  return null;
}

/** Drop a mark that points at a government host. Keep an ATS or company logo. */
export function logoForCompany(logo?: string | null, website?: string | null): string {
  const raw = (logo || "").trim();
  const pointed = logoPointsAtHost(raw);
  const site = hostnameFromWebsite(website);
  if (raw && pointed && isGovernmentHost(pointed)) return site ? publicLogoUrlForWebsite(site) || "" : "";
  return raw;
}

/** Favicons and icons that point at a host, including search-engine icons. */
export function logoPointsAtHost(url?: string | null): string | null {
  const raw = (url || "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    const domain = parsed.searchParams.get("domain") || parsed.searchParams.get("url") || "";
    if (domain) {
      const host = hostnameFromWebsite(domain.startsWith("http") ? domain : `https://${domain}`);
      if (host) return host;
    }
    const duck = parsed.pathname.match(/\/ip3\/([^/]+)\.ico$/i);
    if (duck) return duck[1].replace(/^www\./i, "").toLowerCase();
    return parsed.hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

export function publicLogoUrlForWebsite(website?: string | null): string | null {
  const host = hostnameFromWebsite(website);
  if (!host) return null;
  return googleFaviconUrl(host);
}

/** The company mark SmartRecruiters serves on the live posting, not a social preview. */
export function isSmartRecruitersCompanyLogo(url?: string | null): boolean {
  const raw = (url || "").trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    return host === "c.smartrecruiters.com" && parsed.pathname.includes("company-logo");
  } catch {
    return false;
  }
}

/** The square mark or wordmark Ashby shows above the employer's own posting. */
export function isAshbyOrgLogo(url?: string | null): boolean {
  const raw = (url || "").trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    return host === "app.ashbyhq.com" && /^\/api\/images\/org-theme-(?:logo|wordmark)\//.test(parsed.pathname);
  } catch {
    return false;
  }
}

/** A site icon or search favicon. The ATS posting logo is a better mark when we have one. */
export function isWeakCompanyLogo(url?: string | null): boolean {
  const raw = (url || "").trim();
  if (!raw || isGenericHostedIcon(raw)) return true;
  const value = raw.toLowerCase();
  return /apple-touch-icon|apple-icon|\/favicon(?:\.ico)?(?:$|\?)/.test(value);
}

/** A favicon from a search engine, used only when the employer has not given a logo. */
export function isGenericHostedIcon(url?: string | null): boolean {
  const raw = (url || "").trim();
  if (!raw) return false;
  try {
    const host = new URL(raw).hostname.replace(/^www\./i, "").toLowerCase();
    return host === "google.com" || host.endsWith(".google.com") || host === "gstatic.com" || host.endsWith("duckduckgo.com");
  } catch {
    return false;
  }
}

/** A favicon or image that points at G2, LinkedIn, or another directory is not the company logo. */
export function isDirectoryLogo(url?: string | null): boolean {
  const raw = (url || "").trim();
  if (!raw || isAshbyOrgLogo(raw) || isSmartRecruitersCompanyLogo(raw)) return false;
  try {
    const parsed = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    const domain = parsed.searchParams.get("domain") || "";
    if (domain && isNotCompanyWebsiteHost(domain)) return true;
    const host = parsed.hostname.replace(/^www\./i, "");
    if (host === "google.com" || host.endsWith(".google.com") || host.endsWith("duckduckgo.com")) return false;
    return isNotCompanyWebsiteHost(host);
  } catch {
    return false;
  }
}

export function officialWebsiteUrl(website?: string | null): string | null {
  const host = hostnameFromWebsite(website);
  if (!host) return null;
  return `https://${host}`;
}

export function isSocialPreviewImage(url?: string | null): boolean {
  const value = (url || "").toLowerCase();
  return (
    value.includes("custom-agents-og") ||
    /(?:^|[/_.-])(?:og|opengraph|twitter|social)[-_](?:image|card)/.test(value) ||
    /\/og\.(png|jpe?g|webp)(?:$|\?)/.test(value)
  );
}

export function chooseDisplayedLogo(candidates: Array<string | null | undefined>, website?: string | null): string | null {
  for (const item of candidates) {
    const value = (item || "").trim();
    if (!value || isSocialPreviewImage(value)) continue;
    return value;
  }
  return publicLogoUrlForWebsite(website);
}

/** Greenhouse, Ashby, and Lever board tokens. A dot is a real token (kraken.com, far.ai), not a path. */
export function isAtsBoardToken(token: string): boolean {
  const value = token.trim();
  if (!value || value.includes("..") || value.startsWith(".") || value.endsWith(".")) return false;
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value);
}

/** The logo image shown on a Greenhouse or Lever board page. Other preview images are ignored. */
export function atsBoardFromApplyUrl(value: string): { provider: "greenhouse" | "lever" | "ashby" | "smartrecruiters"; token: string; pageUrl: string } | null {
  try {
    const url = new URL(value.startsWith("http") ? value : `https://${value}`);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();
    const token = url.pathname.split("/").filter(Boolean)[0] || "";
    if (!isAtsBoardToken(token)) return null;
    if (host.endsWith("greenhouse.io")) return { provider: "greenhouse", token, pageUrl: `https://job-boards.greenhouse.io/${token}` };
    if (host.endsWith("lever.co")) return { provider: "lever", token, pageUrl: `https://jobs.lever.co/${token}` };
    if (host.endsWith("ashbyhq.com")) return { provider: "ashby", token, pageUrl: `https://jobs.ashbyhq.com/${token}` };
    if (host === "jobs.smartrecruiters.com" && token !== "external-referrals" && token !== "oneclick-ui") {
      return { provider: "smartrecruiters", token, pageUrl: `${url.origin}${url.pathname}`.replace(/\/+$/, "") };
    }
    return null;
  } catch {
    return null;
  }
}

export function boardLogoFromHtml(html: string): string | null {
  const og = String(html || "").match(/property="og:image" content="([^"]+)"/i)?.[1] || "";
  const image = String(html || "").match(/<img[^>]+alt="[^"]*logo[^"]*"[^>]*>/i)?.[0] || "";
  const src = image.match(/src="([^"]+)"/i)?.[1] || "";
  for (const candidate of [src, og]) {
    const value = candidate.trim();
    if (!value) continue;
    try {
      const host = new URL(value).hostname.replace(/^www\./i, "").toLowerCase();
      if (host.endsWith("greenhouse.io") || host.startsWith("lever-client-logos.")) return value;
      if (isSmartRecruitersCompanyLogo(value.replace(/&amp;/g, "&"))) return value.replace(/&amp;/g, "&");
    } catch {
      continue;
    }
  }
  return null;
}

export function publicLogoFallbacks(website?: string | null): string[] {
  const host = hostnameFromWebsite(website);
  if (!host) return [];
  return [googleFaviconUrl(host, 128), duckDuckGoIconUrl(host), `https://${host}/favicon.ico`];
}
