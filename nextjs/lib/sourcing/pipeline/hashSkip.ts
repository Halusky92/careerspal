import type { SupabaseClient } from "@supabase/supabase-js";
import { currentQualificationRulesId, qualificationRulesChanged } from "../qualificationRules";

type AdminSb = SupabaseClient<any, "public", any>;

export type HashSkipDecisionInput = {
  hasCandidate: boolean;
  published: boolean;
  previousHash: string | null;
  nextHash: string | null;
  candidateHash?: string | null;
  boardPartial?: boolean;
  returnedAfterAbsence?: boolean;
  storedRulesId?: string | null;
  forceRequalify?: boolean;
};

export function hashesMatch(left?: string | null, right?: string | null): boolean {
  return Boolean(left) && Boolean(right) && left === right;
}

/** Full parse stays on for a new id, a changed hash, a missing candidate, a partial board, a returning role, or an unverified rule set. */
export function canSkipUnchangedPublished(args: HashSkipDecisionInput): boolean {
  if (args.forceRequalify) return false;
  if (args.boardPartial) return false;
  if (args.returnedAfterAbsence) return false;
  if (!args.hasCandidate) return false;
  if (!args.published) return false;
  if (!hashesMatch(args.previousHash, args.nextHash)) return false;
  if (args.candidateHash && !hashesMatch(args.candidateHash, args.nextHash)) return false;
  if (qualificationRulesChanged(args.storedRulesId)) return false;
  return true;
}

export function canSkipUnchangedUnpublished(args: {
  hasCandidate: boolean;
  previousHash: string | null;
  nextHash: string | null;
  reparse: boolean;
}): boolean {
  if (!args.hasCandidate) return false;
  if (args.reparse) return false;
  return hashesMatch(args.previousHash, args.nextHash);
}

