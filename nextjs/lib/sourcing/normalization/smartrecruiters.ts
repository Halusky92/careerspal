import { workModeDecision } from "../../workMode";
import { atsEmploymentLabel } from "./atsEmployment";
import { detectAndParseSalaryForGreenhouse, parsedSalaryFromStructured, type ParsedSalary } from "./salary";
import { stripHtmlToText } from "./text";
import type { SmartRecruitersPosting } from "../connectors/smartrecruiters";
import type { NormalizedCandidate } from "./greenhouse";

const ROLE_SECTIONS = ["jobDescription", "qualifications", "additionalInformation"] as const;

const COUNTRY_BY_CODE: Record<string, string> = {
  US: "United States",
  CA: "Canada",
  GB: "United Kingdom",
  UK: "United Kingdom",
  IE: "Ireland",
  DE: "Germany",
  FR: "France",
  NL: "Netherlands",
  AU: "Australia",
  NZ: "New Zealand",
};

export function smartRecruitersWorkMode(
  location: SmartRecruitersPosting["location"],
): "Remote" | "Hybrid" | "Onsite" | null {
  if (!location) return null;
  if (location.hybrid === true && location.remote === true) return null;
  if (location.hybrid === true) return "Hybrid";
  if (location.remote === true) return "Remote";
  if (location.hybrid === false && location.remote === false) return "Onsite";
  return null;
}

export function smartRecruitersPlace(location: SmartRecruitersPosting["location"]): string | null {
  const full = (location?.fullLocation || "").trim();
  if (full) return full;
  const countryCode = (location?.country || "").trim().toUpperCase();
  const country = COUNTRY_BY_CODE[countryCode] || "";
  const parts = [(location?.city || "").trim(), (location?.region || "").trim(), country].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

function roleHtml(job: SmartRecruitersPosting): string | null {
  const sections = job.jobAd?.sections || {};
  const html = ROLE_SECTIONS.map((key) => (sections[key]?.text || "").trim())
    .filter(Boolean)
    .join("\n");
  return html || null;
}

function salaryFromPosting(job: SmartRecruitersPosting, plain: string | null, location: string | null): ParsedSalary {
  const pay = job.compensation;
  const structured = parsedSalaryFromStructured({
    min: pay?.min ?? null,
    max: pay?.max ?? null,
    currency: pay?.currency || null,
    period: pay?.period || null,
    rawText: pay
      ? `${pay.currency || ""} ${pay.min ?? ""}-${pay.max ?? ""} ${pay.period || ""}`.trim()
      : null,
  });
  if (structured.salary_parse_notes.includes("zero_not_pay")) return structured;
  if (structured.salary_present && structured.salary_currency) return structured;
  if (plain) {
    const fromText = detectAndParseSalaryForGreenhouse(plain, location);
    if (fromText.salary_present) return fromText;
  }
  return structured;
}

export function normalizeSmartRecruitersRawPayload(args: {
  sourceUrl: string;
  externalJobId: string;
  companyName?: string | null;
  rawPayload: unknown;
}): Omit<NormalizedCandidate, "source_type"> & { source_type: "smartrecruiters" } {
  const job = (args.rawPayload || {}) as SmartRecruitersPosting;
  const html = roleHtml(job);
  const plain = html ? stripHtmlToText(html) : null;
  const location = smartRecruitersPlace(job.location);
  const structured = smartRecruitersWorkMode(job.location);
  const decision = workModeDecision({
    title: job.name,
    location,
    description: plain,
    remotePolicy: structured,
  });
  const remote = decision.conflict ? structured : decision.mode || null;
  const salary = salaryFromPosting(job, plain, location);
  const employment = atsEmploymentLabel(job.typeOfEmployment?.label || job.typeOfEmployment?.id);
  const posted = (job.releasedDate || "").trim();
  const postedAt = posted && !Number.isNaN(Date.parse(posted)) ? new Date(posted).toISOString() : null;

  return {
    source_type: "smartrecruiters",
    source_url: args.sourceUrl,
    external_job_id: args.externalJobId,
    job_url: (job.postingUrl || job.applyUrl || null) as string | null,
    apply_url: (job.applyUrl || job.postingUrl || null) as string | null,
    title: (job.name || null) as string | null,
    company_name: args.companyName || job.company?.name || null,
    location_text: location,
    remote_policy: remote,
    posted_at: postedAt,
    description_raw: html,
    description_clean: plain,
    ...salary,
    provenance: {
      team_text: [job.department?.label, job.function?.label].filter(Boolean).join(" / ") || null,
      salary: salary.salary_detected_from,
      ...(employment ? { employment_type: employment } : {}),
      ...(job.uuid ? { posting_uuid: job.uuid } : {}),
      ...(job.jobId ? { posting_job_id: job.jobId } : {}),
      ...(job.active === false ? { posting_active: false } : {}),
    },
  };
}
