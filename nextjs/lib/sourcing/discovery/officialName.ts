import { companyNameFromBoardTitle, isRawAtsSlug } from "./boardName";
import type { DiscoveryReview } from "./review";

export const OFFICIAL_NAME_TIMEOUT_MS = 25_000;

export type OfficialNameAccept = "application/json" | "text/html";

export type OfficialNameFetcher = (
  url: string,
  accept: OfficialNameAccept,
) => Promise<{ status: number; body: string }>;

export type OfficialNameBoard = {
  provider: string;
  identifier: string;
  boardUrl: string;
};

/** Keep a public ATS name. A slug, empty value, or missing identifier stays empty. */
export function acceptedOfficialName(name: string | null | undefined, identifier: string): string {
  const value = (name || "").replace(/\s+/g, " ").trim();
  if (!value || isRawAtsSlug(value, identifier)) return "";
  return value;
}

export function officialNameRequest(
  provider: string,
  identifier: string,
): { url: string; accept: OfficialNameAccept } | null {
  const token = (identifier || "").trim();
  if (!token) return null;
  if (provider === "greenhouse") {
    return {
      url: `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}`,
      accept: "application/json",
    };
  }
  if (provider === "ashby") {
    return { url: `https://jobs.ashbyhq.com/${encodeURIComponent(token)}`, accept: "text/html" };
  }
  if (provider === "lever") {
    return { url: `https://jobs.lever.co/${encodeURIComponent(token)}`, accept: "text/html" };
  }
  if (provider === "workable") {
    return {
      url: `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(token)}`,
      accept: "application/json",
    };
  }
  if (provider === "smartrecruiters") {
    return {
      url: `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(token)}/postings?limit=1`,
      accept: "application/json",
    };
  }
  return null;
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

function greenhouseBoardName(body: string): string {
  const payload = parseJson(body) as { name?: unknown } | null;
  return typeof payload?.name === "string" ? payload.name : "";
}

function htmlTitle(body: string): string {
  return body.match(/<title>([^<]+)<\/title>/i)?.[1] || "";
}

function workableWidgetName(body: string): string {
  const payload = parseJson(body) as { name?: unknown } | null;
  return typeof payload?.name === "string" ? payload.name : "";
}

function smartRecruitersCompanyName(body: string): string {
  const payload = parseJson(body) as { content?: Array<{ company?: { name?: unknown } | null }> } | null;
  for (const job of payload?.content || []) {
    const name = job?.company?.name;
    if (typeof name === "string" && name.trim()) return name;
  }
  return "";
}

function nameFromAtsBody(provider: string, body: string): string {
  if (provider === "greenhouse") return greenhouseBoardName(body);
  if (provider === "ashby" || provider === "lever") return companyNameFromBoardTitle(htmlTitle(body));
  if (provider === "workable") return workableWidgetName(body);
  if (provider === "smartrecruiters") return smartRecruitersCompanyName(body);
  return "";
}

export async function defaultOfficialNameFetcher(
  url: string,
  accept: OfficialNameAccept,
): Promise<{ status: number; body: string }> {
  try {
    const response = await fetch(url, {
      headers: { Accept: accept, "User-Agent": "CareersPalSourcing/1.0" },
      signal: AbortSignal.timeout(OFFICIAL_NAME_TIMEOUT_MS),
    });
    return { status: response.status, body: await response.text() };
  } catch {
    return { status: 0, body: "" };
  }
}

/**
 * Official company name from the ATS only.
 * Greenhouse board `name`, Ashby or Lever title, Workable widget `name`,
 * SmartRecruiters posting `company.name` when the list returns one.
 * A slug, empty name, 404, or unknown provider stays empty.
 */
export async function officialCompanyName(
  provider: string,
  identifier: string,
  fetcher: OfficialNameFetcher = defaultOfficialNameFetcher,
): Promise<string> {
  const request = officialNameRequest(provider, identifier);
  if (!request) return "";
  let response: { status: number; body: string };
  try {
    response = await fetcher(request.url, request.accept);
  } catch {
    return "";
  }
  if (response.status < 200 || response.status >= 300) return "";
  return acceptedOfficialName(nameFromAtsBody(provider, response.body), identifier);
}

export function missingOfficialNameReview(board: OfficialNameBoard): DiscoveryReview {
  return {
    companyName: board.identifier,
    website: board.boardUrl,
    atsProvider:
      board.provider === "greenhouse" ||
      board.provider === "ashby" ||
      board.provider === "lever" ||
      board.provider === "smartrecruiters" ||
      board.provider === "workable"
        ? board.provider
        : null,
    atsIdentifier: board.identifier,
    boardUrl: board.boardUrl,
    openJobCount: null,
    qualifyingJobCount: 0,
    qualifyingTitles: [],
    qualifyingJobs: [],
    sampledNicheJobs: 0,
    unsampledNicheJobs: 0,
    rejectionCounts: {},
    qualifyingApplyUrls: [],
    decision: "rejected",
    reason: "missing_official_name",
    enabled: false,
  };
}