export function greenhouseUpdatedAt(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const value = (payload as { updated_at?: unknown }).updated_at;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function canSkipPublishedDetailFetch(args: {
  published: boolean;
  hasCandidate: boolean;
  boardPartial?: boolean;
  returnedAfterAbsence?: boolean;
  storedRulesId?: string | null;
  forceRequalify?: boolean;
  storedUpdatedAt?: string | null;
  listUpdatedAt?: string | null;
  storedHash?: string | null;
  candidateHash?: string | null;
  listHash?: string | null;
}): boolean {
  if (args.forceRequalify || args.boardPartial || args.returnedAfterAbsence) return false;
  if (!args.hasCandidate || !args.published) return false;
  if (qualificationRulesChanged(args.storedRulesId)) return false;
  // Greenhouse list updated_at is not a content hash. Description and pay live on the detail.
  // Skip a published detail fetch only when the list payload hash matches the stored payload.
  if (!args.listHash) return false;
  return hashesMatch(args.storedHash, args.listHash) && hashesMatch(args.candidateHash || args.storedHash, args.listHash);
}

export function verifiedSighting(args: {
  boardSucceeded: boolean;
  boardPartial?: boolean;
  externalJobId: string;
  liveExternalIds: ReadonlySet<string>;
}): boolean {
  if (!args.boardSucceeded || args.boardPartial) return false;
  const id = (args.externalJobId || "").trim();
  return Boolean(id) && args.liveExternalIds.has(id);
}

export type PublishedSkipRow = {
  candidateId: string;
  rawJobId: string;
  externalJobId: string;
  publishedJobId: string;
  candidateHash: string | null;
  rawHash: string | null;
  storedUpdatedAt: string | null;
  missingBoardStreak: number;
  storedRulesId: string | null;
};

export async function loadPublishedSkipIndex(sb: AdminSb, sourceId: string): Promise<Map<string, PublishedSkipRow>> {
  const index = new Map<string, PublishedSkipRow>();
  const page = 1000;
  for (let from = 0; from < 20_000; from += page) {
    let query = sb
      .from("sourcing_sourced_job_candidates")
      .select(
        "id,raw_job_id,external_job_id,published_job_id,payload_hash,missing_board_streak,qualification_rules_id,sourcing_sourced_jobs_raw(payload_hash,raw_payload)",
      )
      .eq("source_id", sourceId)
      .not("published_job_id", "is", null)
      .range(from, from + page - 1);
    let { data, error } = await query;
    if (error && /qualification_rules_id/i.test(error.message || "")) {
      const fallback = await sb
        .from("sourcing_sourced_job_candidates")
        .select(
          "id,raw_job_id,external_job_id,published_job_id,payload_hash,missing_board_streak,sourcing_sourced_jobs_raw(payload_hash,raw_payload)",
        )
        .eq("source_id", sourceId)
        .not("published_job_id", "is", null)
        .range(from, from + page - 1);
      data = fallback.data as typeof data;
      error = fallback.error;
    }
    if (error) throw new Error(error.message || "Unable to load published skip index.");
    const rows =
      (data as Array<{
        id: string;
        raw_job_id: string;
        external_job_id: string;
        published_job_id: string | null;
        payload_hash: string | null;
        missing_board_streak?: number | null;
        qualification_rules_id?: string | null;
        sourcing_sourced_jobs_raw?:
          | { payload_hash?: string | null; raw_payload?: unknown }
          | Array<{ payload_hash?: string | null; raw_payload?: unknown }>
          | null;
      }> | null) || [];
    for (const row of rows) {
      const publishedJobId = String(row.published_job_id || "").trim();
      const externalJobId = String(row.external_job_id || "").trim();
      if (!publishedJobId || !externalJobId) continue;
      const raw = Array.isArray(row.sourcing_sourced_jobs_raw)
        ? row.sourcing_sourced_jobs_raw[0]
        : row.sourcing_sourced_jobs_raw;
      index.set(externalJobId, {
        candidateId: row.id,
        rawJobId: row.raw_job_id,
        externalJobId,
        publishedJobId,
        candidateHash: row.payload_hash,
        rawHash: raw?.payload_hash || null,
        storedUpdatedAt: greenhouseUpdatedAt(raw?.raw_payload),
        missingBoardStreak: Number(row.missing_board_streak) || 0,
        storedRulesId: row.qualification_rules_id || null,
      });
    }
    if (rows.length < page) break;
  }
  return index;
}

export async function stampQualificationRulesId(sb: AdminSb, candidateIds: readonly string[]) {
  const ids = [...new Set(candidateIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return;
  const rulesId = currentQualificationRulesId();
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const stamped = await sb.from("sourcing_sourced_job_candidates").update({ qualification_rules_id: rulesId }).in("id", chunk);
    if (stamped.error && /qualification_rules_id/i.test(stamped.error.message || "")) return;
  }
}

export async function touchVerifiedPublishedSightings(
  sb: AdminSb,
  args: { sourceId: string; liveExternalIds: readonly string[]; boardSucceeded: boolean; boardPartial?: boolean },
) {
  if (!args.boardSucceeded || args.boardPartial) return { touched: 0 };
  const live = new Set(args.liveExternalIds.map((id) => String(id).trim()).filter(Boolean));
  if (live.size === 0) return { touched: 0 };
  const index = await loadPublishedSkipIndex(sb, args.sourceId);
  const candidateIds: string[] = [];
  const jobIds: string[] = [];
  const rawIds: string[] = [];
  for (const row of index.values()) {
    if (!live.has(row.externalJobId)) continue;
    candidateIds.push(row.candidateId);
    jobIds.push(row.publishedJobId);
    rawIds.push(row.rawJobId);
  }
  await recordVerifiedLastSeen(sb, { candidateIds, jobIds, rawIds });
  return { touched: candidateIds.length };
}

export async function recordVerifiedLastSeen(
  sb: AdminSb,
  args: {
    candidateIds: readonly string[];
    jobIds: readonly string[];
    rawIds?: readonly string[];
    seenAt?: string;
  },
) {
  const now = args.seenAt || new Date().toISOString();
  const candidateIds = [...new Set(args.candidateIds.map((id) => id.trim()).filter(Boolean))];
  const jobIds = [...new Set(args.jobIds.map((id) => id.trim()).filter(Boolean))];
  const rawIds = [...new Set((args.rawIds || []).map((id) => id.trim()).filter(Boolean))];

  for (let i = 0; i < rawIds.length; i += 100) {
    const chunk = rawIds.slice(i, i + 100);
    const seen = await sb.from("sourcing_sourced_jobs_raw").update({ last_seen_at: now }).in("id", chunk);
    if (seen.error && /last_seen_at/i.test(seen.error.message || "")) break;
  }
  for (let i = 0; i < candidateIds.length; i += 100) {
    const chunk = candidateIds.slice(i, i + 100);
    const seen = await sb.from("sourcing_sourced_job_candidates").update({ last_seen_at: now }).in("id", chunk);
    if (seen.error && /last_seen_at/i.test(seen.error.message || "")) break;
  }
  for (let i = 0; i < jobIds.length; i += 100) {
    const chunk = jobIds.slice(i, i + 100);
    const seen = await sb.from("jobs").update({ last_seen_at: now }).in("id", chunk).eq("status", "published");
    if (seen.error && /last_seen_at/i.test(seen.error.message || "")) break;
  }
}
