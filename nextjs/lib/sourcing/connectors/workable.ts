export type WorkableLocation = {
  country?: string | null;
  countryCode?: string | null;
  city?: string | null;
  region?: string | null;
  hidden?: boolean | null;
};

export type WorkableJob = {
  shortcode?: string | null;
  title?: string | null;
  url?: string | null;
  application_url?: string | null;
  description?: string | null;
  employment_type?: string | null;
  department?: string | null;
  telecommuting?: boolean | null;
  published_on?: string | null;
  city?: string | null;
  country?: string | null;
  state?: string | null;
  locations?: WorkableLocation[] | null;
};

type WidgetResponse = {
  name?: string | null;
  jobs?: WorkableJob[] | null;
};

function headers() {
  return { Accept: "application/json", "User-Agent": "CareersPalSourcing/1.0" };
}

export function inferWorkableBoardTokenFromUrl(value: string): string | null {
  try {
    const url = new URL(value.startsWith("http") ? value : `https://${value}`);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (host !== "apply.workable.com" && !host.endsWith(".workable.com")) return null;
    const token = url.pathname.split("/").filter(Boolean)[0] || "";
    if (!token || token === "j" || token === "api" || token === "jobs") return null;
    return token.toLowerCase();
  } catch {
    return null;
  }
}

/** Public careers widget. `details=true` includes the description in the same response. */
export async function fetchWorkableBoard(account: string): Promise<WorkableJob[]> {
  const token = (account || "").trim();
  if (!token) return [];
  const url = `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(token)}?details=true`;
  const res = await fetch(url, {
    method: "GET",
    headers: headers(),
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Workable list failed (${res.status})`);
  const json = (await res.json()) as WidgetResponse;
  const seen = new Set<string>();
  const jobs: WorkableJob[] = [];
  for (const job of json.jobs || []) {
    const id = String(job.shortcode || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    jobs.push(job);
  }
  return jobs;
}
