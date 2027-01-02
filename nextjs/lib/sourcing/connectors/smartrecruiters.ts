import { throwIfAtsHttpFailed } from "./atsHttp";
import { mapLimit } from "./greenhouse";

export type SmartRecruitersCompensation = {
  min?: number | null;
  max?: number | null;
  currency?: string | null;
  period?: string | null;
};

export type SmartRecruitersLocation = {
  city?: string | null;
  region?: string | null;
  country?: string | null;
  remote?: boolean | null;
  hybrid?: boolean | null;
  fullLocation?: string | null;
};

export type SmartRecruitersPosting = {
  id?: string;
  uuid?: string | null;
  jobId?: string | null;
  active?: boolean | null;
  name?: string | null;
  releasedDate?: string | null;
  applyUrl?: string | null;
  postingUrl?: string | null;
  company?: { identifier?: string | null; name?: string | null } | null;
  location?: SmartRecruitersLocation | null;
  typeOfEmployment?: { id?: string | null; label?: string | null } | null;
  compensation?: SmartRecruitersCompensation | null;
  department?: { label?: string | null } | null;
  function?: { label?: string | null } | null;
  jobAd?: {
    sections?: Record<string, { title?: string | null; text?: string | null } | null> | null;
  } | null;
};

type ListResponse = {
  totalFound?: number;
  content?: Array<{ id?: string; name?: string | null }>;
};

export type SmartRecruitersListItem = { id: string; name: string | null };

const RESERVED_TOKENS = new Set(["external-referrals", "oneclick-ui", "v1"]);

function headers() {
  return { Accept: "application/json", "User-Agent": "CareersPalSourcing/1.0" };
}

export function inferSmartRecruitersBoardTokenFromUrl(value: string): string | null {
  try {
    const url = new URL(value.startsWith("http") ? value : `https://${value}`);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    const parts = url.pathname.split("/").filter(Boolean);
    if (host === "api.smartrecruiters.com") {
      const at = parts.indexOf("companies");
      const token = at >= 0 ? parts[at + 1] || "" : "";
      return token && !RESERVED_TOKENS.has(token.toLowerCase()) ? token : null;
    }
    if (host !== "jobs.smartrecruiters.com") return null;
    const token = parts[0] || "";
    if (!token || RESERVED_TOKENS.has(token.toLowerCase())) return null;
    return token;
  } catch {
    return null;
  }
}

export async function fetchSmartRecruitersPosting(boardToken: string, postingId: string): Promise<SmartRecruitersPosting> {
  const url = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(boardToken)}/postings/${encodeURIComponent(postingId)}`;
  const res = await fetch(url, {
    method: "GET",
    headers: headers(),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  throwIfAtsHttpFailed(res, "SmartRecruiters detail failed");
  const json = (await res.json()) as SmartRecruitersPosting;
  if (!json.id) throw new Error("SmartRecruiters detail failed (missing id)");
  return json;
}

/** Public board search. The list payload has no description or pay. Pages continue through 10,000 ids. */
export async function listSmartRecruitersBoard(boardToken: string): Promise<SmartRecruitersListItem[]> {
  const token = (boardToken || "").trim();
  if (!token) return [];
  const jobs: SmartRecruitersListItem[] = [];
  const seen = new Set<string>();
  let offset = 0;
  const limit = 100;
  while (offset < 10_000) {
    const url = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(token)}/postings?limit=${limit}&offset=${offset}`;
    const res = await fetch(url, {
      method: "GET",
      headers: headers(),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    throwIfAtsHttpFailed(res, "SmartRecruiters list failed");
    const json = (await res.json()) as ListResponse;
    const page = (json.content || [])
      .map((job) => ({ id: String(job.id || "").trim(), name: (job.name || "").trim() || null }))
      .filter((job) => job.id && !seen.has(job.id));
    for (const job of page) {
      seen.add(job.id);
      jobs.push(job);
    }
    offset += (json.content || []).length;
    const total = Number(json.totalFound);
    if ((json.content || []).length === 0 || (json.content || []).length < limit || (Number.isFinite(total) && offset >= total)) break;
  }
  return jobs;
}

export async function listSmartRecruitersPostingIds(boardToken: string): Promise<string[]> {
  return (await listSmartRecruitersBoard(boardToken)).map((job) => job.id);
}

/** Live posting for every requested id. Omit ids to read the whole board. */
export async function fetchSmartRecruitersPostings(boardToken: string, onlyIds?: readonly string[]): Promise<SmartRecruitersPosting[]> {
  const token = (boardToken || "").trim();
  if (!token) return [];
  const unique = onlyIds ? [...new Set(onlyIds.map((id) => id.trim()).filter(Boolean))] : await listSmartRecruitersPostingIds(token);
  if (unique.length === 0) return [];
  return mapLimit(unique, 4, (id) => fetchSmartRecruitersPosting(token, id));
}
