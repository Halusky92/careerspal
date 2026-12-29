export type PublishedTodayRow = {
  identity: string;
  date: string;
  publishedAt: string;
  publishedJobId: string;
  applyUrl?: string | null;
  company?: string | null;
  ats: string;
  slug?: string | null;
  region?: string | null;
  jobId?: string | null;
  title?: string | null;
  score?: number | null;
};

export type PublishedJobSnapshot = {
  id?: string | null;
  status?: string | null;
  apply_url?: string | null;
};

export type ApplyProbeSnapshot = {
  dead: boolean;
  reason: string;
};

export type CurrentCheckRow = PublishedTodayRow & {
  current: boolean;
  reason: string;
};

export function mergePublishedToday(previous: PublishedTodayRow[], next: PublishedTodayRow[]) {
  const byKey = new Map<string, PublishedTodayRow>();
  for (const row of previous) {
    if (row.identity) byKey.set(row.identity, row);
  }
  for (const row of next) {
    if (!row.identity || byKey.has(row.identity)) continue;
    byKey.set(row.identity, row);
  }
  return Array.from(byKey.values());
}

export function offersPublishedEarlierToday(args: {
  records: PublishedTodayRow[];
  date: string;
  runStartedAt: string;
}) {
  const started = Date.parse(args.runStartedAt);
  return args.records.filter((row) => {
    if (row.date !== args.date || !row.publishedJobId) return false;
    const publishedAt = Date.parse(row.publishedAt);
    if (Number.isNaN(publishedAt) || Number.isNaN(started)) return false;
    return publishedAt < started;
  });
}

export function publishedOfferStillCurrent(args: {
  job: PublishedJobSnapshot | null;
  probe: ApplyProbeSnapshot | null;
}): { current: boolean; reason: string } {
  if (!args.job?.id) return { current: false, reason: "job_missing" };
  if (args.job.status !== "published") return { current: false, reason: `job_not_published:${args.job.status || "unknown"}` };
  const applyUrl = (args.job.apply_url || "").trim();
  if (!applyUrl || applyUrl === "#") return { current: false, reason: "apply_url_missing" };
  if (!args.probe) return { current: false, reason: "apply_probe_missing" };
  if (args.probe.dead) return { current: false, reason: `apply_dead:${args.probe.reason}` };
  return { current: true, reason: "still_current" };
}

export function currentCheckReportRows(rows: CurrentCheckRow[]) {
  return rows.map((row) => ({
    company: row.company,
    ats: row.ats,
    slug: row.slug,
    region: row.region,
    jobId: row.jobId,
    title: row.title,
    score: row.score ?? null,
    reason: row.current ? "still_current" : row.reason,
  }));
}
