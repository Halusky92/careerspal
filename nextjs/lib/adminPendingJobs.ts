import type { SupabaseClient } from "@supabase/supabase-js";
import { adminCanApproveListing, featuredForPaidPlan } from "./employerPlans";
import { isSourcedListing } from "./jobs/applyLinkHealth";
import { isOnNicheJob, NICHE_REJECT_MESSAGE } from "./nicheScope";

type AdminJobsClient = Pick<SupabaseClient, "from">;

export type WaitingJobRow = {
  id: string;
  status?: string | null;
  title?: string | null;
  category?: string | null;
  description?: string | null;
  origin?: string | null;
  apply_url?: string | null;
  stripe_payment_status?: string | null;
  plan_price?: number | null;
  plan_type?: string | null;
  created_by?: string | null;
  published_at?: string | null;
};

export type WaitingPublishDecision = { ok: true } | { ok: false; error: string };

const WAITING_SELECT =
  "id,status,title,category,description,origin,apply_url,stripe_payment_status,plan_price,plan_type,created_by,published_at";

export function waitingPublishDecision(job: WaitingJobRow, actorId?: string | null): WaitingPublishDecision {
  if (
    !isOnNicheJob({
      title: job.title,
      category: job.category,
      description: job.description,
    })
  ) {
    return { ok: false, error: NICHE_REJECT_MESSAGE };
  }

  if (isSourcedListing(job)) return { ok: true };

  const paymentStatus = String(job.stripe_payment_status || "");
  const planPrice = typeof job.plan_price === "number" ? job.plan_price : null;
  const ownUnpaidDraft = Boolean(job.created_by && actorId && job.created_by === actorId && planPrice === 0 && paymentStatus !== "paid");
  if (!adminCanApproveListing(job) && !ownUnpaidDraft) {
    return { ok: false, error: "Payment not confirmed." };
  }
  return { ok: true };
}

export function waitingPublishPatch(
  job: Pick<WaitingJobRow, "published_at" | "plan_type" | "plan_price">,
  now = new Date(),
) {
  const updateData: Record<string, unknown> = { status: "published" };
  if (!job.published_at) {
    updateData.published_at = now.toISOString();
    updateData.posted_at_text = "Just now";
    updateData.timestamp = now.getTime();
  }
  const planType = String(job.plan_type || "");
  const cents = typeof job.plan_price === "number" ? Math.round(job.plan_price * 100) : 0;
  updateData.is_featured = featuredForPaidPlan(planType, cents);
  return updateData;
}

async function loadWaitingJobs(sb: AdminJobsClient) {
  const first = await sb.from("jobs").select(WAITING_SELECT).eq("status", "pending_review");
  if (first.error && /origin/i.test(first.error.message || "")) {
    return sb
      .from("jobs")
      .select("id,status,title,category,description,apply_url,stripe_payment_status,plan_price,plan_type,created_by,published_at")
      .eq("status", "pending_review");
  }
  return first;
}

export async function publishWaitingJobs(
  sb: AdminJobsClient,
  actorId?: string | null,
): Promise<{ published: number; held: number; scanned: number; errors: string[] }> {
  const { data, error } = await loadWaitingJobs(sb);
  if (error) throw new Error(error.message || "Could not load waiting roles.");
  const jobs = (data || []) as WaitingJobRow[];
  let published = 0;
  let held = 0;
  const errors: string[] = [];

  for (const job of jobs) {
    const decision = waitingPublishDecision(job, actorId);
    if (!decision.ok) {
      held += 1;
      if (errors.length < 5) errors.push(decision.error);
      continue;
    }
    const { error: updateError } = await sb
      .from("jobs")
      .update(waitingPublishPatch(job))
      .eq("id", job.id)
      .eq("status", "pending_review");
    if (updateError) {
      held += 1;
      if (errors.length < 5) errors.push(updateError.message || "Publish failed.");
      continue;
    }
    await sb.from("audit_logs").insert({
      action: "status_updated",
      job_id: job.id,
      actor_id: actorId || null,
      metadata: { status: "published", previousStatus: job.status || "pending_review", via: "publish_all_waiting" },
    });
    published += 1;
  }

  return { published, held, scanned: jobs.length, errors };
}

export async function deleteWaitingJobs(
  sb: AdminJobsClient,
  actorId?: string | null,
): Promise<{ deleted: number; scanned: number }> {
  const { data, error } = await sb.from("jobs").select("id").eq("status", "pending_review");
  if (error) throw new Error(error.message || "Could not load waiting roles.");
  const ids = ((data || []) as Array<{ id: string }>).map((row) => String(row.id)).filter(Boolean);
  if (ids.length === 0) return { deleted: 0, scanned: 0 };

  const { error: deleteError } = await sb.from("jobs").delete().eq("status", "pending_review");
  if (deleteError) throw new Error(deleteError.message || "Delete failed.");

  await sb.from("audit_logs").insert(
    ids.map((id) => ({
      action: "job_deleted",
      job_id: id,
      actor_id: actorId || null,
      metadata: { via: "delete_all_waiting" },
    })),
  );

  return { deleted: ids.length, scanned: ids.length };
}
