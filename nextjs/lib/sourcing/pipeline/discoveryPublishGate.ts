import { isOnNicheJob } from "../../nicheScope";
import { parsePlaceText } from "../../placeCatalog";
import { payBoundsAreZero } from "../normalization/salary";
import { hybridPostingConflict, workModeDecision } from "../../workMode";

type DiscoveryJob = {
  title?: string | null;
  location_text?: string | null;
  remote_policy?: string | null;
  description_clean?: string | null;
};

function remoteConflictsWithPosting(description: string) {
  return /\bhybrid work model\b|\bapproach to hybrid\b|\bhybrid working\b|\bin-office expectations\b/i.test(description);
}

/** Auto-publish floor. Below this, a USD role is not the salary-first board. */
export const MIN_USD_ANNUAL_PAY = 60_000;

export function annualizedUsdPay(
  min: number | null | undefined,
  max: number | null | undefined,
  period: string | null | undefined,
  currency: string | null | undefined,
): number | null {
  if ((currency || "").trim().toUpperCase() !== "USD") return null;
  const lo = typeof min === "number" ? min : typeof max === "number" ? max : null;
  const hi = typeof max === "number" ? max : typeof min === "number" ? min : null;
  if (lo == null || hi == null) return null;
  const mid = (lo + hi) / 2;
  const unit = (period || "").toLowerCase();
  if (unit.includes("hour")) return mid * 2080;
  if (unit.includes("day")) return mid * 260;
  if (unit.includes("month")) return mid * 12;
  if (unit.includes("year") || unit.includes("annual")) return mid;
  return null;
}

export function payBelowBoard(job: {
  salary_amount_min?: number | null;
  salary_amount_max?: number | null;
  salary_period?: string | null;
  salary_currency?: string | null;
}): boolean {
  const annual = annualizedUsdPay(job.salary_amount_min, job.salary_amount_max, job.salary_period, job.salary_currency);
  return annual != null && annual < MIN_USD_ANNUAL_PAY;
}

/** Employer sent 0. This does not change the USD floor or a real non-USD band. */
export function payIsZero(job: { salary_amount_min?: number | null; salary_amount_max?: number | null }): boolean {
  return payBoundsAreZero(job.salary_amount_min, job.salary_amount_max);
}

function geoRestrictionMissingFromLocation(location: string, description: string) {
  if (!/not eligible to be hired in\s+\S/i.test(description)) return false;
  return !/not eligible/i.test(location);
}

const TALENT_POOL = /\btalent pool\b|\btalent community\b|\bgeneral interest\b|\bopen application\b|\bexpression of interest\b/i;

/** Hybrid needs a country on the location line. The country does not have to be the United States. */
function confirmedHybridCountry(location: string | null | undefined, remotePolicy: string | null | undefined) {
  return parsePlaceText(`${location || ""} ${remotePolicy || ""}`).countries.length > 0;
}

/** Shared gate for Greenhouse, Ashby, Lever, and Discovery, including a later reopen. */
export function discoveryMarketBlockers(job: DiscoveryJob): string[] {
  const description = job.description_clean || "";
  const location = job.location_text || "";
  const decision = workModeDecision({
    title: job.title,
    remotePolicy: job.remote_policy,
    location: job.location_text,
    description,
  });
  const mode = decision.mode;
  const reasons: string[] = [];
  if (decision.conflict) reasons.push("work_mode_conflict");
  else if (mode === "Onsite") reasons.push("onsite_only");
  else if (mode !== "Remote" && mode !== "Hybrid") reasons.push("remote_unconfirmed");
  if (!decision.conflict && mode === "Remote" && remoteConflictsWithPosting(description)) reasons.push("work_mode_conflict");
  if (!decision.conflict && mode === "Hybrid" && hybridPostingConflict(description)) reasons.push("work_mode_conflict");
  if (mode === "Hybrid" && !confirmedHybridCountry(job.location_text, job.remote_policy)) {
    reasons.push("geo_unconfirmed");
  }
  if ((mode === "Remote" || mode === "Hybrid") && geoRestrictionMissingFromLocation(location, description)) {
    reasons.push("geo_restriction");
  }
  return reasons;
}

/** A stored skip is waiting on this change when outside_us was the market block and the current gate is clear. */
export function waitingOnClearedHybridMarket(job: DiscoveryJob & { publish_notes?: string | null }) {
  if (!/\boutside_us\b/.test(job.publish_notes || "")) return false;
  return discoveryMarketBlockers(job).length === 0;
}

/**
 * A role skipped only for being outside the US can be published again.
 * Talent pools, off-niche titles, and rows without a confirmed salary stay skipped.
 */
export function clearedForWorldwideRepublish(
  job: DiscoveryJob & {
    publish_notes?: string | null;
    salary_present?: boolean | null;
    salary_amount_min?: number | null;
    salary_amount_max?: number | null;
    salary_currency?: string | null;
  },
) {
  if (!waitingOnClearedHybridMarket(job)) return false;
  if (TALENT_POOL.test(job.title || "")) return false;
  if (!isOnNicheJob({ title: job.title, category: null, description: job.description_clean })) return false;
  if (job.salary_present !== true) return false;
  if (job.salary_amount_min == null && job.salary_amount_max == null) return false;
  if (payIsZero(job)) return false;
  if (!String(job.salary_currency || "").trim()) return false;
  return true;
}

export function discoverySourceKey(sourceType: string | null | undefined, identifier: string | null | undefined) {
  const type = (sourceType || "").trim().toLowerCase();
  const id = (identifier || "").trim().toLowerCase();
  if (!type || !id) return "";
  return `${type}:${id}`;
}
