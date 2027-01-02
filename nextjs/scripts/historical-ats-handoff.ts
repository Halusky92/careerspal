/**
 * Handoff of Marek-approved Historical ATS candidates.
 * Publishes only explicit identities. Does not run unrestricted board publish.
 * Does not call close/sync. Does not change scoring or discoveryPublishGate.
 */
import { readFileSync } from "fs";

import { RESTORED_HANDOFF_NOTE, TEMPORARY_HANDOFF_NOTE } from "../lib/historicalAts/activation";
import { activateBoardAfterSuccessfulHandoff } from "../lib/historicalAts/activationApply";
import { officialBoardUrl } from "../lib/historicalAts/identity";
import { lookupExistingSourcingSource } from "../lib/sourcing/sourceLookup";
import {
  handoffPublishPlan,
  parseApprovedList,
  restoreBoardEnabledAfterHandoff,
} from "../lib/historicalAts/handoff";
import { boardsNeedingRecovery, shouldSkipHandoffForOpenRun } from "../lib/historicalAts/recovery";
import { historicalActivateEnabled, historicalPublishEnabled } from "../lib/historicalAts/switches";

async function main() {
  if (!historicalPublishEnabled()) {
    console.log(JSON.stringify({ skipped: true, reason: "HISTORICAL_ATS_PUBLISH is off" }));
    return;
  }
  const path = process.env.HISTORICAL_ATS_APPROVED || "";
  if (!path) throw new Error("HISTORICAL_ATS_APPROVED is required");
  const approved = parseApprovedList(JSON.parse(readFileSync(path, "utf8")));
  if (approved.length === 0) {
    console.log(JSON.stringify({ skipped: true, reason: "approved list is empty" }));
    return;
  }

  const { supabaseAdmin } = await import("../lib/supabaseAdmin");
  if (!supabaseAdmin) throw new Error("Supabase not configured.");
  const { ingestGreenhouseRawJobs, normalizeGreenhouseRawJobsToCandidates, evaluateCandidates, autoPublishEligibleCandidates } =
    await import("../lib/sourcing/pipeline/greenhouseSteps");
  const { ingestAshbyRawJobs, ingestLeverRawJobs, ingestSmartRecruitersRawJobs, ingestWorkableRawJobs } = await import(
    "../lib/sourcing/pipeline/atsIngest"
  );

  const recovered = await recoverTemporaryHandoffBoards(supabaseAdmin);
  const results: Array<Record<string, unknown>> = [];
  const byBoard = new Map<string, typeof approved>();
  for (const row of approved) {
    const key = `${row.ats}|${row.slug.toLowerCase()}|${row.region}`;
    const list = byBoard.get(key) || [];
    list.push(row);
    byBoard.set(key, list);
  }

  for (const rows of byBoard.values()) {
    const board = rows[0];
    const openRun = await latestSourceRunStatus(supabaseAdmin, board);
    if (shouldSkipHandoffForOpenRun(openRun)) {
      results.push({
        ats: board.ats,
        slug: board.slug,
        region: board.region,
        skipped: true,
        reason: "production pipeline run is still partial",
      });
      continue;
    }
    const ensured = await ensureApprovedSource(supabaseAdmin, board);
    let publishedCount = 0;
    try {
      const type = board.ats;
      if (type === "ashby") await ingestAshbyRawJobs(supabaseAdmin, { sourceId: ensured.id });
      else if (type === "lever") await ingestLeverRawJobs(supabaseAdmin, { sourceId: ensured.id });
      else if (type === "smartrecruiters") await ingestSmartRecruitersRawJobs(supabaseAdmin, { sourceId: ensured.id });
      else if (type === "workable") await ingestWorkableRawJobs(supabaseAdmin, { sourceId: ensured.id });
      else await ingestGreenhouseRawJobs(supabaseAdmin, { sourceId: ensured.id, refreshExternalIds: rows.map((row) => row.jobId) });

      const jobIds = rows.map((row) => row.jobId);
      await normalizeGreenhouseRawJobsToCandidates(supabaseAdmin, {
        sourceId: ensured.id,
        limit: Math.max(jobIds.length, 1),
        scanLimit: 4000,
        reparseExternalIds: jobIds,
      });
      await evaluateCandidates(supabaseAdmin, {
        sourceId: ensured.id,
        limit: Math.max(jobIds.length, 1),
        externalJobIds: jobIds,
      });

      const { data: stored } = await supabaseAdmin
        .from("sourcing_sourced_job_candidates")
        .select("id,external_job_id")
        .eq("source_id", ensured.id);
      const storedRows = ((stored || []) as Array<{ id: string; external_job_id: string | null }>).map((row) => ({
        id: row.id,
        ats: board.ats,
        slug: board.slug,
        region: board.region,
        jobId: String(row.external_job_id || ""),
      }));
      const plan = {
        ...handoffPublishPlan({
          approved: rows,
          boardCandidates: storedRows,
        }),
        publishCandidateIds: [] as string[],
      };
      plan.publishCandidateIds = storedRows
        .filter((row) => plan.publishIdentities.some((identity) => identity.jobId === row.jobId && identity.region === row.region))
        .map((row) => row.id);
      if (plan.unrestrictedBoardPublish) throw new Error("handoff refused unrestricted publish");
      let pub: Record<string, unknown> = { processed: 0, published: 0, skipped: 0, failed: 0, skipped_call: true };
      if (!plan.callPublish) {
        pub = { processed: 0, published: 0, skipped: 0, failed: 0, skipped_call: true };
      } else {
        pub = await autoPublishEligibleCandidates(supabaseAdmin, {
          actorId: null,
          sourceId: ensured.id,
          limit: Math.max(plan.publishCandidateIds.length, 1),
          candidateIds: plan.publishCandidateIds,
          externalJobIds: plan.publishExternalJobIds,
        });
      }
      publishedCount = Number((pub as { published?: number }).published || 0);
      results.push({
        ats: board.ats,
        slug: board.slug,
        region: board.region,
        approved: rows.map((row) => row.jobId),
        published_ids: plan.publishExternalJobIds,
        blocked_unapproved: plan.blockedIdentities.map((row) => row.jobId),
        lasting_activation: false,
        kept_enabled: restoreBoardEnabledAfterHandoff(ensured.wasEnabled),
        pub,
      });
    } finally {
      if (!restoreBoardEnabledAfterHandoff(ensured.wasEnabled)) {
        const { error } = await supabaseAdmin
          .from("sourcing_sources")
          .update({ enabled: false, approval_notes: RESTORED_HANDOFF_NOTE })
          .eq("id", ensured.id);
        if (error) throw new Error(error.message);
      }
    }
    const activation = await activateBoardAfterSuccessfulHandoff(supabaseAdmin, {
      activateEnabled: historicalActivateEnabled(),
      dryRun: false,
      sourceId: ensured.id,
      ats: board.ats,
      slug: board.slug,
      publishedCount,
      wasEnabledBeforeHandoff: ensured.wasEnabled,
      existedBeforeHandoff: ensured.existedBeforeHandoff,
      originalEnabled: ensured.originalEnabled,
      originalNotes: ensured.originalNotes,
      originalValidationState: ensured.originalValidationState,
      originalApprovalDecision: ensured.originalApprovalDecision,
      rejectedCount: publishedCount > 0 ? 0 : 1,
    });
    const last = results[results.length - 1];
    if (last && last.ats === board.ats && last.slug === board.slug) {
      last.lasting_activation = activation.wrote;
      last.lasting_activation_reason = activation.reason;
      last.kept_enabled = activation.keepEnabled || restoreBoardEnabledAfterHandoff(ensured.wasEnabled);
    }
  }

  console.log(JSON.stringify({ approved: approved.length, boards: results.length, recovered, results }));
}

