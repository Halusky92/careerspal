import type { SupabaseClient } from "@supabase/supabase-js";

type AdminSb = SupabaseClient<any, "public", any>;

/** Live board ids that are not already stored for this source. Order follows the board. A refresh id is fetched again even when it is already stored. */
export function idsToFetch(
  listed: readonly string[],
  known: ReadonlySet<string>,
  refresh: ReadonlySet<string> = new Set(),
): string[] {
  const seen = new Set<string>();
  const fresh: string[] = [];
  for (const raw of listed) {
    const id = String(raw || "").trim();
    if (!id || seen.has(id)) continue;
    if (known.has(id) && !refresh.has(id)) continue;
    seen.add(id);
    fresh.push(id);
  }
  return fresh;
}

/** An unchanged raw payload is parsed again for a published role, or for an unpublished role on the refresh list. */
export function rawRowNeedsNormalize(args: {
  hasExisting: boolean;
  previousHash: string | null;
  nextHash: string | null;
  published: boolean;
  reparse: boolean;
}): boolean {
  const unchanged =
    args.hasExisting && Boolean(args.previousHash) && Boolean(args.nextHash) && args.previousHash === args.nextHash;
  if (!unchanged) return true;
  if (args.published) return true;
  return args.reparse;
}

/** Published board ids for this source. Nightly ingest re-reads these so pay, place, and liveness stay current. */
export async function loadPublishedExternalIds(sb: AdminSb, sourceId: string): Promise<Set<string>> {
  const ids = new Set<string>();
  const page = 1000;
  for (let from = 0; from < 20_000; from += page) {
    const { data, error } = await sb
      .from("sourcing_sourced_job_candidates")
      .select("external_job_id")
      .eq("source_id", sourceId)
      .not("published_job_id", "is", null)
      .range(from, from + page - 1);
    if (error) throw new Error(error.message || "Unable to load published job ids.");
    const rows = (data as Array<{ external_job_id?: string | null }> | null) || [];
    for (const row of rows) {
      const id = String(row.external_job_id || "").trim();
      if (id) ids.add(id);
    }
    if (rows.length < page) break;
  }
  return ids;
}

export async function loadKnownExternalIds(sb: AdminSb, sourceId: string): Promise<Set<string>> {
  const ids = new Set<string>();
  const page = 1000;
  for (let from = 0; from < 20_000; from += page) {
    const { data, error } = await sb
      .from("sourcing_sourced_jobs_raw")
      .select("external_job_id")
      .eq("source_id", sourceId)
      .range(from, from + page - 1);
    if (error) throw new Error(error.message || "Unable to load known job ids.");
    const rows = (data as Array<{ external_job_id?: string | null }> | null) || [];
    for (const row of rows) {
      const id = String(row.external_job_id || "").trim();
      if (id) ids.add(id);
    }
    if (rows.length < page) break;
  }
  return ids;
}
