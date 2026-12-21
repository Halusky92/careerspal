import { stripHtmlToText } from "./text";
import { detectAndParseSalaryForGreenhouse, type ParsedSalary } from "./salary";
import { structuredWorkplace, workModeDecision } from "../../workMode";
import { atsEmploymentLabel } from "./atsEmployment";

type GreenhouseJobDetail = {
  id?: number;
  title?: string | null;
  absolute_url?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  content?: string | null; // HTML
  location?: { name?: string | null } | null;
  departments?: Array<{ name?: string | null }> | null;
  department?: { name?: string | null } | null;
  // Greenhouse sometimes includes these in different shapes; keep loose.
  metadata?: Record<string, unknown> | null;
  // Greenhouse may include other fields; keep it loose.
  [key: string]: unknown;
};

export type NormalizedCandidate = {
  source_type: "greenhouse";
  source_url: string;
  external_job_id: string;
  job_url: string | null;
  apply_url: string | null;
  title: string | null;
  company_name: string | null;
  location_text: string | null;
  remote_policy: string | null;
  posted_at: string | null;
  description_raw: string | null;
  description_clean: string | null;
} & ParsedSalary & {
  provenance: Record<string, unknown>;
};

function coalesceString(...values: Array<string | null | undefined>): string | null {
  for (const v of values) {
    const s = (v || "").toString().trim();
    if (s) return s;
  }
  return null;
}

function parseIsoMaybe(value: unknown): string | null {
  if (!value) return null;
  const s = String(value);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Prefer the cities the posting names as the work base when the ATS header lists a different office. */
function greenhouseWorkLocation(listed: string | null, description: string | null): string | null {
  const text = description || "";
  const match = text.match(
    /(?:position is flexible to be based in|flexible to be based in)\s+([^.]{3,120}?)(?:\.|$)/i,
  );
  if (!match) return listed;
  const stated = match[1]
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!stated || stated.length > 90) return listed;
  if (!/\bor\b/i.test(stated) && !/,/.test(stated)) return listed;
  const listedLower = (listed || "").toLowerCase();
  const statedCity = stated.split(/\s+or\s+/i)[0]?.split(",")[0]?.trim().toLowerCase() || "";
  if (statedCity && listedLower.includes(statedCity) && /\bor\b/i.test(stated)) return stated;
  return listed;
}

function inferRemotePolicy(locationText: string | null): string | null {
  const t = (locationText || "").toLowerCase();
  if (!t) return null;
  if (t.includes("remote")) return "Remote";
  return null;
}

function extractTeamText(payload: GreenhouseJobDetail): { teamText: string | null; sources: string[] } {
  const sources: string[] = [];
  const names: string[] = [];

  // Common Greenhouse fields
  const deps = payload.departments;
  if (Array.isArray(deps) && deps.length > 0) {
    for (const d of deps) {
      const n = (d?.name || "").toString().trim();
      if (n) names.push(n);
    }
    if (names.length > 0) sources.push("payload.departments[].name");
  }

  const dep = (payload as any)?.department?.name;
  if (typeof dep === "string" && dep.trim()) {
    names.push(dep.trim());
    sources.push("payload.department.name");
  }

  // Some feeds put it in metadata-like blobs
  const meta = (payload as any)?.metadata || null;
  if (meta && typeof meta === "object") {
    const md = (meta as any)?.department || (meta as any)?.team || (meta as any)?.organization || null;
    if (typeof md === "string" && md.trim()) {
      names.push(md.trim());
      sources.push("payload.metadata.(department|team|organization)");
    }
  }

  const teamText = Array.from(new Set(names.map((x) => x.trim()).filter(Boolean))).join(" / ").slice(0, 120) || null;
  return { teamText, sources: Array.from(new Set(sources)) };
}

function metadataText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object" && "label" in value) return String((value as { label?: unknown }).label || "").trim();
  return "";
}

