"use client";

import { authFetch } from "./authFetch";
import { trackFunnel } from "./funnelTrack";
import { trackJobApply } from "./trackJobEvent";

export const APPLY_ROLE_KEY = "cp_apply_role";
export const PREMIUM_APPLY_NOTE = "With an upgrade, Apply opens.";

export function rememberApplyRole(jobId: string) {
  if (typeof window === "undefined" || !jobId) return;
  try {
    sessionStorage.setItem(APPLY_ROLE_KEY, jobId);
  } catch {
    // ignore
  }
}

export function rememberedApplyRole() {
  if (typeof window === "undefined") return "";
  const fromUrl = new URLSearchParams(window.location.search).get("jobId") || "";
  if (fromUrl) return fromUrl;
  try {
    return sessionStorage.getItem(APPLY_ROLE_KEY) || "";
  } catch {
    return "";
  }
}

export function upgradeHref(jobId: string) {
  return `/upgrade?jobId=${encodeURIComponent(jobId)}&feature=apply`;
}

export async function openCandidateApply(args: {
  jobId: string;
  accessToken?: string | null;
  navigate: (href: string) => void;
  onNotice?: (message: string) => void;
}) {
  const jobId = args.jobId.trim();
  if (!jobId) return;
  trackJobApply(jobId);
  rememberApplyRole(jobId);
  if (!args.accessToken) {
    args.navigate(`/auth?from=${encodeURIComponent(upgradeHref(jobId))}`);
    return;
  }
  let data: { url?: string; next?: string; notice?: string } = {};
  let status = 0;
  try {
    const response = await authFetch(`/api/jobs/${encodeURIComponent(jobId)}/apply`, { method: "POST" }, args.accessToken);
    status = response.status;
    data = (await response.json()) as { url?: string; next?: string; notice?: string };
  } catch {
    args.onNotice?.("Apply is not available right now.");
    return;
  }
  if (status >= 500) {
    args.onNotice?.(data.notice || "Apply is not available right now.");
    return;
  }
  if (data.notice) {
    args.onNotice?.(data.notice);
    return;
  }
  if (status === 401 || data.next === "signup") {
    args.navigate(`/auth?from=${encodeURIComponent(upgradeHref(jobId))}`);
    return;
  }
  if (status === 402 || data.next === "plan") {
    trackFunnel("paywall_view", { jobId });
    args.navigate(upgradeHref(jobId));
    return;
  }
  if (typeof data.url === "string" && data.url) {
    trackFunnel("employer_redirect", { jobId });
    window.location.assign(data.url);
    return;
  }
  args.onNotice?.("This role has no apply link.");
}
