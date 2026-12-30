export const ALERT_JOB_PAGE = 200;
export const ALERT_JOB_MAX = 2000;
export const INBOX_LOOKBACK_DAYS = 21;

export type AlertJobsSince = {
  ms: number;
  iso: string;
};

type PageError = { message?: string } | null;

type AlertJobsQuery = {
  eq: (column: string, value: string) => AlertJobsQuery;
  or: (filters: string) => AlertJobsQuery;
  order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) => AlertJobsQuery;
  range: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: PageError }>;
};

export type AlertJobsClient = {
  from: (table: "jobs") => {
    select: (columns: string) => unknown;
  };
};

/** Same lookback the digest already used: source time, publish time, or created time. */
export function alertJobsLookbackFilter(since: AlertJobsSince): string {
  return `timestamp.gte.${since.ms},published_at.gte.${since.iso},created_at.gte.${since.iso}`;
}

export function alertJobsSince(now: Date, lookbackDays: number): AlertJobsSince {
  const start = new Date(now.getTime() - lookbackDays * 24 * 60 * 60 * 1000);
  return { ms: start.getTime(), iso: start.toISOString() };
}

/**
 * Pages every published job in the lookback window.
 * A hard 80-row read skipped newer listings once the window grew past that cap.
 * Hitting ALERT_JOB_MAX with a full last page fails instead of silently dropping the rest.
 */
export async function loadPublishedAlertJobs<T>(
  db: AlertJobsClient,
  options: {
    select: string;
    since?: AlertJobsSince | null;
    pageSize?: number;
    maxRows?: number;
  },
): Promise<{ ok: true; jobs: T[] } | { ok: false; error: string }> {
  const pageSize = options.pageSize ?? ALERT_JOB_PAGE;
  const maxRows = options.maxRows ?? ALERT_JOB_MAX;
  const jobs: T[] = [];

  for (let offset = 0; offset < maxRows; offset += pageSize) {
    let query = db.from("jobs").select(options.select) as AlertJobsQuery;
    query = query.eq("status", "published");
    if (options.since) query = query.or(alertJobsLookbackFilter(options.since));
    const { data, error } = await query
      .order("published_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) {
      return { ok: false, error: error.message || "Failed to load jobs." };
    }
    const page = (data || []) as T[];
    jobs.push(...page);
    if (page.length < pageSize) return { ok: true, jobs };
  }

  return { ok: false, error: "Alert job window exceeded the page cap." };
}
