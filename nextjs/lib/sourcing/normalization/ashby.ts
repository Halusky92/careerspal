import { workModeDecision } from "../../workMode";
import { atsEmploymentLabel } from "./atsEmployment";
import { stripHtmlToText } from "./text";
import {
  detectAndParseSalaryForGreenhouse,
  parsedSalaryFromStructured,
  type ParsedSalary,
} from "./salary";
import type { AshbyJob } from "../connectors/ashby";
import { selectUnambiguousAshbyBand } from "./ashbySalaryBand";
import type { NormalizedCandidate } from "./greenhouse";

function regionalAshbyBands(
  tiers: NonNullable<AshbyJob["compensation"]>["compensationTiers"],
): { text: string; currency: string; min: number; max: number; period: string } | null {
  const rows = (tiers || [])
    .map((tier) => {
      const label = String(tier.title || tier.tierName || tier.name || "").trim();
      const component = (tier.components || []).find((item) => {
        const type = (item.compensationType || "").toLowerCase();
        return (!type || type.includes("salary") || type.includes("base")) && (item.minValue != null || item.maxValue != null);
      });
      const min = typeof component?.minValue === "number" ? component.minValue : component?.maxValue;
      const max = typeof component?.maxValue === "number" ? component.maxValue : component?.minValue;
      const currency = String(component?.currencyCode || "").trim().toUpperCase();
      if (!label || !currency || typeof min !== "number" || typeof max !== "number") return null;
      return { label, currency, min, max, period: String(component?.interval || "1 YEAR") };
    })
    .filter((row): row is { label: string; currency: string; min: number; max: number; period: string } => Boolean(row));
  if (rows.length < 2) return null;
  const currencies = new Set(rows.map((row) => row.currency));
  if (currencies.size !== 1) return null;
  return {
    text: rows.map((row) => `${row.label}: ${row.currency} ${row.min}–${row.max}`).join("; "),
    currency: rows[0].currency,
    min: Math.min(...rows.map((row) => row.min)),
    max: Math.max(...rows.map((row) => row.max)),
    period: rows[0].period,
  };
}

function firstSalaryComponent(job: AshbyJob) {
  const tiers = job.compensation?.compensationTiers || [];
  for (const tier of tiers) {
    for (const component of tier.components || []) {
      const type = (component.compensationType || "").toLowerCase();
      if (!type || type.includes("salary") || type.includes("base")) return component;
    }
  }
  return tiers[0]?.components?.[0] || null;
}

export function normalizeAshbyRawPayload(args: {
  sourceUrl: string;
  externalJobId: string;
  companyName?: string | null;
  rawPayload: unknown;
}): Omit<NormalizedCandidate, "source_type"> & { source_type: "ashby" } {
  const job = (args.rawPayload || {}) as AshbyJob;
  const html = (job.descriptionHtml || "").trim() || null;
  const plain = (job.descriptionPlain || "").trim() || (html ? stripHtmlToText(html) : null);
  const namedLocation = (job.locationName || "").trim();
  const postedLocation = typeof job.location === "string" ? job.location.trim() : "";
  const secondary = (job.secondaryLocations || [])
    .map((item) => (typeof item === "string" ? item : item?.location || "").trim())
    .filter(Boolean);
  const location = [namedLocation || postedLocation, ...secondary].filter(Boolean).join("; ") || null;
  const workplace = String(job.workplaceType || "");
  const structured = /hybrid/i.test(workplace)
    ? "Hybrid"
    : /onsite|on-site|on site|office/i.test(workplace)
      ? "Onsite"
      : /remote/i.test(workplace) || job.isRemote
        ? "Remote"
        : null;
  const decision = workModeDecision({
    title: job.title,
    remotePolicy: structured,
    location,
    description: plain,
  });
  const remote = decision.conflict ? structured : decision.mode || null;
  const component = firstSalaryComponent(job);
  const summary = job.compensation?.compensationTierSummary || job.compensation?.scrapeableCompensationSalarySummary || null;
  const salaryBands = new Set(
    (job.compensation?.compensationTiers || []).flatMap((tier) =>
      (tier.components || [])
        .filter((component) => {
          const type = (component.compensationType || "").toLowerCase();
          return (!type || type.includes("salary") || type.includes("base")) && (component.minValue != null || component.maxValue != null);
        })
        .map((component) => `${component.currencyCode || ""}:${component.minValue ?? ""}:${component.maxValue ?? ""}`),
    ),
  );
  const ote = /on[-\s]?target earnings|\bOTE\b/i.test(
    `${summary || ""} ${job.compensation?.compensationTiers?.[0]?.tierSummary || ""} ${component?.summary || ""}`,
  );
  let salary: ParsedSalary = parsedSalaryFromStructured({
    min: component?.minValue ?? null,
    max: component?.maxValue ?? null,
    currency: component?.currencyCode || null,
    period: component?.interval || summary,
    rawText: summary,
  });
  if (salaryBands.size > 1) {
    const zone = selectUnambiguousAshbyBand(location, job.compensation?.compensationTiers || []);
    if (zone) {
      salary = parsedSalaryFromStructured({
        min: zone.min,
        max: zone.max,
        currency: zone.currency,
        period: zone.period,
        rawText: `${zone.currency} ${zone.min}–${zone.max}`,
      });
      salary = { ...salary, salary_parse_notes: [...salary.salary_parse_notes, "matched_zone_band"] };
    } else {
      const bands = regionalAshbyBands(job.compensation?.compensationTiers || []);
      if (bands) {
        salary = {
          ...parsedSalaryFromStructured({
            min: bands.min,
            max: bands.max,
            currency: bands.currency,
            period: bands.period,
            rawText: bands.text,
          }),
          salary_text_raw: bands.text,
          salary_parse_notes: ["regional_salary_bands"],
        };
      } else {
        salary = {
          ...salary,
          salary_text_raw: null,
          salary_amount_min: null,
          salary_amount_max: null,
          salary_present: false,
          salary_confidence: "low",
          salary_parse_notes: ["multiple_salary_bands"],
        };
      }
    }
  } else if (!salary.salary_present && plain) {
    const fromText = detectAndParseSalaryForGreenhouse(plain, location);
    if (fromText.salary_present) salary = fromText;
  }
  if (ote && salary.salary_present && salary.salary_text_raw && !/\bOTE\b/i.test(salary.salary_text_raw)) {
    salary = { ...salary, salary_text_raw: `${salary.salary_text_raw} OTE` };
  }

  return {
    source_type: "ashby",
    source_url: args.sourceUrl,
    external_job_id: args.externalJobId,
    job_url: (job.jobUrl || job.applyUrl || null) as string | null,
    apply_url: (job.applyUrl || job.jobUrl || null) as string | null,
    title: (job.title || null) as string | null,
    company_name: args.companyName || null,
    location_text: location,
    remote_policy: remote,
    posted_at: job.publishedDate || null,
    description_raw: html,
    description_clean: plain,
    ...salary,
    provenance: {
      team_text: [job.departmentName, job.teamName].filter(Boolean).join(" / ") || null,
      salary: salary.salary_detected_from,
      ...(workplace ? { workplace_type: workplace } : {}),
      ...(atsEmploymentLabel(job.employmentType) ? { employment_type: atsEmploymentLabel(job.employmentType) } : {}),
    },
  };
}
