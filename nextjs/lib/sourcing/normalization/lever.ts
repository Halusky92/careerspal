import { stripHtmlToText } from "./text";
import { detectAndParseSalaryForGreenhouse, parsedSalaryFromStructured, type ParsedSalary } from "./salary";
import { atsEmploymentLabel } from "./atsEmployment";
import type { LeverJob } from "../connectors/lever";
import type { NormalizedCandidate } from "./greenhouse";

const COUNTRY_BY_CODE: Record<string, string> = {
  US: "United States",
  CA: "Canada",
  GB: "United Kingdom",
  UK: "United Kingdom",
  IE: "Ireland",
  DE: "Germany",
  FR: "France",
  NL: "Netherlands",
  ES: "Spain",
  IT: "Italy",
  SE: "Sweden",
  NO: "Norway",
  DK: "Denmark",
  FI: "Finland",
  PL: "Poland",
  PT: "Portugal",
  BE: "Belgium",
  AT: "Austria",
  CH: "Switzerland",
  CZ: "Czech Republic",
  RO: "Romania",
  AU: "Australia",
  NZ: "New Zealand",
  IN: "India",
  SG: "Singapore",
  JP: "Japan",
  CN: "China",
  HK: "Hong Kong",
  KR: "South Korea",
  TW: "Taiwan",
  LT: "Lithuania",
  MX: "Mexico",
};

function expandCountryToken(part: string, countryCode: string): string {
  const key = part.replace(/\./g, "").trim().toUpperCase();
  if (key === "USA" || key === "US") return "United States";
  if (key === "UK" || key === "GB") return "United Kingdom";
  if (key === "CA" && countryCode === "CA") return "Canada";
  if (key.length === 2 && key === countryCode && COUNTRY_BY_CODE[key]) return COUNTRY_BY_CODE[key];
  return part.trim();
}

function tidyLeverPlace(item: string, countryCode: string): string {
  const text = item
    .replace(/\b(remote|hybrid|on-site|onsite|on site)\b/gi, " ")
    .replace(/\(\s*(?:usa|u\.s\.a\.|u\.s\.|us|uk|u\.k\.)\s*\)/gi, " ")
    .replace(/\(\s*\)/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s:;|/–—-]+|[\s:;|/–—-]+$/g, "")
    .trim()
    .replace(/\s+[-–—]\s+/g, ", ");
  if (!text) return "";
  return text
    .split(/\s*,\s*/)
    .map((part) => expandCountryToken(part, countryCode))
    .filter(Boolean)
    .join(", ");
}

function workModeFromText(value: string): "Remote" | "Hybrid" | "Onsite" | null {
  const text = value.toLowerCase();
  if (text.includes("hybrid")) return "Hybrid";
  if (text.includes("remote")) return "Remote";
  if (text.includes("on-site") || text.includes("onsite") || text.includes("on site")) return "Onsite";
  return null;
}

function allowedRemoteStates(text: string): number | null {
  const match = text.match(
    /must reside in one of the following U\.S\. states:\s*([A-Z]{2}(?:,\s*[A-Z]{2}){9,})/i,
  );
  if (!match) return null;
  const states = match[1].split(/\s*,\s*/).filter((item) => /^[A-Z]{2}$/.test(item));
  return states.length >= 10 ? states.length : null;
}

/** Lever's posting header, not the company paragraph about other offices. */
export function leverHeaderPlace(job: LeverJob): { location: string | null; remote: "Remote" | "Hybrid" | "Onsite" | null } {
  const listed = [
    ...(Array.isArray(job.categories?.allLocations) ? job.categories.allLocations : []),
    job.categories?.location || "",
  ]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  const workplace = (job.workplaceType || "").toLowerCase();
  let remote: "Remote" | "Hybrid" | "Onsite" | null = workplace.includes("hybrid")
    ? "Hybrid"
    : workplace.includes("remote")
      ? "Remote"
      : workplace.includes("onsite") || workplace.includes("on-site") || workplace.includes("office")
        ? "Onsite"
        : null;
  const countryCode = (job.country || "").trim().toUpperCase();
  const places: string[] = [];
  for (const item of listed) {
    const mode = workModeFromText(item);
    if (mode === "Hybrid") remote = "Hybrid";
    else if (mode && !remote) remote = mode;
    const place = tidyLeverPlace(item, countryCode);
    if (place) places.push(place);
  }
  const country = COUNTRY_BY_CODE[countryCode];
  if (country && !places.some((place) => place.toLowerCase().includes(country.toLowerCase()))) places.push(country);
  const seen = new Set<string>();
  const unique = places.filter((place) => {
    const key = place.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { location: unique.join(", ") || null, remote };
}

export function normalizeLeverRawPayload(args: {
  sourceUrl: string;
  externalJobId: string;
  companyName?: string | null;
  rawPayload: unknown;
}): Omit<NormalizedCandidate, "source_type"> & { source_type: "lever" } {
  const job = (args.rawPayload || {}) as LeverJob;
  const html = (job.description || job.descriptionBody || "").trim() || null;
  const listText = (job.lists || [])
    .map((item) => `${item.text || ""}\n${item.content ? stripHtmlToText(item.content) : ""}`.trim())
    .filter(Boolean)
    .join("\n");
  const extra = (job.additionalPlain || "").trim() || (job.additional ? stripHtmlToText(job.additional) : "");
  const plain =
    [(job.descriptionPlain || "").trim() || (html ? stripHtmlToText(html) : ""), listText, extra]
      .filter(Boolean)
      .join("\n")
      .trim() || null;
  const header = leverHeaderPlace(job);
  const allowedStates = allowedRemoteStates(plain || "");
  const location = allowedStates
    ? `${header.location || "United States"} · ${allowedStates} allowed states`
    : header.location;
  const remote = header.remote;
  const employment = atsEmploymentLabel(job.categories?.commitment);
  let salary: ParsedSalary = parsedSalaryFromStructured({
    min: job.salaryRange?.min ?? null,
    max: job.salaryRange?.max ?? null,
    currency: job.salaryRange?.currency || null,
    period: job.salaryRange?.interval || null,
    rawText: job.salaryRange
      ? `${job.salaryRange.currency || ""} ${job.salaryRange.min ?? ""}-${job.salaryRange.max ?? ""} ${job.salaryRange.interval || ""}`
      : null,
  });
  if (!salary.salary_present && plain) {
    const fromText = detectAndParseSalaryForGreenhouse(plain, location);
    if (fromText.salary_present) salary = fromText;
  }
  const postedAt = typeof job.createdAt === "number" ? new Date(job.createdAt).toISOString() : null;

  return {
    source_type: "lever",
    source_url: args.sourceUrl,
    external_job_id: args.externalJobId,
    job_url: (job.hostedUrl || job.applyUrl || null) as string | null,
    apply_url: (job.applyUrl || job.hostedUrl || null) as string | null,
    title: (job.text || null) as string | null,
    company_name: args.companyName || null,
    location_text: location,
    remote_policy: remote,
    posted_at: postedAt,
    description_raw: html,
    description_clean: plain,
    ...salary,
    provenance: {
      team_text: [job.categories?.department, job.categories?.team].filter(Boolean).join(" / ") || null,
      salary: salary.salary_detected_from,
      ...(employment ? { employment_type: employment } : {}),
    },
  };
}
