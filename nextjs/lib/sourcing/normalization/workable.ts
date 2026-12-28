import { structuredWorkplace, workModeDecision } from "../../workMode";
import type { WorkableJob, WorkableLocation } from "../connectors/workable";
import { atsEmploymentLabel } from "./atsEmployment";
import type { NormalizedCandidate } from "./greenhouse";
import { baseAndOteSalaryText } from "../../formatSalary";
import { detectAndParseSalaryForGreenhouse, parsedSalaryFromStructured, type ParsedSalary } from "./salary";
import { stripHtmlToText } from "./text";

function visibleLocations(job: WorkableJob): WorkableLocation[] {
  const listed = (job.locations || []).filter((location) => location && location.hidden !== true);
  if (listed.length) return listed;
  if (job.city || job.country || job.state) {
    return [{ city: job.city, region: job.state, country: job.country }];
  }
  return [];
}

export function workablePlace(job: WorkableJob): string | null {
  const places = visibleLocations(job)
    .map((location) => [location.city, location.region, location.country].map((part) => (part || "").trim()).filter(Boolean).join(", "))
    .filter(Boolean);
  return places.length ? places.join("; ") : null;
}

function workableAmount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const amount = Number(value.replace(/,/g, "").trim());
    return Number.isFinite(amount) ? amount : null;
  }
  return null;
}

/** ISO code only. A dollar sign in the posting is not a currency. */
function workableCurrencyCode(value: unknown): string | null {
  const code = String(value || "").trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : null;
}

function workableSalary(job: WorkableJob, plain: string | null, location: string | null): ParsedSalary {
  const currency = workableCurrencyCode(job.salary_currency_iso_code);
  const min = workableAmount(job.salary_from);
  const max = workableAmount(job.salary_to);
  if (currency && (min != null || max != null)) {
    const structured = parsedSalaryFromStructured({
      min,
      max,
      currency,
      period: job.salary_frequency || null,
      rawText: `${currency} ${min ?? ""}-${max ?? ""} ${job.salary_frequency || ""}`.trim(),
    });
    if (structured.salary_parse_notes.includes("zero_not_pay")) return structured;
    const split = baseAndOteSalaryText(plain || "", `${currency} ${min ?? ""}-${max ?? ""}`);
    if (split && structured.salary_present && structured.salary_currency) {
      const base = split.match(/Base:\s*[A-Z]{3}\s*(\d+)–(\d+)/);
      return {
        ...structured,
        salary_text_raw: split,
        salary_amount_min: base ? Number(base[1]) : structured.salary_amount_min,
        salary_amount_max: base ? Number(base[2]) : structured.salary_amount_max,
        salary_parse_notes: [...structured.salary_parse_notes, "base_and_ote"],
      };
    }
    if (structured.salary_present && structured.salary_currency) return structured;
  }
  return detectAndParseSalaryForGreenhouse(plain || "", location);
}

export function normalizeWorkableRawPayload(args: {
  sourceUrl: string;
  externalJobId: string;
  companyName?: string | null;
  rawPayload: unknown;
}): Omit<NormalizedCandidate, "source_type"> & { source_type: "workable" } {
  const job = (args.rawPayload || {}) as WorkableJob;
  const html = (job.description || "").trim() || null;
  const plain = html ? stripHtmlToText(html) : null;
  const location = workablePlace(job);
  const title = (job.title || "").trim() || null;
  const fromWorkplace = structuredWorkplace(job.workplace);
  const telecommuting = job.telecommuting === true ? "Remote" : "";
  const policy =
    fromWorkplace && telecommuting && fromWorkplace !== telecommuting
      ? `${fromWorkplace} ${telecommuting}`
      : fromWorkplace || telecommuting || null;
  const decision = workModeDecision({ title, location, description: plain, remotePolicy: policy });
  const remote = decision.conflict ? fromWorkplace || telecommuting || null : decision.mode || null;
  const salary = workableSalary(job, plain, location);
  const employment = atsEmploymentLabel(job.employment_type);
  const posted = (job.published_on || "").trim();
  const postedAt = posted && !Number.isNaN(Date.parse(posted)) ? new Date(posted).toISOString() : null;
  const apply = (job.application_url || job.url || "").trim() || null;
  const jobUrl = (job.url || job.application_url || "").trim() || null;

  return {
    source_type: "workable",
    source_url: args.sourceUrl,
    external_job_id: args.externalJobId,
    job_url: jobUrl,
    apply_url: apply,
    title,
    company_name: args.companyName || null,
    location_text: location,
    remote_policy: remote,
    posted_at: postedAt,
    description_raw: html,
    description_clean: plain,
    ...salary,
    provenance: {
      team_text: (job.department || "").trim() || null,
      salary: salary.salary_detected_from,
      ...(employment ? { employment_type: employment } : {}),
    },
  };
}
