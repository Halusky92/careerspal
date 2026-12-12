import { createHash } from "node:crypto";
import { CANONICAL_ORIGIN } from "../alerts/siteUrl";
import { indexingLiveEnabled } from "./credentials";
import { createJobSlug } from "../jobs";
import { compareIndexQueue } from "./select";

/** Documented Indexing API default: DefaultPublishRequestsPerDayPerProject is 200. */
export const GOOGLE_INDEXING_PUBLISH_QUOTA_CEILING = 200;
/** Daily cap when GOOGLE_INDEXING_DAILY_QUOTA is unset. The live schedule also passes dailyQuota=200. */
export const GOOGLE_INDEXING_DEFAULT_DAILY_QUOTA = GOOGLE_INDEXING_PUBLISH_QUOTA_CEILING;
export const GOOGLE_INDEXING_PER_RUN_CAP = GOOGLE_INDEXING_PUBLISH_QUOTA_CEILING;

export function resolveIndexingDailyQuota(raw: string | null | undefined): number {
  const parsed = Number(String(raw ?? "").trim());
  if (!Number.isFinite(parsed) || parsed < 1) return GOOGLE_INDEXING_DEFAULT_DAILY_QUOTA;
  return Math.min(GOOGLE_INDEXING_PUBLISH_QUOTA_CEILING, Math.floor(parsed));
}

export type NoticeType = "URL_UPDATED" | "URL_DELETED";
export type IndexVisibility = "job_posting" | "noindex" | "gone" | "public_without_posting" | "past_source";

export type IndexJobSnapshot = {
  id: string;
  title: string;
  company: string;
  location: string;
  workMode: string;
  employmentType: string;
  salaryLabel: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  salaryPeriod: string;
  applyUrl: string;
  description: string;
  descriptionSha?: string;
  contentHash: string;
  visibility: IndexVisibility;
  publishedAt?: string | null;
};

export type SentNotice = {
  url: string;
  jobId: string | null;
  type: NoticeType;
  fingerprint: string;
  sentAt: string;
};

export type IndexPlan = {
  aborted: string | null;
  liveSending: false;
  totalUpdated: number;
  totalDeleted: number;
  batchUpdated: number;
  batchDeleted: number;
  deferred: number;
  skippedUnchanged: number;
  sentToday: number;
  dailyQuota: number;
  remainingQuota: number;
  updated: Array<{ url: string; jobId: string; fingerprint: string }>;
  candidates: Array<{ url: string; jobId: string; fingerprint: string }>;
  deleted: Array<{ url: string; jobId: string | null; fingerprint: string }>;
};

export function googleIndexingLiveEnabled(): boolean {
  return indexingLiveEnabled();
}

export type ApprovalItem = {
  url: string;
  fingerprint: string;
  type: NoticeType;
};

export function parseApproval(body: unknown): ApprovalItem[] | null {
  if (!body || typeof body !== "object") return null;
  const items = (body as { items?: unknown }).items;
  if (!Array.isArray(items) || items.length < 1 || items.length > GOOGLE_INDEXING_PER_RUN_CAP) return null;
  const parsed: ApprovalItem[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    const url = typeof row.url === "string" ? row.url.trim() : "";
    const fingerprint = typeof row.fingerprint === "string" ? row.fingerprint.trim().toLowerCase() : "";
    const type = row.type === "URL_DELETED" ? "URL_DELETED" : row.type === "URL_UPDATED" ? "URL_UPDATED" : null;
    if (!url.startsWith(`${CANONICAL_ORIGIN}/jobs/`) || !/^[a-f0-9]{64}$/.test(fingerprint) || !type) return null;
    parsed.push({ url, fingerprint, type });
  }
  return parsed;
}

export function indexVisibility(input: {
  status?: string | null;
  onNiche: boolean;
  live: boolean;
  jobPosting: boolean;
  early?: boolean;
  pastSource?: boolean;
}): IndexVisibility {
  if (input.status !== "published" || !input.onNiche) return "gone";
  if (!input.live || input.early) return "noindex";
  if (input.pastSource) return "past_source";
  if (input.jobPosting) return "job_posting";
  return "public_without_posting";
}

