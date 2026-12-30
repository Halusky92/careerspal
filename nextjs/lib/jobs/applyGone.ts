import { applyProbeFromStatus, isClosedApplyCopy, type ApplyProbeResult } from "./applyLinkHealth";

export function greenhouseApplyRedirectGone(finalUrl?: string | null) {
  const value = (finalUrl || "").toLowerCase();
  return value.includes("error=true");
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
  if (args.text && isClosedApplyCopy(args.text)) {
    return { ok: false, dead: true, reason: "closed copy" };
  }
  return null;
}
