import type { SupabaseClient } from "@supabase/supabase-js";

type AdminSb = SupabaseClient<any, "public", any>;

/** Live board ids that are not already stored for this source. Order follows the board. */
export function idsToFetch(listed: readonly string[], known: ReadonlySet<string>): string[] {
  const seen = new Set<string>();
  const fresh: string[] = [];
  for (const raw of listed) {
    const id = String(raw || "").trim();
    if (!id || seen.has(id) || known.has(id)) continue;
    seen.add(id);
    fresh.push(id);
  }
  return fresh;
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
