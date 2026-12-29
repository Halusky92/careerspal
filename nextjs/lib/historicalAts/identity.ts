export const HISTORICAL_ATS = ["greenhouse", "ashby", "lever", "workable", "smartrecruiters"] as const;
export type HistoricalAts = (typeof HISTORICAL_ATS)[number];

export type CandidateIdentity = {
  ats: string;
  slug: string;
  region: string;
  jobId: string;
};

export function normalizeRegion(region?: string | null) {
  const value = (region || "").trim().toLowerCase();
  if (!value || value === "global" || value === "us" || value === "default") return "default";
  return value;
}

export function normalizeAts(ats?: string | null) {
  return (ats || "").trim().toLowerCase();
}

export function candidateIdentity(input: {
  ats?: string | null;
  slug?: string | null;
  region?: string | null;
  jobId?: string | null;
  job_id?: string | null;
}): CandidateIdentity | null {
  const ats = normalizeAts(input.ats);
  const slug = (input.slug || "").trim();
  const regionRaw = (input.region || "").trim();
  const region = normalizeRegion(regionRaw);
  const jobId = String(input.jobId || input.job_id || "").trim();
  if (!ats || !slug || !regionRaw || !jobId) return null;
  if (!HISTORICAL_ATS.includes(ats as HistoricalAts)) return null;
  return { ats, slug, region, jobId };
}

export function identityKey(identity: CandidateIdentity) {
  return `${identity.ats}|${identity.slug.toLowerCase()}|${identity.region}|${identity.jobId}`;
}

export function boardKey(input: { ats?: string | null; slug?: string | null; region?: string | null }) {
  const ats = normalizeAts(input.ats);
  const slug = (input.slug || "").trim().toLowerCase();
  const region = normalizeRegion(input.region);
  if (!ats || !slug) return "";
  return `${ats}|${slug}|${region}`;
}

export function officialBoardUrl(ats: string, slug: string, region: string) {
  const token = slug.trim();
  const eu = normalizeRegion(region) === "eu";
  if (ats === "greenhouse") return `https://${eu ? "boards.eu.greenhouse.io" : "boards.greenhouse.io"}/${token}`;
  if (ats === "ashby") return `https://jobs.ashbyhq.com/${token}`;
  if (ats === "lever") return `https://${eu ? "jobs.eu.lever.co" : "jobs.lever.co"}/${token}`;
  if (ats === "workable") return `https://apply.workable.com/${token}`;
  return `https://jobs.smartrecruiters.com/${token}`;
}