export function canonicalJobUrl(job: Pick<IndexJobSnapshot, "id" | "title">): string {
  return `${CANONICAL_ORIGIN}/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`;
}

/** A single public role page. The homepage and the /jobs board never qualify. */
export function isIndexableJobPageUrl(url: string): boolean {
  const prefix = `${CANONICAL_ORIGIN}/jobs/`;
  if (!url.startsWith(prefix)) return false;
  const slug = url.slice(prefix.length);
  return slug.length > 0 && !slug.includes("/");
}

export function descriptionSha(description: string): string {
  return createHash("sha256").update(description.replace(/\s+/g, " ").trim()).digest("hex");
}

export function indexFingerprint(job: IndexJobSnapshot): string {
  const payload = {
    url: canonicalJobUrl(job),
    title: job.title.trim(),
    company: job.company.trim(),
    location: job.location.trim(),
    workMode: job.workMode.trim(),
    employmentType: job.employmentType.trim(),
    salaryLabel: job.salaryLabel.trim(),
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryCurrency: job.salaryCurrency.trim().toUpperCase(),
    salaryPeriod: job.salaryPeriod.trim().toLowerCase(),
    applyUrl: job.applyUrl.trim(),
    descriptionSha: job.descriptionSha || descriptionSha(job.description || ""),
    contentHash: job.contentHash.trim(),
  };
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

/**
 * URL_DELETED is only for a URL we already announced that the public site no longer
 * offers as an indexable job. `gone` is the 404 path (unpublished, off-niche, or missing).
 * `noindex` is the robots path (expired live window or the Premium window).
 * `past_source` is a public role whose source posting date is too old to offer as a current job.
 * A slug alias that still returns the role stays up: the page canonical points at the current slug,
 * so the old URL is not deleted.
 */
export function deleteReason(visibility: IndexVisibility): "noindex" | "gone" | "past_source" | null {
  if (visibility === "noindex") return "noindex";
  if (visibility === "gone") return "gone";
  if (visibility === "past_source") return "past_source";
  return null;
}

function latestByUrl(history: SentNotice[]): Map<string, SentNotice> {
  const sorted = [...history].sort((a, b) => a.sentAt.localeCompare(b.sentAt));
  const map = new Map<string, SentNotice>();
  for (const notice of sorted) map.set(notice.url, notice);
  return map;
}

function latestUpdatedByJob(history: SentNotice[]): Map<string, SentNotice[]> {
  const byJob = new Map<string, SentNotice[]>();
  for (const notice of history) {
    if (notice.type !== "URL_UPDATED" || !notice.jobId) continue;
    const rows = byJob.get(notice.jobId) || [];
    rows.push(notice);
    byJob.set(notice.jobId, rows);
  }
  for (const [jobId, rows] of byJob) {
    const latest = new Map<string, SentNotice>();
    for (const row of rows.sort((a, b) => a.sentAt.localeCompare(b.sentAt))) latest.set(row.url, row);
    byJob.set(jobId, [...latest.values()]);
  }
  return byJob;
}

export function planIndexNotifications(input: {
  jobs: IndexJobSnapshot[] | null;
  jobsReadOk: boolean;
  scanComplete: boolean;
  history: SentNotice[] | null;
  historyReadOk: boolean;
  sentToday: number;
  dailyQuota?: number;
  perRunCap?: number;
  includeDeletes?: boolean;
}): IndexPlan {
  const dailyQuota = input.dailyQuota && input.dailyQuota > 0 ? input.dailyQuota : GOOGLE_INDEXING_DEFAULT_DAILY_QUOTA;
  const perRunCap = input.perRunCap && input.perRunCap > 0 ? input.perRunCap : GOOGLE_INDEXING_PER_RUN_CAP;
  const sentToday = Math.max(0, input.sentToday || 0);
  const remainingQuota = Math.max(0, dailyQuota - sentToday);
  const room = Math.min(perRunCap, remainingQuota);
  const empty = {
    aborted: null as string | null,
    liveSending: false as const,
    totalUpdated: 0,
    totalDeleted: 0,
    batchUpdated: 0,
    batchDeleted: 0,
    deferred: 0,
    skippedUnchanged: 0,
    sentToday,
    dailyQuota,
    remainingQuota,
    updated: [] as IndexPlan["updated"],
    candidates: [] as IndexPlan["candidates"],
    deleted: [] as IndexPlan["deleted"],
  };
  if (!input.jobsReadOk || !input.jobs) {
    return { ...empty, aborted: "jobs_unreadable" };
  }
  if (!input.historyReadOk) {
    return { ...empty, aborted: "notifications_unavailable" };
  }
  if (input.jobs.length === 0 && (input.history || []).some((notice) => notice.type === "URL_UPDATED")) {
    return { ...empty, aborted: "empty_job_scan" };
  }

  const history = input.historyReadOk && input.history ? input.history : [];
  const queuedJobs = [...input.jobs].sort(compareIndexQueue);
  const deletesAllowed = input.includeDeletes !== false && input.historyReadOk && input.scanComplete;
  const latest = latestByUrl(history);
  const updatedUrls = new Map<string, { url: string; jobId: string; fingerprint: string }>();
  let skippedUnchanged = 0;

  for (const job of queuedJobs) {
    if (job.visibility !== "job_posting") continue;
    const url = canonicalJobUrl(job);
    if (!isIndexableJobPageUrl(url)) continue;
    const fingerprint = indexFingerprint(job);
    const prev = latest.get(url);
    if (prev?.type === "URL_UPDATED" && prev.fingerprint === fingerprint) {
      skippedUnchanged += 1;
      continue;
    }
    updatedUrls.set(url, { url, jobId: job.id, fingerprint });
  }

  const deleted: IndexPlan["deleted"] = [];
  if (deletesAllowed) {
    const jobsById = new Map(input.jobs.map((job) => [job.id, job]));
    const seenDelete = new Set<string>();
    for (const notices of latestUpdatedByJob(history).values()) {
      for (const notice of notices) {
        if (latest.get(notice.url)?.type === "URL_DELETED") continue;
        const job = notice.jobId ? jobsById.get(notice.jobId) : undefined;
        const stillPosted = job?.visibility === "job_posting" && canonicalJobUrl(job) === notice.url;
        if (stillPosted) continue;
        const removed = !job || deleteReason(job.visibility) != null;
        if (!removed || seenDelete.has(notice.url)) continue;
        seenDelete.add(notice.url);
        deleted.push({ url: notice.url, jobId: notice.jobId, fingerprint: notice.fingerprint });
      }
    }
  }

  const announced = new Set(
    history.filter((notice) => notice.type === "URL_UPDATED").map((notice) => notice.url),
  );
  const allUpdated = [...updatedUrls.values()];
  const orderedUpdates = [
    ...allUpdated.filter((item) => !announced.has(item.url)),
    ...allUpdated.filter((item) => announced.has(item.url)),
  ];
  const ordered = [
    ...orderedUpdates.map((item) => ({ kind: "updated" as const, item })),
    ...deleted.map((item) => ({ kind: "deleted" as const, item })),
  ];
  const batch = ordered.slice(0, room);
  return {
    aborted: null,
    liveSending: false,
    totalUpdated: orderedUpdates.length,
    totalDeleted: deleted.length,
    batchUpdated: batch.filter((item) => item.kind === "updated").length,
    batchDeleted: batch.filter((item) => item.kind === "deleted").length,
    deferred: Math.max(0, ordered.length - batch.length),
    skippedUnchanged,
    sentToday,
    dailyQuota,
    remainingQuota,
    updated: batch.filter((item) => item.kind === "updated").map((item) => item.item),
    candidates: orderedUpdates,
    deleted: batch.filter((item) => item.kind === "deleted").map((item) => item.item),
  };
}
