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

async function loadPublishedCandidates(sb: AdminSb, sourceId?: string | null, limit = 200) {
  let q = sb
    .from("sourcing_sourced_job_candidates")
    .select("id,source_id,external_job_id,published_job_id,qualification_rules_id")
    .not("published_job_id", "is", null)
    .order("updated_at", { ascending: false })
    .limit(Math.min(500, Math.max(1, limit)));
  if (sourceId) q = q.eq("source_id", sourceId);
  let { data, error } = await q;
  if (error && /qualification_rules_id/i.test(error.message || "")) {
    let fallback = sb
      .from("sourcing_sourced_job_candidates")
      .select("id,source_id,external_job_id,published_job_id")
      .not("published_job_id", "is", null)
      .order("updated_at", { ascending: false })
      .limit(Math.min(500, Math.max(1, limit)));
    if (sourceId) fallback = fallback.eq("source_id", sourceId);
    const retry = await fallback;
    data = retry.data as typeof data;
    error = retry.error;
  }
  if (error) throw new Error(error.message || "Unable to load published candidates for re-qualification.");
  return ((data as PublishedCandidate[] | null) || []).filter((row) => row.published_job_id && row.external_job_id);
}

/** Separate path after a qualification-rule change. Nightly hash skip stays off until this run stamps the new id. */
export async function requalifyPublishedSourcedJobs(
  sb: AdminSb,
  args: { sourceId?: string | null; limit?: number; apply?: boolean },
) {
  const sourceId = (args.sourceId || "").trim() || null;
  const limit = Math.min(500, Math.max(1, Number(args.limit) || 200));
  const rows = await loadPublishedCandidates(sb, sourceId, limit);
  const current = currentQualificationRulesId();
  const stale = rows.filter((row) => (row.qualification_rules_id || "") !== current);
  if (!args.apply) {
    return {
      apply: false,
      currentRulesId: current,
      processed: rows.length,
      stale: stale.length,
      sourceIds: [...new Set(rows.map((row) => row.source_id))],
    };
  }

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
      limit,
      scanLimit: 4000,
      reparseExternalIds: externalIds,
      forceRequalify: true,
    });
    normalized += Number(norm.updated || 0) + Number(norm.inserted || 0);
    const ev = await evaluateCandidates(sb, {
      sourceId: sid,
      limit,
      externalJobIds: externalIds,
    });
    evaluated += Number(ev.evaluated || 0);
    const sync = await syncPublishedSourcedJobs(sb, {
      sourceId: sid,
      limit: Math.min(200, limit),
      forceRequalify: true,
      skipUnchangedPublished: false,
    });
    synced += Number(sync.processed || 0);
  }

  return {
    apply: true,
    currentRulesId: current,
    processed: rows.length,
    stale: stale.length,
    normalized,
    evaluated,
    synced,
    sourceIds: [...bySource.keys()],
  };
}