async function recoverTemporaryHandoffBoards(
  sb: NonNullable<typeof import("../lib/supabaseAdmin").supabaseAdmin>,
) {
  const { data, error } = await sb
    .from("sourcing_sources")
    .select("id,enabled,approval_notes")
    .eq("approval_notes", TEMPORARY_HANDOFF_NOTE)
    .eq("enabled", true);
  if (error) throw new Error(error.message);
  const rows = boardsNeedingRecovery((data || []) as Array<{ id: string; enabled?: boolean | null; approval_notes?: string | null }>, TEMPORARY_HANDOFF_NOTE);
  for (const row of rows) {
    const { error: updateError } = await sb
      .from("sourcing_sources")
      .update({ enabled: false, approval_notes: RESTORED_HANDOFF_NOTE })
      .eq("id", row.id);
    if (updateError) throw new Error(updateError.message);
  }
  return rows.map((row) => row.id);
}

async function latestSourceRunStatus(
  sb: NonNullable<typeof import("../lib/supabaseAdmin").supabaseAdmin>,
  board: { ats: string; slug: string },
) {
  const found = await lookupExistingSourcingSource<{ id: string }>(sb as never, {
    ats: board.ats,
    slug: board.slug,
    columns: "id,enabled,ats_identifier",
  });
  if (found.error) throw new Error(found.error.message || "Unable to look up handoff source");
  const source = found.data;
  if (!source?.id) return null;
  const { data: run } = await sb
    .from("sourcing_source_runs")
    .select("status")
    .eq("source_id", source.id)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (run?.status as string | null) || null;
}

