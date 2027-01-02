import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { cronRequestAuthorized } from "../../../../lib/cronAuth";
import { expireStaleJobs, STALE_JOB_DAYS } from "../../../../lib/jobs/expireStaleJobs";
import { purgeUnpublishedJobs } from "../../../../lib/jobs/purgeUnpublishedJobs";
import { UNPUBLISHED_RETENTION_DAYS } from "../../../../lib/jobs/unpublishedRetention";
import { sweepDeadApplyLinks } from "../../../../lib/jobs/sweepDeadApplyLinks";
import { purgeSourcingDebris } from "../../../../lib/jobs/purgeSourcingDebris";
import { claimDailyLiveness, finishDailyLiveness } from "../../../../lib/sourcing/livenessDay";
import { INDEXNOW_BACKFILL_URLS, notifyIndexNow } from "../../../../lib/indexNow";
import { syncMarketNotes } from "../../../../lib/marketNotes";
import { invalidatePublicBoardIfCatalogMoved } from "../../../../lib/publicBoardInvalidation";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!cronRequestAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }
  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dryRun") === "1";
  const forcePurge = url.searchParams.get("purge") === "1";
  const isWeeklyPurgeDay = new Date().getUTCDay() === 0;
  let claimId: string | null = null;
  try {
    if (!dryRun) {
      const claim = await claimDailyLiveness(supabaseAdmin);
      if (claim.action === "skip") {
        return NextResponse.json({ ok: true, skipped: true, reason: "already_ran_today" });
      }
      claimId = claim.id;
    }
    const notes = dryRun ? { saved: 0, skipped: true, reason: "dry_run" } : await syncMarketNotes(supabaseAdmin);
    const expired = await expireStaleJobs(supabaseAdmin, { dryRun, days: STALE_JOB_DAYS });
    const deadLinks = await sweepDeadApplyLinks(supabaseAdmin, { dryRun, limit: 16, timeoutMs: 6000 });
    const debris = await purgeSourcingDebris(supabaseAdmin, { dryRun, days: STALE_JOB_DAYS });
    const shouldPurge = forcePurge || isWeeklyPurgeDay;
    const purged = shouldPurge
      ? await purgeUnpublishedJobs(supabaseAdmin, { dryRun, days: UNPUBLISHED_RETENTION_DAYS })
      : { skipped: true, reason: "weekly Sunday UTC only" };
    if (!dryRun) await notifyIndexNow(INDEXNOW_BACKFILL_URLS);
    if (!dryRun) await invalidatePublicBoardIfCatalogMoved().catch(() => undefined);
    if (claimId) await finishDailyLiveness(supabaseAdmin, claimId, "done");
    return NextResponse.json({ ok: true, notes, expired, deadLinks, debris, purged });
  } catch (error) {
    if (claimId) {
      try {
        await finishDailyLiveness(supabaseAdmin, claimId, "failed");
      } catch {
        /* The next scheduled run can claim the day. */
      }
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Stale job cleanup failed" },
      { status: 500 },
    );
  }
}
