import { candidateIdentity, identityKey, type CandidateIdentity } from "./identity";
import { cityVariantGroupKey } from "./quality";

export const QUEUE_STATES = ["waiting", "published", "rejected", "duplicate", "waiting_recheck"] as const;
export type QueueState = (typeof QUEUE_STATES)[number];

export type CandidateQueueRow = CandidateIdentity & {
  identity: string;
  company?: string | null;
  title?: string | null;
  score?: number | null;
  applyUrl?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  salaryPeriod?: string | null;
  salaryTextRaw?: string | null;
  location?: string | null;
  description?: string | null;
  descriptionHash?: string | null;
  applyLive?: string | null;
  state: QueueState;
  reason: string;
  scanRunId?: string | null;
  scanFinishedAt?: string | null;
  firstSeenAt: string;
  updatedAt: string;
};

const TERMINAL: QueueState[] = ["published", "rejected", "duplicate"];
const OPEN: QueueState[] = ["waiting", "waiting_recheck"];

export function isQueueState(value: unknown): value is QueueState {
  return typeof value === "string" && (QUEUE_STATES as readonly string[]).includes(value);
}

export function isOpenQueueState(state: QueueState) {
  return OPEN.includes(state);
}

export function parseCandidateQueue(raw: unknown): CandidateQueueRow[] {
  const rows = Array.isArray(raw) ? raw : [];
  const out: CandidateQueueRow[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const identity = candidateIdentity({
      ats: String(record.ats || ""),
      slug: String(record.slug || ""),
      region: String(record.region || ""),
      jobId: String(record.jobId || record.job_id || ""),
    });
    if (!identity) continue;
    const key = identityKey(identity);
    if (seen.has(key)) continue;
    seen.add(key);
    const state = isQueueState(record.state) ? record.state : "waiting";
    const now = typeof record.updatedAt === "string" ? record.updatedAt : new Date().toISOString();
    out.push({
      ...identity,
      identity: key,
      company: typeof record.company === "string" ? record.company : null,
      title: typeof record.title === "string" ? record.title : null,
      score: typeof record.score === "number" ? record.score : null,
      applyUrl:
        typeof record.applyUrl === "string"
          ? record.applyUrl
          : typeof record.apply_url === "string"
            ? record.apply_url
            : null,
      salaryMin:
        typeof record.salaryMin === "number"
          ? record.salaryMin
          : typeof record.salary_min === "number"
            ? record.salary_min
            : null,
      salaryMax:
        typeof record.salaryMax === "number"
          ? record.salaryMax
          : typeof record.salary_max === "number"
            ? record.salary_max
            : null,
      salaryCurrency:
        typeof record.salaryCurrency === "string"
          ? record.salaryCurrency
          : typeof record.salary_currency === "string"
            ? record.salary_currency
            : null,
      salaryPeriod:
        typeof record.salaryPeriod === "string"
          ? record.salaryPeriod
          : typeof record.salary_period === "string"
            ? record.salary_period
            : null,
      salaryTextRaw:
        typeof record.salaryTextRaw === "string"
          ? record.salaryTextRaw
          : typeof record.salary_text_raw === "string"
            ? record.salary_text_raw
            : null,
      location: typeof record.location === "string" ? record.location : null,
      description: typeof record.description === "string" ? record.description : null,
      descriptionHash:
        typeof record.descriptionHash === "string"
          ? record.descriptionHash
          : typeof record.description_hash === "string"
            ? record.description_hash
            : null,
      applyLive:
        typeof record.applyLive === "string"
          ? record.applyLive
          : typeof record.apply_live === "string"
            ? record.apply_live
            : null,
      state,
      reason: typeof record.reason === "string" && record.reason.trim() ? record.reason : state,
      scanRunId: typeof record.scanRunId === "string" ? record.scanRunId : typeof record.scan_run_id === "string" ? record.scan_run_id : null,
      scanFinishedAt:
        typeof record.scanFinishedAt === "string"
          ? record.scanFinishedAt
          : typeof record.scan_finished_at === "string"
            ? record.scan_finished_at
            : null,
      firstSeenAt: typeof record.firstSeenAt === "string" ? record.firstSeenAt : now,
      updatedAt: now,
    });
  }
  return out;
}

