export const ALERT_JOB_PAGE = 200;
export const ALERT_JOB_MAX = 2000;
export const ALERT_ROW_PAGE = 200;
export const INBOX_LOOKBACK_DAYS = 21;

export type AlertJobsSince = {
  ms: number;
  iso: string;
};

export type AlertJobCursor = {
  id: string;
  published_at?: string | null;
};

type PageError = { message?: string; code?: string } | null;

type AlertJobsQuery = {
  eq: (column: string, value: string) => AlertJobsQuery;
  or: (filters: string) => AlertJobsQuery;
  order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) => AlertJobsQuery;
  limit: (count: number) => PromiseLike<{ data: unknown[] | null; error: PageError }>;
};

export type AlertJobsClient = {
  from: (table: string) => {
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

/** Next page starts after this stamp. Id breaks ties so a row is not skipped or repeated. */
export function alertJobsKeysetFilter(cursor: AlertJobCursor): string {
  const publishedAt = (cursor.published_at || "").trim();
  if (!publishedAt) return `id.gt.${cursor.id}`;
  return `published_at.lt.${publishedAt},and(published_at.eq.${publishedAt},id.gt.${cursor.id})`;
}

function jobCursor(row: AlertJobCursor | undefined): AlertJobCursor | null {
  const id = String(row?.id || "").trim();
  if (!id) return null;
  return { id, published_at: row?.published_at || null };
}

/**
 * Pages every published job in the lookback window with a stable keyset.
 * Offset pages can skip or repeat a row when a listing is inserted mid-read.
 * Hitting ALERT_JOB_MAX fails only when another row still exists.
 */
export async function loadPublishedAlertJobs<T extends AlertJobCursor>(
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
  const seen = new Set<string>();
  let cursor: AlertJobCursor | null = null;

  while (jobs.length < maxRows) {
    const take = Math.min(pageSize, maxRows - jobs.length);
    let query = db.from("jobs").select(options.select) as AlertJobsQuery;
    query = query.eq("status", "published");
    if (options.since) query = query.or(alertJobsLookbackFilter(options.since));
    if (cursor) query = query.or(alertJobsKeysetFilter(cursor));
    const { data, error } = await query
      .order("published_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: true })
      .limit(take);
    if (error) {
      return { ok: false, error: error.message || "Failed to load jobs." };
    }
    const page = (data || []) as T[];
    for (const row of page) {
      const id = String(row.id || "").trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      jobs.push(row);
    }
    if (page.length < take) return { ok: true, jobs };
    const next = jobCursor(page[page.length - 1]);
    if (!next) return { ok: false, error: "Alert job page is missing an id." };
    cursor = next;
  }

  let extraQuery = db.from("jobs").select("id,published_at") as AlertJobsQuery;
  extraQuery = extraQuery.eq("status", "published");
  if (options.since) extraQuery = extraQuery.or(alertJobsLookbackFilter(options.since));
  if (cursor) extraQuery = extraQuery.or(alertJobsKeysetFilter(cursor));
  const extra = await extraQuery
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: true })
    .limit(1);
  if (extra.error) {
    return { ok: false, error: extra.error.message || "Failed to load jobs." };
  }
  if ((extra.data || []).length > 0) {
    return { ok: false, error: "Alert job window exceeded the page cap." };
  }
  return { ok: true, jobs };
}

type PagedTableQuery = {
  order: (column: string, options?: { ascending?: boolean }) => PagedTableQuery;
  range: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: PageError }>;
};

/** Reads every row. PostgREST otherwise stops at the first page and later alerts never match. */
export async function loadAllTableRows<T>(
  db: AlertJobsClient,
  table: string,
  select: string,
  orderColumns: string | string[] = "id",
  pageSize = ALERT_ROW_PAGE,
): Promise<{ data: T[]; error: PageError }> {
  const columns = Array.isArray(orderColumns) ? orderColumns : [orderColumns];
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    let query = db.from(table).select(select) as PagedTableQuery;
    for (const column of columns) query = query.order(column, { ascending: true });
    const { data, error } = await query.range(offset, offset + pageSize - 1);
    if (error) return { data: rows, error };
    const page = (data || []) as T[];
    rows.push(...page);
    if (page.length < pageSize) return { data: rows, error: null };
  }
}
