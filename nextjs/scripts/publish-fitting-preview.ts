import { config } from "dotenv";
import { isOnNicheJob } from "../lib/nicheScope";
import { isExcludedPublishTitle } from "../lib/publishExclusions";
import { waitingPublishDecision, waitingPublishPatch, type WaitingJobRow } from "../lib/adminPendingJobs";
import { unpublishSourcedListing } from "../lib/sourcing/pipeline/closeMissingJobs";

config({ path: ".env.local" });
config({ path: ".env" });

type QueueJob = WaitingJobRow & { title?: string | null };

function fitsPublishGate(job: { title?: string | null; category?: string | null; description?: string | null }) {
  if (isExcludedPublishTitle(job.title)) return false;
  return isOnNicheJob({
    title: job.title,
    category: job.category,
    description: job.description,
  });
}

async function holdExcludedPublishedOnSeededBoards(
  sb: NonNullable<typeof import("../lib/supabaseAdmin").supabaseAdmin>,
  identifiers: string[],
) {
  if (identifiers.length === 0) return { held: 0, scanned: 0 };
  const { data: sources, error: sourceError } = await sb
    .from("sourcing_sources")
    .select("id,company_id,ats_identifier")
    .in("ats_identifier", identifiers);
  if (sourceError) throw new Error(sourceError.message || "Could not load seeded sources.");
  const companyIds = [...new Set((sources || []).map((row) => String(row.company_id || "")).filter(Boolean))];
  if (companyIds.length === 0) return { held: 0, scanned: 0 };

  const { data: jobs, error: jobError } = await sb
    .from("jobs")
    .select("id,title,status,company_id")
    .eq("status", "published")
    .in("company_id", companyIds);
  if (jobError) throw new Error(jobError.message || "Could not load published roles.");

  let held = 0;
  const rows = jobs || [];
  for (const job of rows) {
    if (!isExcludedPublishTitle(job.title)) continue;
    if (await unpublishSourcedListing(sb, String(job.id), "Held: title is outside this Operations publish pass.")) {
      held += 1;
    }
  }
  return { held, scanned: rows.length };
}

async function reviewPendingQueue(sb: NonNullable<typeof import("../lib/supabaseAdmin").supabaseAdmin>) {
  const select =
    "id,status,title,category,description,origin,apply_url,stripe_payment_status,plan_price,plan_type,created_by,published_at";
  const { data, error } = await sb.from("jobs").select(select).eq("status", "pending_review");
  if (error) throw new Error(error.message || "Could not load the preview queue.");
  const jobs = (data || []) as QueueJob[];
  const published: string[] = [];
  const discarded: string[] = [];
  const held: string[] = [];

  for (const job of jobs) {
    const label = `${job.id} ${job.title || ""}`.trim();
    if (!fitsPublishGate(job)) {
      const { error: deleteError } = await sb.from("jobs").delete().eq("id", job.id).eq("status", "pending_review");
      if (deleteError) {
        held.push(label);
        continue;
      }
      discarded.push(label);
      continue;
    }
    const decision = waitingPublishDecision(job, null);
    if (!decision.ok) {
      held.push(`${label} (${decision.error})`);
      continue;
    }
    const { error: updateError } = await sb
      .from("jobs")
      .update(waitingPublishPatch(job))
      .eq("id", job.id)
      .eq("status", "pending_review");
    if (updateError) {
      held.push(label);
      continue;
    }
    published.push(label);
  }

  return {
    scanned: jobs.length,
    published: published.length,
    discarded: discarded.length,
    held: held.length,
    publishedTitles: published,
    discardedTitles: discarded,
    heldTitles: held,
  };
}

async function main() {
  const { supabaseAdmin } = await import("../lib/supabaseAdmin");
  if (!supabaseAdmin) throw new Error("Supabase not configured.");
  const identifiers = (process.env.SOURCING_ONLY || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const holds = await holdExcludedPublishedOnSeededBoards(supabaseAdmin, identifiers);
  const queue = await reviewPendingQueue(supabaseAdmin);
  const { count: publishedCount } = await supabaseAdmin
    .from("jobs")
    .select("id", { count: "exact", head: true })
    .eq("status", "published");
  const { count: companyCount } = await supabaseAdmin
    .from("companies")
    .select("id", { count: "exact", head: true });

  console.log(
    JSON.stringify(
      {
        holds,
        queue: {
          scanned: queue.scanned,
          published: queue.published,
          discarded: queue.discarded,
          held: queue.held,
        },
        livePublished: publishedCount,
        liveCompanies: companyCount,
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