export function queueRowFromScanOffer(
  offer: Record<string, unknown>,
  args: { scanRunId?: string | null; scanFinishedAt?: string | null; now?: string } = {},
): CandidateQueueRow | null {
  const parsed = parseCandidateQueue([
    {
      ...offer,
      state: offer.state,
      reason: offer.reason,
      scanRunId: args.scanRunId,
      scanFinishedAt: args.scanFinishedAt,
      firstSeenAt: args.now,
      updatedAt: args.now,
    },
  ]);
  const row = parsed[0];
  if (!row) return null;
  const applyLive = row.applyLive || "";
  if (!isQueueState(offer.state)) {
    if (/temporary\s*403|\b403\b/i.test(applyLive)) {
      row.state = "waiting_recheck";
      row.reason = "apply_unconfirmed";
    } else {
      row.state = "waiting";
      row.reason = "waiting_for_handoff";
    }
  }
  return row;
}

function preferRow(existing: CandidateQueueRow, incoming: CandidateQueueRow): CandidateQueueRow {
  if (existing.state === "published") return existing;
  if (incoming.state === "published") return incoming;
  if (TERMINAL.includes(existing.state) && isOpenQueueState(incoming.state)) return existing;
  if (isOpenQueueState(existing.state) && TERMINAL.includes(incoming.state)) {
    return { ...existing, ...incoming, firstSeenAt: existing.firstSeenAt };
  }
  if (isOpenQueueState(existing.state) && isOpenQueueState(incoming.state)) {
    return {
      ...existing,
      ...incoming,
      state: existing.state === "waiting_recheck" || incoming.state === "waiting_recheck" ? "waiting_recheck" : "waiting",
      firstSeenAt: existing.firstSeenAt,
      scanRunId: existing.scanRunId || incoming.scanRunId,
      scanFinishedAt: existing.scanFinishedAt || incoming.scanFinishedAt,
    };
  }
  return { ...existing, ...incoming, firstSeenAt: existing.firstSeenAt };
}

export function mergeCandidateQueues(...queues: CandidateQueueRow[][]): CandidateQueueRow[] {
  const byKey = new Map<string, CandidateQueueRow>();
  for (const queue of queues) {
    for (const row of queue) {
      const existing = byKey.get(row.identity);
      byKey.set(row.identity, existing ? preferRow(existing, row) : row);
    }
  }
  return Array.from(byKey.values());
}

export function restorePreviousScanQueue(args: {
  previousQueue?: unknown;
  previousHandoffQueue?: unknown;
  previousPublishCandidates?: unknown;
  scanRunId?: string | null;
  scanFinishedAt?: string | null;
  now?: string;
}): CandidateQueueRow[] {
  const fromQueue = parseCandidateQueue(args.previousQueue);
  const fromHandoff = parseCandidateQueue(args.previousHandoffQueue);
  if (fromQueue.length > 0 || fromHandoff.length > 0) {
    return enqueueScanCandidates({
      previous: fromQueue,
      incoming: fromHandoff,
      now: args.now,
    });
  }
  const publishCandidates = Array.isArray(args.previousPublishCandidates) ? args.previousPublishCandidates : [];
  return enqueueScanCandidates({
    previous: [],
    incoming: publishCandidates as Array<Record<string, unknown>>,
    scanRunId: args.scanRunId,
    scanFinishedAt: args.scanFinishedAt,
    now: args.now,
  });
}

export function enqueueScanCandidates(args: {
  previous: CandidateQueueRow[];
  incoming: Array<Record<string, unknown> | CandidateQueueRow>;
  scanRunId?: string | null;
  scanFinishedAt?: string | null;
  now?: string;
}): CandidateQueueRow[] {
  const now = args.now || new Date().toISOString();
  const incoming = args.incoming
    .map((offer) =>
      queueRowFromScanOffer(offer as Record<string, unknown>, {
        scanRunId: args.scanRunId,
        scanFinishedAt: args.scanFinishedAt,
        now,
      }),
    )
    .filter((row): row is CandidateQueueRow => Boolean(row));
  const kept = args.previous.filter((row) => isOpenQueueState(row.state) || TERMINAL.includes(row.state));
  return markCityVariantDuplicates(mergeCandidateQueues(kept, incoming), now);
}