async function ensureApprovedSource(
  sb: NonNullable<typeof import("../lib/supabaseAdmin").supabaseAdmin>,
  board: { ats: string; slug: string; region: string; company?: string | null },
) {
  const found = await lookupExistingSourcingSource<{
    id: string;
    enabled: boolean | null;
    validation_state: string | null;
    company_id: string | null;
    ats_identifier: string | null;
    approval_notes: string | null;
    approval_decision: string | null;
  }>(sb as never, {
    ats: board.ats,
    slug: board.slug,
    columns: "id,enabled,validation_state,company_id,ats_identifier,approval_notes,approval_decision",
  });
  if (found.error) throw new Error(found.error.message || "Unable to look up handoff source");
  const existing = found.data;
  const wasEnabled = existing?.enabled === true;
  if (existing?.id) {
    if (existing.enabled !== true || existing.validation_state !== "allowed") {
      const { error: updateError } = await sb
        .from("sourcing_sources")
        .update({
          enabled: true,
          validation_state: "allowed",
          approval_decision: "approved_as_official_ats",
          approved_at: new Date().toISOString(),
          approval_notes: wasEnabled ? "historical monitoring handoff" : TEMPORARY_HANDOFF_NOTE,
        })
        .eq("id", existing.id);
      if (updateError) throw new Error(updateError.message);
    }
    return {
      id: existing.id as string,
      wasEnabled,
      existedBeforeHandoff: true,
      originalEnabled: existing.enabled === true,
      originalNotes: (existing.approval_notes as string | null) || null,
      originalValidationState: (existing.validation_state as string | null) || null,
      originalApprovalDecision: (existing.approval_decision as string | null) || null,
    };
  }

  const displayName = (board.company || board.slug).trim() || board.slug;
  const { data: named, error: namedError } = await sb.from("companies").select("id").eq("name", displayName).maybeSingle();
  if (namedError) throw new Error(namedError.message);
  let companyId = named?.id as string | undefined;
  if (!companyId) {
    const { data: company, error: companyError } = await sb
      .from("companies")
      .insert({ name: displayName, verified: false })
      .select("id")
      .single();
    if (companyError) throw new Error(companyError.message);
    companyId = company.id as string;
  }

  const boardUrl = officialBoardUrl(board.ats, board.slug, board.region);
  const { data: inserted, error: insertError } = await sb
    .from("sourcing_sources")
    .insert({
      display_name: displayName,
      base_url: boardUrl,
      normalized_url: boardUrl.replace(/\/+$/, ""),
      source_type: board.ats,
      ats_identifier: board.slug,
      company_id: companyId,
      enabled: true,
      validation_state: "allowed",
      approval_decision: "approved_as_official_ats",
      approved_at: new Date().toISOString(),
      approval_notes: TEMPORARY_HANDOFF_NOTE,
    })
    .select("id")
    .single();
  if (insertError) throw new Error(insertError.message);
  return {
    id: inserted.id as string,
    wasEnabled: false,
    existedBeforeHandoff: false,
    originalEnabled: false,
    originalNotes: TEMPORARY_HANDOFF_NOTE,
    originalValidationState: "allowed",
    originalApprovalDecision: "approved_as_official_ats",
  };
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "historical handoff failed");
  process.exit(1);
});
