import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

/**
 * Publishes stored remote or hybrid roles whose market block was outside_us.
 * Talent pools, off-niche titles, and rows without a confirmed salary stay skipped.
 * Reads stored rows only. Does not fetch a board or add a company.
 */
async function main() {
  const { supabaseAdmin } = await import("../lib/supabaseAdmin");
  const { clearedForWorldwideRepublish } = await import("../lib/sourcing/pipeline/discoveryPublishGate");
  const { autoPublishEligibleCandidates } = await import("../lib/sourcing/pipeline/greenhouseSteps");
  if (!supabaseAdmin) throw new Error("Supabase not configured.");

  const cleared: Array<{ id: string; title: string | null; company_name: string | null; location_text: string | null }> = [];
  const page = 200;
  for (let from = 0; ; from += page) {
    const { data, error } = await supabaseAdmin
      .from("sourcing_sourced_job_candidates")
      .select(
        "id,title,company_name,location_text,remote_policy,description_clean,publish_notes,salary_present,salary_amount_min,salary_amount_max,salary_currency",
      )
      .eq("publish_status", "skipped_not_eligible")
      .is("published_job_id", null)
      .ilike("publish_notes", "%outside_us%")
      .order("created_at", { ascending: true })
      .range(from, from + page - 1);
    if (error) throw error;
    const rows = data || [];
    for (const row of rows) {
      if (!clearedForWorldwideRepublish(row)) continue;
      cleared.push(row);
    }
    if (rows.length < page) break;
  }

  const published: Array<{
    candidateId: string;
    jobId: string;
    title: string | null;
    company: string | null;
    location: string | null;
    remotePolicy: string | null;
    type: string | null;
  }> = [];
  const stillSkipped: Record<string, number> = {};

  for (let index = 0; index < cleared.length; index += 40) {
    const batch = cleared.slice(index, index + 40);
    const result = await autoPublishEligibleCandidates(supabaseAdmin, {
      actorId: null,
      candidateIds: batch.map((row) => row.id),
      limit: batch.length,
      publishStatuses: ["skipped_not_eligible"],
    });
    const byId = new Map(batch.map((row) => [row.id, row]));
    for (const item of result.results || []) {
      if (item?.status === "published" && item.jobId) {
        const source = byId.get(item.candidateId);
        published.push({
          candidateId: item.candidateId,
          jobId: item.jobId,
          title: item.title || source?.title || null,
          company: source?.company_name || null,
          location: item.location || source?.location_text || null,
          remotePolicy: item.remotePolicy || null,
          type: item.type || null,
        });
      }
    }
    for (const [reason, count] of Object.entries(result.skipReasons || {})) {
      stillSkipped[reason] = (stillSkipped[reason] || 0) + Number(count);
    }
  }

  const jobIds = published.map((row) => row.jobId);
  if (jobIds.length > 0) {
    const { data: jobs, error } = await supabaseAdmin
      .from("jobs")
      .select("id,title,location,remote_policy,type,status")
      .in("id", jobIds);
    if (error) throw error;
    const stored = new Map((jobs || []).map((job) => [job.id, job]));
    for (const row of published) {
      const job = stored.get(row.jobId);
      if (!job) continue;
      row.title = job.title || row.title;
      row.location = job.location || row.location;
      row.remotePolicy = job.remote_policy || row.remotePolicy;
      row.type = job.type || row.type;
    }
  }

  console.log(
    JSON.stringify(
      {
        scannedOutsideUs: cleared.length,
        published: published.length,
        jobs: published,
        stillSkipped,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
