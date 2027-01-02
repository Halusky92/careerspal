import type { SupabaseClient } from "@supabase/supabase-js";
import { currentQualificationRulesId } from "../qualificationRules";
import { evaluateCandidates, normalizeGreenhouseRawJobsToCandidates } from "./greenhouseSteps";
import { syncPublishedSourcedJobs } from "./syncPublishedJobs";

type AdminSb = SupabaseClient<any, "public", any>;

type PublishedCandidate = {
  id: string;
  source_id: string;
  external_job_id: string;
  published_job_id: string | null;
  qualification_rules_id?: string | null;
};

const PAGE_SIZE = 200;
const PROCESS_BATCH = 40;

async function loadPublishedCandidatePage(
  sb: AdminSb,
  args: { sourceId?: string | null; from: number; pageSize?: number },
) {
  const pageSize = Math.min(PAGE_SIZE, Math.max(1, Number(args.pageSize) || PAGE_SIZE));
  const from = Math.max(0, Number(args.from) || 0);
  let q = sb
    .from("sourcing_sourced_job_candidates")
    .select("id,source_id,external_job_id,published_job_id,qualification_rules_id")
    .not("published_job_id", "is", null)
    .order("id", { ascending: true })
    .range(from, from + pageSize - 1);
  if (args.sourceId) q = q.eq("source_id", args.sourceId);
  let { data, error } = await q;
  if (error && /qualification_rules_id/i.test(error.message || "")) {
    let fallback = sb
      .from("sourcing_sourced_job_candidates")
      .select("id,source_id,external_job_id,published_job_id")
      .not("published_job_id", "is", null)
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (args.sourceId) fallback = fallback.eq("source_id", args.sourceId);
    const retry = await fallback;
    data = retry.data as typeof data;
    error = retry.error;
  }
  if (error) throw new Error(error.message || "Unable to load published candidates for re-qualification.");
  return ((data as PublishedCandidate[] | null) || []).filter((row) => row.published_job_id && row.external_job_id);
}

export async function loadAllPublishedCandidates(sb: AdminSb, sourceId?: string | null) {
  const rows: PublishedCandidate[] = [];
  for (let from = 0; from < 20_000; from += PAGE_SIZE) {
    const page = await loadPublishedCandidatePage(sb, { sourceId, from, pageSize: PAGE_SIZE });
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

async function requalifyBatch(sb: AdminSb, rows: PublishedCandidate[]) {
  const bySource = new Map<string, string[]>();
  for (const row of rows) {
    const ids = bySource.get(row.source_id) || [];
    ids.push(String(row.external_job_id));
    bySource.set(row.source_id, ids);
  }

  let normalized = 0;
  let evaluated = 0;
  let synced = 0;
  for (const [sid, externalIds] of bySource) {
    const norm = await normalizeGreenhouseRawJobsToCandidates(sb, {
      sourceId: sid,
      limit: Math.max(externalIds.length, 1),
      scanLimit: 4000,
      reparseExternalIds: externalIds,
      forceRequalify: true,
    });
    normalized += Number(norm.updated || 0) + Number(norm.inserted || 0);
    const ev = await evaluateCandidates(sb, {
      sourceId: sid,
      limit: Math.max(externalIds.length, 1),
      externalJobIds: externalIds,
    });
    evaluated += Number(ev.evaluated || 0);
    const sync = await syncPublishedSourcedJobs(sb, {
      sourceId: sid,
      limit: Math.min(200, Math.max(externalIds.length, 1)),
      forceRequalify: true,
      skipUnchangedPublished: false,
      externalJobIds: externalIds,
    });
    synced += Number(sync.processed || 0);
  }
  return { normalized, evaluated, synced, sourceIds: [...bySource.keys()] };
}

/** Separate path after a qualification-rule change. Pages the whole published catalog. */
export async function requalifyPublishedSourcedJobs(
  sb: AdminSb,
  args: {
    sourceId?: string | null;
    limit?: number;
    apply?: boolean;
    afterId?: string | null;
    pageSize?: number;
    timeBudgetMs?: number;
  },
) {
  const sourceId = (args.sourceId || "").trim() || null;
  const current = currentQualificationRulesId();
  const all = await loadAllPublishedCandidates(sb, sourceId);
  const stale = all.filter((row) => (row.qualification_rules_id || "").trim() !== current);
  const afterId = (args.afterId || "").trim();
  const pageSize = Math.min(PROCESS_BATCH, Math.max(1, Number(args.pageSize) || PROCESS_BATCH));
  const hardLimit = args.limit && args.limit > 0 ? Math.max(1, Number(args.limit)) : stale.length;
  const queue = stale.filter((row) => !afterId || row.id > afterId).slice(0, hardLimit);

  if (!args.apply) {
    return {
      apply: false,
      currentRulesId: current,
      processed: all.length,
      stale: stale.length,
      remaining: stale.length,
      afterId: null,
      nextAfterId: null,
      done: stale.length === 0,
      sourceIds: [...new Set(all.map((row) => row.source_id))],
    };
  }

  const deadline = args.timeBudgetMs && args.timeBudgetMs > 0 ? Date.now() + args.timeBudgetMs : null;
  let normalized = 0;
  let evaluated = 0;
  let synced = 0;
  let processed = 0;
  const sourceIds = new Set<string>();

  for (let offset = 0; offset < queue.length; offset += pageSize) {
    if (deadline && Date.now() >= deadline) break;
    const batch = queue.slice(offset, offset + pageSize);
    const out = await requalifyBatch(sb, batch);
    normalized += out.normalized;
    evaluated += out.evaluated;
    synced += out.synced;
    processed += batch.length;
    for (const sid of out.sourceIds) sourceIds.add(sid);
  }

  const nextAfterId = processed > 0 ? queue[processed - 1]?.id || afterId || null : afterId || null;
  const remainingRows = await loadAllPublishedCandidates(sb, sourceId);
  const remaining = remainingRows.filter((row) => (row.qualification_rules_id || "").trim() !== current).length;
  return {
    apply: true,
    currentRulesId: current,
    processed,
    stale: stale.length,
    remaining,
    afterId: afterId || null,
    nextAfterId,
    done: remaining === 0,
    normalized,
    evaluated,
    synced,
    sourceIds: [...sourceIds],
  };
}