/** Greenhouse metadata workplace, when the board sends one. A city in location.name is not this field. */
function greenhouseWorkplace(payload: GreenhouseJobDetail): string | null {
  const meta = payload.metadata;
  const found: string[] = [];
  const consider = (name: string, value: unknown) => {
    if (/employ/i.test(name)) return;
    const text = metadataText(value);
    if (!text) return;
    if (/remote position/i.test(name)) {
      if (/^yes$/i.test(text)) found.push("Remote");
      else if (/^no$/i.test(text)) found.push("Onsite");
      else found.push(text);
      return;
    }
    if (!/workplace|work arrangement|work model|work mode|work type|location type|hybrid or remote/i.test(name)) return;
    found.push(text);
  };
  if (Array.isArray(meta)) {
    for (const item of meta) {
      if (!item || typeof item !== "object") continue;
      consider(String((item as { name?: string }).name || ""), (item as { value?: unknown }).value);
    }
  } else if (meta && typeof meta === "object") {
    for (const [key, value] of Object.entries(meta)) consider(key, value);
  }
  if (found.length > 1) {
    const modes = new Set(found.map((value) => structuredWorkplace(value)).filter(Boolean));
    if (modes.size > 1) return found.join(" ");
  }
  return found[0] || null;
}

function greenhouseEmployment(payload: GreenhouseJobDetail): string | null {
  const found: string[] = [];
  const meta = payload.metadata;
  if (Array.isArray(meta)) {
    for (const item of meta) {
      const name = String((item as { name?: string })?.name || "");
      const value = (item as { value?: unknown })?.value;
      if (/employ|commitment/i.test(name) && value != null) found.push(String(value));
    }
  } else if (meta && typeof meta === "object") {
    for (const [key, value] of Object.entries(meta)) {
      if (/employ|commitment/i.test(key) && value != null) found.push(String(value));
    }
  }
  for (const value of found) {
    const label = atsEmploymentLabel(value);
    if (label) return label;
  }
  return null;
}

export function normalizeGreenhouseRawPayload(args: {
  sourceUrl: string;
  externalJobId: string;
  companyName?: string | null;
  rawPayload: unknown;
}): NormalizedCandidate {
  const payload = (args.rawPayload || {}) as GreenhouseJobDetail;

  const title = coalesceString(payload.title);
  const jobUrl = coalesceString(payload.absolute_url);
  // Greenhouse "apply" is typically via the posting page; treat absolute_url as job_url and apply_url for now.
  const applyUrl = jobUrl;

  const listedLocation = coalesceString(payload.location?.name as string | null);

  const postedAt = parseIsoMaybe(payload.created_at) || parseIsoMaybe(payload.updated_at);

  const descriptionHtml = coalesceString(payload.content);
  const descriptionClean = descriptionHtml ? stripHtmlToText(descriptionHtml) : null;
  const locationText = greenhouseWorkLocation(listedLocation, descriptionClean);
  const workplace = greenhouseWorkplace(payload);
  const decision = workModeDecision({
    title,
    location: locationText,
    description: descriptionClean,
    remotePolicy: workplace,
  });
  const remotePolicy = decision.conflict
    ? structuredWorkplace(workplace)
    : decision.mode || inferRemotePolicy(locationText);

  const salary = detectAndParseSalaryForGreenhouse(descriptionClean || "", locationText);
  const team = extractTeamText(payload);

  return {
    source_type: "greenhouse",
    source_url: args.sourceUrl,
    external_job_id: args.externalJobId,
    job_url: jobUrl,
    apply_url: applyUrl,
    title,
    company_name: coalesceString(args.companyName),
    location_text: locationText,
    remote_policy: remotePolicy,
    posted_at: postedAt,
    description_raw: descriptionHtml,
    description_clean: descriptionClean,
    ...salary,
    provenance: {
      title: payload.title ? "payload.title" : null,
      job_url: payload.absolute_url ? "payload.absolute_url" : null,
      location_text: payload.location?.name ? "payload.location.name" : null,
      posted_at: payload.created_at ? "payload.created_at" : payload.updated_at ? "payload.updated_at" : null,
      description_raw: payload.content ? "payload.content" : null,
      team_text: team.teamText,
      team_text_sources: team.sources,
      salary: salary.salary_detected_from,
      ...(workplace ? { workplace_type: workplace } : {}),
      ...(greenhouseEmployment(payload) ? { employment_type: greenhouseEmployment(payload) } : {}),
    },
  };
}

