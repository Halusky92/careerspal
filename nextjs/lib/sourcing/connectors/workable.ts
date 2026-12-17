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
  workplace?: string | null;
  published_on?: string | null;
  city?: string | null;
  country?: string | null;
  state?: string | null;
  locations?: WorkableLocation[] | null;
  salary_currency_iso_code?: string | null;
  salary_frequency?: string | null;
  salary_from?: number | string | null;
  salary_to?: number | string | null;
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

export type WorkableDetail = {
  description?: string | null;
  requirements?: string | null;
  benefits?: string | null;
  remote?: boolean | null;
  workplace?: string | null;
  locations?: WorkableLocation[] | null;
  department?: string | string[] | null;
  employment_type?: string | null;
  salary_currency_iso_code?: string | null;
  salary_frequency?: string | null;
  salary_from?: number | string | null;
  salary_to?: number | string | null;
};

function listedJobs(json: WidgetResponse): WorkableJob[] {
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

/** Titles and locations only. The description is a separate call per role. */
export async function fetchWorkableJobList(account: string): Promise<WorkableJob[]> {
  const token = (account || "").trim();
  if (!token) return [];
  const url = `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(token)}`;
  const res = await fetch(url, {
    method: "GET",
    headers: headers(),
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Workable list failed (${res.status})`);
  const json = (await res.json()) as WidgetResponse;
  return listedJobs(json);
}

export function mergeWorkableDetail(list: WorkableJob, detail: WorkableDetail | null | undefined): WorkableJob {
  if (!detail) return list;
  const description = [detail.description, detail.requirements, detail.benefits]
    .map((part) => (part || "").trim())
    .filter(Boolean)
    .join("\n");
  const department = Array.isArray(detail.department)
    ? detail.department.map((part) => String(part || "").trim()).filter(Boolean).join(", ")
    : (detail.department || "").trim();
  const remote =
    list.telecommuting === true || detail.remote === true || String(detail.workplace || "").toLowerCase() === "remote";
  const shortcode = String(list.shortcode || "").trim();
  return {
    ...list,
    description: description || list.description || null,
    department: department || list.department || null,
    telecommuting: remote,
    workplace: (detail.workplace || list.workplace || "").trim() || null,
    locations: detail.locations?.length ? detail.locations : list.locations,
    employment_type: detail.employment_type || list.employment_type || null,
    application_url: list.application_url || (shortcode ? `https://apply.workable.com/j/${shortcode}/apply` : null),
    salary_currency_iso_code: detail.salary_currency_iso_code ?? list.salary_currency_iso_code ?? null,
    salary_frequency: detail.salary_frequency ?? list.salary_frequency ?? null,
    salary_from: detail.salary_from ?? list.salary_from ?? null,
    salary_to: detail.salary_to ?? list.salary_to ?? null,
  };
}

export async function fetchWorkableJobDetail(account: string, shortcode: string): Promise<WorkableDetail | null> {
  const token = (account || "").trim();
  const id = (shortcode || "").trim();
  if (!token || !id) return null;
  const url = `https://apply.workable.com/api/v1/accounts/${encodeURIComponent(token)}/jobs/${encodeURIComponent(id)}`;
  const res = await fetch(url, {
    method: "GET",
    headers: headers(),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Workable detail failed (${res.status})`);
  return (await res.json()) as WorkableDetail;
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
  return listedJobs(json);
}