export function markCityVariantDuplicates(queue: CandidateQueueRow[], now = new Date().toISOString()): CandidateQueueRow[] {
  const groups = new Map<string, CandidateQueueRow[]>();
  for (const row of queue) {
    if (!isOpenQueueState(row.state)) continue;
    const key = cityVariantGroupKey({
      company: row.company,
      title: row.title,
      description: row.description,
      salaryMin: row.salaryMin,
      salaryMax: row.salaryMax,
      salaryCurrency: row.salaryCurrency,
    });
    if (!key) continue;
    const list = groups.get(key) || [];
    list.push(row);
    groups.set(key, list);
  }
  const duplicateOf = new Map<string, string>();
  for (const rows of groups.values()) {
    if (rows.length < 2) continue;
    const hashes = new Set(
      rows
        .map((row) => row.descriptionHash || "")
        .filter(Boolean),
    );
    if (hashes.size > 1) continue;
    const locations = new Set(rows.map((row) => (row.location || "").trim().toLowerCase()).filter(Boolean));
    const sameRole = hashes.size === 1 || locations.size > 1 || rows.every((row) => !row.description);
    if (!sameRole) continue;
    const ordered = [...rows].sort((left, right) => left.identity.localeCompare(right.identity));
    const keeper = ordered[0];
    for (const row of ordered.slice(1)) duplicateOf.set(row.identity, keeper.identity);
  }
  return queue.map((row) => {
    const keeper = duplicateOf.get(row.identity);
    if (!keeper) return row;
    return {
      ...row,
      state: "duplicate",
      reason: `city_variant_duplicate:${keeper}`,
      updatedAt: now,
    };
  });
}

export function openQueueRows(queue: CandidateQueueRow[]) {
  return queue.filter((row) => isOpenQueueState(row.state));
}

export function companiesFromOpenQueue(queue: CandidateQueueRow[]) {
  const seen = new Set<string>();
  const out: Array<{ ats: string; slug: string; region: string; company?: string | null; candidate_count: number }> = [];
  for (const row of openQueueRows(queue)) {
    const key = `${row.ats}|${row.slug.toLowerCase()}|${row.region}`;
    if (seen.has(key)) {
      const existing = out.find((item) => `${item.ats}|${item.slug.toLowerCase()}|${item.region}` === key);
      if (existing) existing.candidate_count += 1;
      continue;
    }
    seen.add(key);
    out.push({ ats: row.ats, slug: row.slug, region: row.region, company: row.company, candidate_count: 1 });
  }
  return out;
}

export function updateQueueRow(
  queue: CandidateQueueRow[],
  identity: string,
  patch: Partial<Pick<CandidateQueueRow, "state" | "reason" | "applyLive" | "description" | "descriptionHash" | "score" | "title" | "company">>,
  now = new Date().toISOString(),
) {
  return queue.map((row) => (row.identity === identity ? { ...row, ...patch, updatedAt: now } : row));
}

export function queueHasOpenWork(queue: CandidateQueueRow[]) {
  return openQueueRows(queue).length > 0;
}

export function collectQueuesFromScanRuns(
  runs: Array<{
    scanRunId?: string | null;
    scanFinishedAt?: string | null;
    queue?: unknown;
    publishCandidates?: unknown;
  }>,
) {
  const queues: CandidateQueueRow[][] = [];
  for (const run of runs) {
    const fromQueue = parseCandidateQueue(run.queue);
    if (fromQueue.length > 0) {
      queues.push(fromQueue);
      continue;
    }
    const incoming = Array.isArray(run.publishCandidates) ? run.publishCandidates : [];
    queues.push(
      enqueueScanCandidates({
        previous: [],
        incoming: incoming as Array<Record<string, unknown>>,
        scanRunId: run.scanRunId,
        scanFinishedAt: run.scanFinishedAt,
      }),
    );
  }
  return mergeCandidateQueues(...queues);
}

export function publishedIdentitiesFromQueue(queue: CandidateQueueRow[]) {
  return new Set(queue.filter((row) => row.state === "published").map((row) => row.identity));
}
