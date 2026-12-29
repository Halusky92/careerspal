import { createHash } from "crypto";

import { AGGREGATOR_TOKENS } from "../sourcing/discovery/jobfirst";
import { payBelowBoard } from "../sourcing/pipeline/discoveryPublishGate";
import { currencyAcceptedForPublishList, currencyNeedsSeparateReview } from "./currency";

export type ApplyProbeLike = {
  ok?: boolean;
  dead?: boolean;
  reason?: string | null;
};

export type QualityOffer = {
  ats?: string | null;
  slug?: string | null;
  company?: string | null;
  title?: string | null;
  description?: string | null;
  applyUrl?: string | null;
  jobUrl?: string | null;
  location?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  salaryPeriod?: string | null;
  salaryTextRaw?: string | null;
  department?: string | null;
  applyProbe?: ApplyProbeLike | null;
};

const YEAR_SALARY_CEILING = 800_000;
const YEAR_SALARY_FLOOR = 20_000;

const HR_TITLE =
  /\b((human resources|hr)\s+(operations|ops)|people operations|people ops|hris)\b/i;

const HR_DUTY =
  /\b(hris|human resources|onboarding|offboarding|hr reporting|employee relations|benefits administration|people operations|daily hr|hr support|hr operations)\b/i;

const NICHE_DUTY =
  /\b(revenue operations|sales operations|sales ops|marketing operations|product operations|business operations|go-to-market|\bgtm\b|deal desk|salesforce|forecasting|business systems|internal tools|workflow automation|process automation|chief of staff|revops|integrations)\b/i;

const OFF_NICHE_DUTY =
  /\b(f-35|lightning ii|secret clearance|active secret|security\s*&\s*it|defense program|defence program|requirements discovery for (?:an? )?(?:defense|defence|aviation))\b/i;

const PARTNER_LISTING =
  /\blisted on behalf of a partner company\b|\bon behalf of a partner\b|\bpartner company\b/i;

