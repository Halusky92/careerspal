import { applyProbeFromStatus, isClosedApplyCopy, type ApplyProbeResult } from "./applyLinkHealth";

export function greenhouseApplyRedirectGone(finalUrl?: string | null) {
  const value = (finalUrl || "").toLowerCase();
  return value.includes("error=true");
}

export function workableApplyRedirectGone(finalUrl?: string | null) {
  const value = (finalUrl || "").trim();
  if (!value) return false;
  try {
    const url = new URL(value);
    return (url.searchParams.get("not_found") || "").toLowerCase() === "true";
  } catch {
    return /[?&]not_found=true(?:&|$)/i.test(value);
  }
}

function compactHtml(text: string) {
  return text.replace(/\s+/g, "").toLowerCase();
}

export function applyPageHasListingContent(args: {
  text?: string | null;
  jobId?: string | null;
  title?: string | null;
}) {
  const text = args.text || "";
  if (!text) return false;
  const low = text.toLowerCase();
  const compact = compactHtml(text);
  const jobId = (args.jobId || "").trim().toLowerCase();
  const title = (args.title || "").trim().toLowerCase();
  if (compact.includes('"@type":"jobposting"') || low.includes("jobposting")) return true;
  if (compact.includes('"posting":{')) return true;
  if (low.includes("posting-page") || low.includes("application-page") || low.includes("posting-headline")) return true;
  if (low.includes("apply for this job") || low.includes("submit your application")) return true;
  if (jobId && low.includes(jobId) && (low.includes("responsibilities") || low.includes("requirements") || low.includes("apply"))) {
    return true;
  }
  if (title.length >= 8 && low.includes(title) && (low.includes("jobposting") || low.includes("posting"))) return true;
  return false;
}

export function applyPageLooksGenericOrSoftGone(args: {
  finalUrl?: string | null;
  text?: string | null;
  jobId?: string | null;
}) {
  if (greenhouseApplyRedirectGone(args.finalUrl) || workableApplyRedirectGone(args.finalUrl)) return true;
  const text = args.text || "";
  const low = text.toLowerCase();
  const compact = compactHtml(text);
  if (compact.includes('"posting":null')) return true;
  if (/<title>\s*jobs\s*<\/title>/i.test(text) && !applyPageHasListingContent(args)) return true;
  if (low.includes("current openings") && workableApplyRedirectGone(args.finalUrl)) return true;
  const jobId = (args.jobId || "").trim().toLowerCase();
  try {
    const finalUrl = new URL(args.finalUrl || "");
    const path = finalUrl.pathname.toLowerCase().replace(/\/+$/, "") || "/";
    const listPaths = new Set(["/", "/jobs", "/careers", "/company/careers/roles", "/jobs/search", "/careers/search"]);
    if (listPaths.has(path) && jobId && !path.includes(jobId) && !(finalUrl.searchParams.get("gh_jid") || "").toLowerCase().includes(jobId)) {
      return true;
    }
  } catch {
    // Keep the page unclassified when the final URL is not usable.
  }
  return false;
}

export function wrapperApplyConfirmsGone(args: {
  storedUrl: string;
  finalUrl?: string | null;
  jobId: string;
  atsGone: boolean;
}) {
  if (!args.atsGone) return false;
  const jobId = (args.jobId || "").trim().toLowerCase();
  if (!jobId) return false;
  let stored: URL;
  let finalUrl: URL;
  try {
    stored = new URL(args.storedUrl);
    finalUrl = new URL(args.finalUrl || args.storedUrl);
  } catch {
    return false;
  }
  const storedHost = stored.hostname.replace(/^www\./, "").toLowerCase();
  const finalPath = finalUrl.pathname.toLowerCase();
  const storedIsAts =
    storedHost.endsWith("greenhouse.io") ||
    storedHost.endsWith("ashbyhq.com") ||
    storedHost.includes("lever.co") ||
    storedHost.includes("smartrecruiters.com") ||
    storedHost.includes("workable.com");
  if (storedIsAts) return false;
  if (finalPath.includes(`/listing/`) && finalPath.includes(jobId)) return false;
  if (finalPath.includes(`/jobs/${jobId}`) || finalPath.includes(`/roles/${jobId}`) || finalPath.endsWith(`/${jobId}`)) {
    return false;
  }
  if (greenhouseApplyRedirectGone(args.finalUrl)) return true;
  if (workableApplyRedirectGone(args.finalUrl)) return true;
  if (
    storedHost.includes("stripe.com") &&
    (finalPath.includes("/jobs/search") || finalPath.includes("/careers/search") || finalPath === "/jobs" || finalPath === "/jobs/")
  ) {
    return true;
  }
  if (storedHost.includes("samsara.com") && /\/careers\/roles\/?$/.test(finalPath)) return true;
  return !finalPath.includes(jobId) && !(finalUrl.searchParams.get("gh_jid") || "").includes(jobId);
}

export function applyProbeFromPage(args: {
  status: number;
  finalUrl?: string | null;
  text?: string | null;
}): ApplyProbeResult | null {
  const statusProbe = applyProbeFromStatus(args.status);
  if (statusProbe) return statusProbe;
  if (greenhouseApplyRedirectGone(args.finalUrl)) {
    return { ok: false, dead: true, reason: "greenhouse error redirect" };
  }
  if (workableApplyRedirectGone(args.finalUrl)) {
    return { ok: false, dead: true, reason: "workable not_found redirect" };
  }
  if (args.text && isClosedApplyCopy(args.text)) {
    return { ok: false, dead: true, reason: "closed copy" };
  }
  return null;
}
