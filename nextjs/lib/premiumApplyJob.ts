import { displayJobTitle } from "./displayTitle";
import { formatJobSalary, listingPayIsZero } from "./formatSalary";
import { createJobSlug } from "./jobs";
import { isOnNicheJob } from "./nicheScope";
import type { Job } from "../types";

const JOB_ID = /^[A-Za-z0-9_-]{1,80}$/;

export const PREMIUM_FEATURES = ["apply", "alerts", "matching", "search"] as const;
export type PremiumFeature = (typeof PREMIUM_FEATURES)[number];
export const PREMIUM_FEATURE_KEY = "cp_premium_feature";

export const PREMIUM_FEATURE_COPY: Record<PremiumFeature, { label: string; title: string; text: string; returnTo: string }> = {
  apply: {
    label: "Apply",
    title: "Apply for this role",
    text: "Apply is on the company site. With an upgrade, Apply opens.",
    returnTo: "/jobs",
  },
  alerts: {
    label: "Instant alerts",
    title: "Instant alerts",
    text: "Premium sends instant matches from saved filters, and those stop when the membership ends. A free account gets one email on Tuesday.",
    returnTo: "/alerts",
  },
  matching: {
    label: "Job matches",
    title: "Personalized job matches",
    text: "Compass keeps the search you saved and shows the matching public roles.",
    returnTo: "/onboard/matches",
  },
  search: {
    label: "Saved search",
    title: "Save search time",
    text: "A free account saves one search. Premium keeps that search and sends instant matches from saved filters until the membership ends.",
    returnTo: "/jobs",
  },
};

export type PremiumApplyRole = {
  id: string;
  title: string;
  company: string;
  pay: string | null;
  href: string;
};

export function premiumJobId(value?: string | null) {
  const jobId = (value || "").trim();
  return JOB_ID.test(jobId) ? jobId : "";
}

export function premiumFeature(value?: string | null): PremiumFeature | "" {
  const feature = (value || "").trim();
  return (PREMIUM_FEATURES as readonly string[]).includes(feature) ? (feature as PremiumFeature) : "";
}

export function premiumUpgradePath(jobId?: string | null, feature?: string | null) {
  const id = premiumJobId(jobId);
  const nextFeature = premiumFeature(feature) || (id ? "apply" : "");
  const params = new URLSearchParams();
  if (id) params.set("jobId", id);
  if (nextFeature) params.set("feature", nextFeature);
  const query = params.toString();
  return query ? `/upgrade?${query}` : "/upgrade";
}

export function rememberPremiumFeature(feature?: string | null) {
  const next = premiumFeature(feature);
  if (typeof window === "undefined" || !next) return;
  try {
    sessionStorage.setItem(PREMIUM_FEATURE_KEY, next);
  } catch {
    // ignore
  }
}

export function rememberedPremiumFeature() {
  if (typeof window === "undefined") return "";
  const fromUrl = premiumFeature(new URLSearchParams(window.location.search).get("feature"));
  if (fromUrl) return fromUrl;
  try {
    return premiumFeature(sessionStorage.getItem(PREMIUM_FEATURE_KEY));
  } catch {
    return "";
  }
}

export function premiumFeatureReturnPath(feature?: string | null, jobHref?: string | null) {
  const next = premiumFeature(feature);
  if (next === "apply" && jobHref) return jobHref;
  if (next) return PREMIUM_FEATURE_COPY[next].returnTo;
  return jobHref || "";
}

function publicPay(job: Job) {
  if (listingPayIsZero(job)) return null;
  const pay = formatJobSalary(job).trim();
  if (!pay || pay === "Salary listed") return null;
  return pay;
}

export function premiumApplyRoleFromJob(job: Job | null | undefined): PremiumApplyRole | null {
  if (!job?.id || !job.title) return null;
  if (job.status && job.status !== "published") return null;
  if (!isOnNicheJob(job) || listingPayIsZero(job)) return null;
  return {
    id: job.id,
    title: displayJobTitle(job.title),
    company: (job.company || "").trim(),
    pay: publicPay(job),
    href: `/jobs/${createJobSlug({ id: job.id, title: job.title })}`,
  };
}
