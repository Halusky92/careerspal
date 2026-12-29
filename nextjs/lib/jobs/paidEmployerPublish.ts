import type { SupabaseClient } from "@supabase/supabase-js";
import { isSourcedListing } from "./applyLinkHealth";
import { maybeAutoPublishListing, type AiAdmission, type ScreenIssue } from "./autoReviewListing";

export type PaidEmployerPublishResult = {
  status: "published" | "draft" | "pending_review";
  reasons: string[];
  issues: ScreenIssue[];
  skipped?: boolean;
};

type PaidJobRow = {
  id?: string | null;
  status?: string | null;
  origin?: string | null;
  apply_url?: string | null;
  plan_price?: number | null;
  stripe_payment_status?: string | null;
  created_by?: string | null;
};

/** Paid employer posts may go live after the existing listing gate. Sourced rows never use this path. */
export function paidEmployerPostEligible(job: PaidJobRow): { ok: true } | { ok: false; reason: string } {
  if (isSourcedListing(job)) return { ok: false, reason: "Sourced listing stays in review." };
  if (String(job.stripe_payment_status || "") !== "paid") return { ok: false, reason: "Payment not confirmed." };
  if (typeof job.plan_price !== "number" || job.plan_price <= 0) return { ok: false, reason: "Payment not confirmed." };
  return { ok: true };
}

export function paidListingAlreadySettled(job: {
  stripe_payment_status?: string | null;
  plan_price?: number | null;
  status?: string | null;
}) {
  return (
    String(job.stripe_payment_status || "") === "paid" &&
    typeof job.plan_price === "number" &&
    job.plan_price > 0 &&
    (job.status === "draft" || job.status === "pending_review")
  );
}

async function recordReturn(
  sb: SupabaseClient<any, "public", any>,
  jobId: string,
  actorId: string | null | undefined,
  reasons: string[],
) {
  await sb.from("audit_logs").insert({
    action: "paid_listing_returned",
    job_id: jobId,
    actor_id: actorId || null,
    metadata: { status: "draft", reasons },
  });
}

async function returnPaidListingToEmployer(
  sb: SupabaseClient<any, "public", any>,
  jobId: string,
  actorId: string | null | undefined,
  reasons: string[],
) {
  await sb
    .from("jobs")
    .update({ status: "draft", posted_at_text: "Draft" })
    .eq("id", jobId)
    .in("status", ["draft", "pending_review"]);
  await recordReturn(sb, jobId, actorId, reasons);
}

/**
 * After a confirmed employer payment, run the existing listing gate.
 * Pass publishes. Fail returns the listing to the employer as a draft.
 * This function updates only the paid job id it is given.
 */
export async function publishPaidEmployerListingAfterPayment(
  sb: SupabaseClient<any, "public", any>,
  jobId: string,
  opts?: { skipAi?: boolean; admitAi?: (calls: number) => Promise<AiAdmission> },
): Promise<PaidEmployerPublishResult> {
  const { data } = await sb
    .from("jobs")
    .select("id,status,origin,apply_url,plan_price,stripe_payment_status,created_by")
    .eq("id", jobId)
    .maybeSingle();
  const job = (data || null) as PaidJobRow | null;
  if (!job?.id) {
    return { status: "draft", reasons: ["Job not found."], issues: [], skipped: true };
  }

  if (job.status === "published") {
    return { status: "published", reasons: [], issues: [], skipped: true };
  }

  const eligible = paidEmployerPostEligible(job);
  if (!eligible.ok) {
    return {
      status: job.status === "pending_review" ? "pending_review" : "draft",
      reasons: [eligible.reason],
      issues: [],
      skipped: true,
    };
  }

  if (job.status !== "pending_review" && job.status !== "draft") {
    return { status: "draft", reasons: ["Listing is not waiting for the payment check."], issues: [], skipped: true };
  }

  const review = await maybeAutoPublishListing(sb, jobId, job.created_by, {
    skipAi: opts?.skipAi,
    admitAi: opts?.admitAi,
  });
  if (review.status === "published") return review;

  const reasons = review.reasons.length ? review.reasons : ["Listing check did not pass."];
  await returnPaidListingToEmployer(sb, jobId, job.created_by, reasons);
  return { status: "draft", reasons, issues: review.issues };
}
