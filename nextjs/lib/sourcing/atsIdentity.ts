export type AtsProvider = "greenhouse" | "ashby" | "lever" | "smartrecruiters" | "workable";

export type AtsIdentity = {
  provider: AtsProvider;
  token: string;
  jobId: string;
  applyUrl: string;
  wrapper: boolean;
};

function asUrl(value: string): URL | null {
  try {
    return new URL(value.includes("://") ? value : `https://${value}`);
  } catch {
    return null;
  }
}

function hostOf(url: URL) {
  return url.hostname.replace(/^www\./, "").toLowerCase();
}

function partsOf(url: URL) {
  return url.pathname.split("/").filter(Boolean);
}

export function decodeAtsToken(value?: string | null) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    return decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    return raw;
  }
}

export function atsTokensMatch(left?: string | null, right?: string | null) {
  const a = decodeAtsToken(left).toLowerCase();
  const b = decodeAtsToken(right).toLowerCase();
  return Boolean(a && b && a === b);
}

export function normalizeAtsId(value?: string | null) {
  return String(value || "").trim().toLowerCase();
}

export function atsIdsMatch(left?: string | null, right?: string | null) {
  const a = normalizeAtsId(left);
  const b = normalizeAtsId(right);
  return Boolean(a && b && a === b);
}

export function parseApplyAtsIdentity(
  raw?: string | null,
  fallback?: { provider?: string | null; token?: string | null; jobId?: string | null },
): AtsIdentity | null {
  const applyUrl = (raw || "").trim();
  if (!applyUrl || applyUrl === "#") return null;
  const url = asUrl(applyUrl);
  if (!url) return null;
  const host = hostOf(url);
  const parts = partsOf(url);
  const gh = (url.searchParams.get("gh_jid") || "").trim();
  const fallbackProvider = String(fallback?.provider || "").trim().toLowerCase();
  const fallbackToken = String(fallback?.token || "").trim();
  const fallbackJobId = String(fallback?.jobId || "").trim();

  if (host.endsWith("greenhouse.io") || gh) {
    const greenhouseHost = host.endsWith("greenhouse.io");
    const token = decodeAtsToken(greenhouseHost ? (parts[0] || fallbackToken) : fallbackToken).toLowerCase();
    const jobsIdx = parts.findIndex((part) => part === "jobs");
    const pathId = greenhouseHost && jobsIdx >= 0 ? parts[jobsIdx + 1] || "" : "";
    const jobId = (pathId || gh || fallbackJobId).trim();
    if (!jobId) return null;
    return {
      provider: "greenhouse",
      token,
      jobId,
      applyUrl,
      wrapper: !greenhouseHost,
    };
  }

  if (host.endsWith("ashbyhq.com")) {
    const jobId = (parts[1] || fallbackJobId).trim();
    if (!jobId) return null;
    return {
      provider: "ashby",
      token: decodeAtsToken(parts[0] || fallbackToken),
      jobId,
      applyUrl,
      wrapper: false,
    };
  }

  if (host === "jobs.lever.co" || host === "api.lever.co" || host.endsWith(".lever.co")) {
    const token = host === "api.lever.co" && parts[0] === "v0" && parts[1] === "postings" ? parts[2] || "" : parts[0] || "";
    const jobId = (host === "api.lever.co" ? parts[3] : parts[1]) || fallbackJobId;
    if (!jobId) return null;
    return { provider: "lever", token: decodeAtsToken(token || fallbackToken), jobId, applyUrl, wrapper: false };
  }

  if (host.includes("smartrecruiters.com")) {
    const posting = parts[1] || "";
    const jobId = (posting.split("-")[0] || fallbackJobId).trim();
    if (!jobId) return null;
    return {
      provider: "smartrecruiters",
      token: decodeAtsToken(parts[0] || fallbackToken),
      jobId,
      applyUrl,
      wrapper: false,
    };
  }

  if (host.includes("workable.com")) {
    const shortcode = parts[0] === "j" ? parts[1] || "" : parts.includes("j") ? parts[parts.indexOf("j") + 1] || "" : "";
    const jobId = (shortcode || fallbackJobId).trim();
    if (!jobId) return null;
    return {
      provider: "workable",
      token: decodeAtsToken(parts[0] === "j" ? fallbackToken : parts[0] || fallbackToken),
      jobId,
      applyUrl,
      wrapper: parts[0] === "j",
    };
  }

  if (fallbackProvider && fallbackJobId) {
    const provider = fallbackProvider === "sourced" ? "" : fallbackProvider;
    if (provider === "greenhouse" || provider === "ashby" || provider === "lever" || provider === "smartrecruiters" || provider === "workable") {
      return {
        provider,
        token: decodeAtsToken(fallbackToken),
        jobId: fallbackJobId,
        applyUrl,
        wrapper: true,
      };
    }
  }

  return null;
}

export function canonicalAtsJobUrl(identity: AtsIdentity): string | null {
  const token = (identity.token || "").trim();
  const jobId = (identity.jobId || "").trim();
  if (!token || !jobId) return null;
  if (identity.provider === "greenhouse") return `https://job-boards.greenhouse.io/${encodeURIComponent(token)}/jobs/${encodeURIComponent(jobId)}`;
  if (identity.provider === "ashby") return `https://jobs.ashbyhq.com/${encodeURIComponent(token)}/${encodeURIComponent(jobId)}`;
  if (identity.provider === "lever") return `https://jobs.lever.co/${encodeURIComponent(token)}/${encodeURIComponent(jobId)}`;
  if (identity.provider === "smartrecruiters") return `https://jobs.smartrecruiters.com/${encodeURIComponent(token)}/${encodeURIComponent(jobId)}`;
  if (identity.provider === "workable") return `https://apply.workable.com/j/${encodeURIComponent(jobId)}/apply`;
  return null;
}

export function applyUrlMatchesBoard(identity: AtsIdentity, sourceType: string, boardToken: string) {
  const provider = (sourceType || "").trim().toLowerCase();
  const token = (boardToken || "").trim().toLowerCase();
  if (!token) return false;
  if (identity.provider !== provider && !(provider === "sourced" && identity.provider === "workable")) return false;
  if (!identity.token) return identity.wrapper;
  return atsTokensMatch(identity.token, token);
}