const ORIGINAL_EMPLOYER =
  /\b(?:original employer|hiring company|this role is (?:with|at)|the employer is|company:\s*[A-Z][\w.&' -]{1,60})\b/i;

function plain(value?: string | null) {
  return (value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function hostOf(url?: string | null) {
  try {
    return new URL((url || "").trim()).host.toLowerCase();
  } catch {
    return "";
  }
}

function pathOf(url?: string | null) {
  try {
    return new URL((url || "").trim()).pathname.toLowerCase();
  } catch {
    return (url || "").toLowerCase();
  }
}

export function isAggregatorBoard(offer: { ats?: string | null; slug?: string | null; company?: string | null }) {
  const slug = (offer.slug || "").trim().toLowerCase();
  const company = (offer.company || "").trim().toLowerCase();
  return AGGREGATOR_TOKENS.has(slug) || AGGREGATOR_TOKENS.has(company) || company === "jobgether" || slug === "jobgether";
}

export function confirmedOriginalEmployer(offer: QualityOffer) {
  if (!isAggregatorBoard(offer)) return (offer.company || "").trim() || null;
  const description = plain(offer.description);
  if (PARTNER_LISTING.test(description) && !ORIGINAL_EMPLOYER.test(description)) return null;
  const named = description.match(/\b(?:original employer|hiring company|employer)\s*[:\-]\s*([A-Z][\w.&' -]{1,60})/i);
  if (named?.[1] && !/jobgether|partner company/i.test(named[1])) return named[1].trim();
  return null;
}

export function hasDirectEmployerApplyUrl(offer: QualityOffer) {
  const apply = (offer.applyUrl || "").trim();
  if (!apply || apply === "#") return false;
  if (!isAggregatorBoard(offer)) return true;
  const host = hostOf(apply);
  const path = pathOf(apply);
  if (!host) return false;
  if (host.includes("lever.co") && path.includes("/jobgether/")) return false;
  if (host.includes("jobgether")) return false;
  const employer = confirmedOriginalEmployer(offer);
  if (!employer) return false;
  const token = employer.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const haystack = `${host}${path}`.replace(/[^a-z0-9]+/g, "");
  return Boolean(token) && haystack.includes(token.slice(0, Math.min(token.length, 8)));
}

export function malformedSalaryText(raw?: string | null) {
  const text = raw || "";
  return /\$\s*\d{1,3}(?:,\d{3})*,\d{4,}\b/.test(text) || /\$\s*\d+,\d{4,}\b/.test(text);
}

export function misparsedSalary(offer: QualityOffer) {
  if (malformedSalaryText(offer.salaryTextRaw)) return true;
  const period = (offer.salaryPeriod || "year").toLowerCase();
  const min = typeof offer.salaryMin === "number" ? offer.salaryMin : null;
  const max = typeof offer.salaryMax === "number" ? offer.salaryMax : null;
  if (period.includes("year") || period.includes("annual") || !offer.salaryPeriod) {
    if (min != null && min > YEAR_SALARY_CEILING) return true;
    if (max != null && max > YEAR_SALARY_CEILING) return true;
    if (min != null && min > 0 && min < YEAR_SALARY_FLOOR && max != null && max > YEAR_SALARY_CEILING) return true;
  }
  if (min != null && max != null && min > 0 && max / min >= 8 && max > YEAR_SALARY_CEILING) return true;
  return false;
}

export function applyUrlConfirmedAvailable(probe?: ApplyProbeLike | null) {
  if (!probe) return false;
  if (probe.dead) return false;
  const reason = (probe.reason || "").trim().toLowerCase();
  return reason === "ok" || reason === "skip";
}

export function applyProbeNeedsRecheck(probe?: ApplyProbeLike | null) {
  if (!probe) return true;
  if (probe.dead) return false;
  const reason = (probe.reason || "").trim().toLowerCase();
  if (reason === "ok" || reason === "skip") return false;
  return /temporary\s*403|\b403\b|temporary\s*401|temporary\s*408|temporary\s*429|status 5\d\d|fetch error/.test(reason) || probe.ok === true;
}

export function hrOperationsByDuties(offer: QualityOffer) {
  const title = offer.title || "";
  const description = `${offer.department || ""} ${plain(offer.description)}`;
  if (HR_TITLE.test(title) || /\bhuman resources\b/i.test(title)) return true;
  const hrHits = description.match(new RegExp(HR_DUTY.source, "gi")) || [];
  const nicheHits = description.match(new RegExp(NICHE_DUTY.source, "gi")) || [];
  if (/\bhuman resources\b/i.test(offer.department || "") && hrHits.length >= 2 && nicheHits.length === 0) return true;
  if (hrHits.length >= 3 && nicheHits.length === 0) return true;
  return false;
}

export function outsideOperationsNicheByDuties(offer: QualityOffer) {
  if (hrOperationsByDuties(offer)) return true;
  const description = plain(offer.description);
  if (!description) return false;
  if (OFF_NICHE_DUTY.test(description) && !NICHE_DUTY.test(description)) return true;
  if (OFF_NICHE_DUTY.test(`${offer.title || ""} ${description}`) && /\b(systems analyst|security)\b/i.test(offer.title || "")) {
    return !NICHE_DUTY.test(description);
  }
  return false;
}

export function descriptionDutyHash(description?: string | null) {
  const text = plain(description).toLowerCase();
  if (!text) return "";
  return createHash("sha256").update(text).digest("hex");
}

export function cityVariantGroupKey(offer: {
  company?: string | null;
  title?: string | null;
  description?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
}) {
  const company = (offer.company || "").trim().toLowerCase();
  const title = (offer.title || "")
    .toLowerCase()
    .replace(/[,|/–-]\s*(chicago|dallas|new york|san francisco|austin|seattle|boston|denver|atlanta|remote).*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!company || !title) return "";
  const duty = descriptionDutyHash(offer.description);
  if (duty) return `${company}::${title}::${duty}`;
  const pay = [offer.salaryMin ?? "", offer.salaryMax ?? "", (offer.salaryCurrency || "").toUpperCase()].join("|");
  return `${company}::${title}::${pay}`;
}

export function handoffQualityBlockers(offer: QualityOffer): string[] {
  const reasons: string[] = [];
  if (isAggregatorBoard(offer)) {
    if (!confirmedOriginalEmployer(offer)) reasons.push("aggregator_original_employer_unconfirmed");
    if (!hasDirectEmployerApplyUrl(offer)) reasons.push("aggregator_direct_apply_missing");
  }
  if (hrOperationsByDuties(offer)) reasons.push("hr_operations_duties");
  else if (outsideOperationsNicheByDuties(offer)) reasons.push("off_niche_duties");
  if (misparsedSalary(offer)) reasons.push("implausible_salary");
  if (offer.salaryCurrency && currencyNeedsSeparateReview(offer.salaryCurrency)) reasons.push("currency_separate_review");
  if (
    offer.salaryCurrency &&
    !currencyAcceptedForPublishList(offer.salaryCurrency) &&
    !currencyNeedsSeparateReview(offer.salaryCurrency)
  ) {
    reasons.push("salary_currency_unconfirmed");
  }
  if (
    payBelowBoard({
      salary_amount_min: offer.salaryMin,
      salary_amount_max: offer.salaryMax,
      salary_period: offer.salaryPeriod,
      salary_currency: offer.salaryCurrency,
    })
  ) {
    reasons.push("salary_below_board");
  }
  if (offer.applyProbe) {
    if (offer.applyProbe.dead) reasons.push(`apply_dead:${offer.applyProbe.reason || "dead"}`);
    else if (!applyUrlConfirmedAvailable(offer.applyProbe)) reasons.push("apply_unconfirmed");
  }
  return reasons;
}

export function qualityDecision(offer: QualityOffer): {
  pass: boolean;
  recheck: boolean;
  reasons: string[];
  reason: string;
} {
  const reasons = handoffQualityBlockers(offer);
  const recheck = reasons.includes("apply_unconfirmed") && reasons.every((reason) => reason === "apply_unconfirmed");
  return {
    pass: reasons.length === 0,
    recheck,
    reasons,
    reason: reasons.length === 0 ? "passed_handoff_quality" : reasons.join("; "),
  };
}
