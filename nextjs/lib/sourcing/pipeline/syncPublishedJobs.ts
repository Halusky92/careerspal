import type { SupabaseClient } from "@supabase/supabase-js";
import { getSourcingAutoPublishMinScore, getSourcingAutoPublishSupportedSourceTypes } from "../config";
import { formatSourcedDescription } from "../normalization/description";
import { stripHtmlToText } from "../normalization/text";
import { employmentTypeFromProvenance, employmentTypesConflict } from "../normalization/atsEmployment";
import { detectEmploymentType } from "../normalization/employmentType";
import { hoursPerWeekFromText, salaryTextForSourced } from "../../formatSalary";
import { sourceContentHash } from "../sourceHash";
import { isOnNicheJob } from "../../nicheScope";
import { contentNicheBlocker } from "./contentNiche";
import {
  candidateNotesArePerkSalaryReject,
  isPerkSalaryReasonCode,
  perkSalaryRejectReason,
} from "../normalization/salary";
import { discoveryMarketBlockers, payBelowBoard, payIsZero } from "./discoveryPublishGate";
import { workModeDecision } from "../../workMode";
import { resolveCategoryHub } from "../../categories";
import { applyUrlLooksSourcedAts, probeApplyUrl } from "../../jobs/applyLinkHealth";
import { confirmListingGone } from "../confirmGone";
import { sourcingMayOverwrite } from "../../jobDuplicate";
import { jobRemovalUrl, notifyIndexNow } from "../../indexNow";
import { isSourcedJobOrigin, sourcedOriginFromSourceType } from "../origin";
import { salaryIsOteOnlyExternalId, sourcedRefreshKeepsJob } from "./listingHolds";
import { canSkipUnchangedPublished, recordVerifiedLastSeen, verifiedSighting } from "./hashSkip";

type AdminSb = SupabaseClient<any, "public", any>;

export type CandidateRow = {
  id: string;
  source_id: string;
  source_type: string;
  payload_hash: string | null;
  raw_job_id?: string | null;
  qualification_rules_id?: string | null;
  published_job_id: string | null;
  apply_url: string | null;
  title: string | null;
  location_text: string | null;
  remote_policy: string | null;
  posted_at: string | null;
  description_clean: string | null;
  description_raw?: string | null;
  salary_text_raw: string | null;
  salary_amount_min: number | null;
  salary_amount_max: number | null;
  salary_currency: string | null;
  salary_period: string | null;
  salary_present: boolean;
  salary_detected_from?: string | null;
  publish_status: string | null;
  publish_notes?: string | null;
  external_job_id?: string | null;
  missing_board_streak?: number | null;
  sourcing_candidate_scores?: { score_total?: number } | null;
  sourcing_candidate_decisions?: { decision?: string; blocking_reason_codes?: string[] } | null;
  provenance?: unknown;
};

export function isPaidEmployerJob(row: {
  origin?: string | null;
  plan_price?: number | null;
  stripe_payment_status?: string | null;
}) {
  if (isSourcedJobOrigin(row.origin)) return false;
  return (typeof row.plan_price === "number" && row.plan_price > 0) || row.stripe_payment_status === "paid";
}

export function applyUrlWouldDuplicate(nextApply: string, currentApply: string, otherJobOwnsUrl: boolean) {
  const next = (nextApply || "").trim();
  const current = (currentApply || "").trim();
  if (!next || next === current) return false;
  return otherJobOwnsUrl;
}

export function buildSourcedJobContentPatch(
  candidate: CandidateRow,
  args: { applyUrl: string; lastSeenAt: string },
) {
  const minAmt = typeof candidate.salary_amount_min === "number" ? candidate.salary_amount_min : null;
  const maxAmt = typeof candidate.salary_amount_max === "number" ? candidate.salary_amount_max : null;
  const cleanedDescription = stripHtmlToText(
    (candidate.description_raw || candidate.description_clean || "").toString(),
  ).trim();
  const formattedDescription = formatSourcedDescription((candidate.description_raw || candidate.description_clean || "").toString());
  const atsType = employmentTypeFromProvenance(candidate.provenance);
  const fromText = detectEmploymentType({
    title: candidate.title,
    description: formattedDescription || cleanedDescription,
    locationText: candidate.location_text,
    remotePolicy: candidate.remote_policy,
  });
  const emp = atsType
    ? detectEmploymentType({
        title: candidate.title,
        description: formattedDescription || cleanedDescription,
        locationText: candidate.location_text,
        remotePolicy: candidate.remote_policy,
        headerText: atsType,
      })
    : fromText;
  const employmentConflict = Boolean(atsType && fromText.type && atsType !== fromText.type);
  const salaryText = salaryTextForSourced({
    raw: candidate.salary_text_raw,
    currency: candidate.salary_currency,
    min: minAmt,
    max: maxAmt,
    period: candidate.salary_period,
  });
  const title = (candidate.title || "").trim() || undefined;
  const description = formattedDescription || cleanedDescription || undefined;
  const location = candidate.location_text || null;
  const decision = workModeDecision({
    title: candidate.title,
    remotePolicy: candidate.remote_policy,
    location: candidate.location_text,
    description: formattedDescription || cleanedDescription,
  });
  const remotePolicy = decision.conflict ? null : decision.mode || candidate.remote_policy || null;
  const hours = hoursPerWeekFromText(`${candidate.title || ""}\n${description || ""}`);
  return {
    title,
    description,
    location,
    remote_policy: remotePolicy,
    ...(emp.type && !employmentConflict ? { type: emp.type } : {}),
    salary: salaryText || null,
    salary_min: minAmt,
    salary_max: maxAmt,
    salary_currency: candidate.salary_currency || null,
    ...(hours != null ? { hours_per_week: hours } : {}),
    apply_url: args.applyUrl,
    origin: sourcedOriginFromSourceType(candidate.source_type),
    content_hash: sourceContentHash({
      title,
      location,
      remotePolicy,
      salary: salaryText,
      description,
    }),
    last_seen_at: args.lastSeenAt,
  };
}

export function sourcedPublishBlockers(candidate: CandidateRow, scoreTotal: number, decision: string | null) {
  const reasons: string[] = [];
  const minScore = getSourcingAutoPublishMinScore();
  const supported = getSourcingAutoPublishSupportedSourceTypes();
  if (decision && decision !== "auto_publish_candidate") reasons.push(`decision=${decision}`);
  if (!(scoreTotal >= minScore)) reasons.push(`score_below_min(${scoreTotal}<${minScore})`);
  if (candidate.salary_present !== true) reasons.push("salary_missing");
  if (salaryIsOteOnlyExternalId(candidate.external_job_id)) reasons.push("salary_ote_only");
  if (candidate.salary_amount_min == null && candidate.salary_amount_max == null) reasons.push("salary_range_missing");
  if (!String(candidate.salary_currency || "").trim()) reasons.push("salary_currency_unconfirmed");
  if (payBelowBoard(candidate)) reasons.push("salary_below_board");
  if (payIsZero(candidate)) reasons.push("salary_zero");
  const perkReason = perkSalaryRejectReason({
    description: candidate.description_clean || candidate.description_raw,
    salary_amount_min: candidate.salary_amount_min,
    salary_amount_max: candidate.salary_amount_max,
    salary_text_raw: candidate.salary_text_raw,
    salary_detected_from: candidate.salary_detected_from,
    salary_present: candidate.salary_present,
  });
  if (perkReason) reasons.push(perkReason);
  const applyUrl = (candidate.apply_url || "").trim();
  if (!applyUrl || applyUrl === "#") reasons.push("apply_missing");
  if (((candidate.description_clean || "").trim().length) < 280) reasons.push("description_thin");
  if (!supported.has((candidate.source_type || "").toLowerCase())) {
    reasons.push(`source_unsupported(${candidate.source_type || "null"})`);
  }
  const workMode = workModeDecision({
    title: candidate.title,
    remotePolicy: candidate.remote_policy,
    location: candidate.location_text,
    description: candidate.description_clean,
  });
  if (workMode.conflict) reasons.push("work_mode_conflict");
  else if (workMode.mode === "Onsite") reasons.push("onsite_only");
  if (employmentTypeFromProvenance(candidate.provenance)) {
    const atsType = employmentTypeFromProvenance(candidate.provenance);
    const fromText = detectEmploymentType({
      title: candidate.title,
      description: candidate.description_clean,
      locationText: candidate.location_text,
      remotePolicy: candidate.remote_policy,
    });
    if (employmentTypesConflict(atsType, fromText.type)) reasons.push("employment_type_conflict");
  }
  if (
    !isOnNicheJob({
      title: candidate.title,
      category: resolveCategoryHub({ title: candidate.title, category: null })?.dbCategories[0] || null,
      description: candidate.description_clean,
    })
  ) {
    reasons.push("off_niche_title");
  }
  const content = contentNicheBlocker(candidate.title, candidate.description_clean);
  if (content && !reasons.includes(content)) reasons.push(content);
  return reasons;
}

export function omitMissingJobColumns(patch: Record<string, unknown>, message: string) {
  const next = { ...patch };
  let removed = false;
  for (const column of ["origin", "content_hash", "last_seen_at", "hours_per_week", "unpublished_at"] as const) {
    if (column in next && new RegExp(column, "i").test(message)) {
      delete next[column];
      removed = true;
    }
  }
  return removed ? next : null;
}

export function perkSalaryRejectFromBlockers(blockers: readonly string[]) {
  return blockers.find((reason) => isPerkSalaryReasonCode(reason)) || null;
}

/** Admin review is final for the nightly refresh. A perk-salary reject can be rechecked if the posting later adds real pay. */
export function nightlyRefreshLeavesAdminDecision(status?: string | null, perkSalaryReject = false) {
  if (status === "pending_review") return true;
  if (status === "rejected") return !perkSalaryReject;
  return false;
}

async function patchJob(sb: AdminSb, jobId: string, patch: Record<string, unknown>, onlyStatus?: string) {
  let payload = { ...patch };
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let query = sb.from("jobs").update(payload).eq("id", jobId);
    if (onlyStatus) query = query.eq("status", onlyStatus);
    const result = await query;
    if (!result.error) return;
    const next = omitMissingJobColumns(payload, result.error.message || "");
    if (!next) throw new Error(result.error.message || "job_patch_failed");
    payload = next;
  }
  throw new Error("job_patch_failed");
}

async function loadJobForSync(sb: AdminSb, jobId: string) {
  const first = await sb
    .from("jobs")
    .select("id,origin,plan_price,stripe_payment_status,apply_url,content_hash,status")
    .eq("id", jobId)
    .maybeSingle();
  if (!first.error) return first.data;
  const message = first.error.message || "";
  if (!/origin|content_hash/i.test(message)) return null;
  const second = await sb
    .from("jobs")
    .select("id,plan_price,stripe_payment_status,apply_url,content_hash,status")
    .eq("id", jobId)
    .maybeSingle();
  if (!second.error) return second.data;
  if (!/content_hash/i.test(second.error.message || "")) return null;
  const third = await sb
    .from("jobs")
    .select("id,plan_price,stripe_payment_status,apply_url,status")
    .eq("id", jobId)
    .maybeSingle();
  return third.error ? null : third.data;
}

export async function syncPublishedSourcedJobs(
  sb: AdminSb,
  args: {
    sourceId?: string | null;
    limit?: number;
    skipUnchangedPublished?: boolean;
    boardPartial?: boolean;
    returnedExternalIds?: readonly string[];
    verifiedExternalIds?: readonly string[];
    forceRequalify?: boolean;
    externalJobIds?: readonly string[] | null;
  },
) {
  const sourceId = (args.sourceId || "").trim();
  const limit = Math.min(200, Math.max(1, Number(args.limit) || 80));
  const returned = new Set((args.returnedExternalIds || []).map((id) => id.trim()).filter(Boolean));
  const verified = new Set((args.verifiedExternalIds || []).map((id) => id.trim()).filter(Boolean));
  const externalJobIds = (args.externalJobIds || []).map((id) => id.trim()).filter(Boolean).slice(0, 200);
  let q = sb
    .from("sourcing_sourced_job_candidates")
    .select(
      "id,raw_job_id,source_id,source_type,payload_hash,qualification_rules_id,published_job_id,external_job_id,apply_url,title,location_text,remote_policy,posted_at,description_clean,description_raw,salary_text_raw,salary_amount_min,salary_amount_max,salary_currency,salary_period,salary_present,salary_detected_from,publish_status,publish_notes,missing_board_streak," +
        "sourcing_candidate_scores(score_total)," +
        "sourcing_candidate_decisions(decision,blocking_reason_codes),provenance",
    )
    .not("published_job_id", "is", null)
    .in("publish_status", ["auto_published", "skipped_not_eligible"])
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (sourceId) q = q.eq("source_id", sourceId);
  if (externalJobIds.length > 0) q = q.in("external_job_id", externalJobIds);

  let loaded = await q;
  if (loaded.error && /qualification_rules_id|raw_job_id/i.test(loaded.error.message || "")) {
    let fallback = sb
      .from("sourcing_sourced_job_candidates")
      .select(
        "id,raw_job_id,source_id,source_type,payload_hash,published_job_id,external_job_id,apply_url,title,location_text,remote_policy,posted_at,description_clean,description_raw,salary_text_raw,salary_amount_min,salary_amount_max,salary_currency,salary_period,salary_present,salary_detected_from,publish_status,publish_notes,missing_board_streak," +
          "sourcing_candidate_scores(score_total)," +
          "sourcing_candidate_decisions(decision,blocking_reason_codes),provenance",
      )
      .not("published_job_id", "is", null)
      .in("publish_status", ["auto_published", "skipped_not_eligible"])
      .order("updated_at", { ascending: false })
      .limit(limit);
    if (sourceId) fallback = fallback.eq("source_id", sourceId);
    if (externalJobIds.length > 0) fallback = fallback.in("external_job_id", externalJobIds);
    loaded = await fallback;
  }
  const { data, error } = loaded;
  if (error) throw new Error("Unable to load published candidates.");
  const rows = ((data as unknown as CandidateRow[] | null) || []);
  const rawHashById = new Map<string, string | null>();
  const rawIds = rows.map((row) => String(row.raw_job_id || "").trim()).filter(Boolean);
  if (rawIds.length > 0) {
    const { data: rawRows } = await sb.from("sourcing_sourced_jobs_raw").select("id,payload_hash").in("id", rawIds);
    for (const raw of (rawRows as Array<{ id: string; payload_hash: string | null }> | null) || []) {
      rawHashById.set(raw.id, raw.payload_hash);
    }
  }
  const now = new Date().toISOString();
  let unchanged = 0;
  let updated = 0;
  let held = 0;
  let rejected = 0;
  let skippedPaid = 0;
  let skippedUnchanged = 0;

  for (const candidate of rows) {
    const jobId = candidate.published_job_id;
    if (!jobId) continue;
    const externalId = String(candidate.external_job_id || "").trim();
    const rawHash = candidate.raw_job_id ? rawHashById.get(candidate.raw_job_id) || null : candidate.payload_hash;
    if (
      args.skipUnchangedPublished &&
      canSkipUnchangedPublished({
        hasCandidate: true,
        published: true,
        previousHash: rawHash,
        nextHash: candidate.payload_hash,
        candidateHash: candidate.payload_hash,
        boardPartial: args.boardPartial,
        returnedAfterAbsence: returned.has(externalId) || (Number(candidate.missing_board_streak) || 0) > 0,
        storedRulesId: candidate.qualification_rules_id || null,
        forceRequalify: args.forceRequalify,
      })
    ) {
      skippedUnchanged += 1;
      unchanged += 1;
      if (
        verifiedSighting({
          boardSucceeded: !args.boardPartial && verified.size > 0,
          boardPartial: args.boardPartial,
          externalJobId: externalId,
          liveExternalIds: verified,
        })
      ) {
        await recordVerifiedLastSeen(sb, { candidateIds: [candidate.id], jobIds: [jobId], seenAt: now });
      }
      continue;
    }
    const job = await loadJobForSync(sb, jobId);
    const jobRow = job as {
      id: string;
      origin?: string | null;
      plan_price?: number | null;
      stripe_payment_status?: string | null;
      apply_url?: string | null;
      content_hash?: string | null;
      status?: string | null;
    } | null;
    if (!jobRow?.id) continue;
    if (!sourcingMayOverwrite({
      origin: jobRow.origin,
      planPrice: jobRow.plan_price,
      stripePaymentStatus: jobRow.stripe_payment_status,
    })) {
      skippedPaid += 1;
      continue;
    }
    const atsShape =
      isSourcedJobOrigin(jobRow.origin) ||
      applyUrlLooksSourcedAts(jobRow.apply_url) ||
      applyUrlLooksSourcedAts(candidate.apply_url);
    if (!atsShape) continue;
    const perkSalaryReject =
      jobRow.status === "rejected" && candidateNotesArePerkSalaryReject(candidate.publish_notes);
    if (candidate.publish_status !== "auto_published" && !perkSalaryReject) continue;
    if (nightlyRefreshLeavesAdminDecision(jobRow.status, perkSalaryReject)) continue;

    const applyUrl = (candidate.apply_url || "").trim();
    const nextPatch = buildSourcedJobContentPatch(candidate, { applyUrl, lastSeenAt: now });
    const unchangedContent = Boolean(
      jobRow.content_hash && nextPatch.content_hash && jobRow.content_hash === nextPatch.content_hash,
    );

    const scoreTotal = Number(candidate.sourcing_candidate_scores?.score_total ?? 0);
    const decision = candidate.sourcing_candidate_decisions?.decision || null;
    const blockers = sourcedPublishBlockers(candidate, scoreTotal, decision);
    for (const reason of discoveryMarketBlockers(candidate)) {
      if (!blockers.includes(reason)) blockers.push(reason);
    }
    if (applyUrl && applyUrl !== (jobRow.apply_url || "").trim()) {
      const { data: other } = await sb.from("jobs").select("id").eq("apply_url", applyUrl).neq("id", jobRow.id).maybeSingle();
      if (applyUrlWouldDuplicate(applyUrl, jobRow.apply_url || "", Boolean(other?.id))) {
        blockers.push("duplicate_apply_url");
      }
    }
    if (!unchangedContent && applyUrl && applyUrl !== "#") {
      const probe = await probeApplyUrl(applyUrl);
      if (probe.dead) {
        const gone = await confirmListingGone({
          applyUrl,
          storedAtsId: candidate.external_job_id,
          sourceType: candidate.source_type,
        });
        if (gone.close) {
          await patchJob(sb, jobRow.id, { status: "closed", unpublished_at: now }, "published");
          await sb
            .from("sourcing_sourced_job_candidates")
            .update({
              last_seen_at: now,
              publish_status: "skipped_not_eligible",
              publish_notes: "closed_from_board: ATS id, stored apply URL, and original posting confirmed gone.",
            })
            .eq("id", candidate.id);
          held += 1;
          await notifyIndexNow([jobRemovalUrl({ id: jobRow.id, title: candidate.title })]);
          continue;
        }
        if (gone.reason === "ats_temporary" || gone.reason === "apply_temporary") {
          unchanged += 1;
          continue;
        }
        blockers.push(`apply_dead:${probe.reason}`);
      }
    }

    const liveStatus = perkSalaryReject ? "rejected" : "published";

    if (perkSalaryReject && blockers.length === 0) {
      await patchJob(sb, jobRow.id, { ...nextPatch, status: "published", unpublished_at: null }, "rejected");
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({
          last_seen_at: now,
          publish_status: "auto_published",
          publish_notes: "Requalified after the posting added a real salary. ATS ids unchanged.",
        })
        .eq("id", candidate.id);
      updated += 1;
      continue;
    }

    if (perkSalaryReject) {
      await patchJob(sb, jobRow.id, { last_seen_at: now }, "rejected");
      await sb.from("sourcing_sourced_job_candidates").update({ last_seen_at: now }).eq("id", candidate.id);
      unchanged += 1;
      continue;
    }

    if (unchangedContent && blockers.length === 0) {
      if ((Number(candidate.missing_board_streak) || 0) > 0) {
        unchanged += 1;
        continue;
      }
      await patchJob(sb, jobRow.id, { last_seen_at: now }, "published");
      await sb.from("sourcing_sourced_job_candidates").update({ last_seen_at: now }).eq("id", candidate.id);
      unchanged += 1;
      continue;
    }

    if (blockers.length > 0 && sourcedRefreshKeepsJob(jobId)) {
      if (!unchangedContent) await patchJob(sb, jobRow.id, nextPatch, "published");
      else await patchJob(sb, jobRow.id, { last_seen_at: now }, "published");
      await sb.from("sourcing_sourced_job_candidates").update({ last_seen_at: now, publish_status: "auto_published" }).eq("id", candidate.id);
      unchanged += 1;
      continue;
    }

    const perkReason = perkSalaryRejectFromBlockers(blockers);
    if (perkReason) {
      await patchJob(
        sb,
        jobRow.id,
        {
          status: "rejected",
          unpublished_at: now,
          content_hash: nextPatch.content_hash,
          last_seen_at: now,
        },
        "published",
      );
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({
          last_seen_at: now,
          publish_status: "skipped_not_eligible",
          publish_notes: `Rejected after freshness re-eval. ${perkReason}; ${blockers.join("; ")}`,
        })
        .eq("id", candidate.id);
      rejected += 1;
      await notifyIndexNow([jobRemovalUrl({ id: jobRow.id, title: candidate.title })]);
      continue;
    }

    if (blockers.length > 0) {
      await patchJob(
        sb,
        jobRow.id,
        {
          status: "pending_review",
          unpublished_at: now,
          content_hash: nextPatch.content_hash,
          last_seen_at: now,
        },
        "published",
      );
      await sb
        .from("sourcing_sourced_job_candidates")
        .update({
          last_seen_at: now,
          publish_status: "skipped_not_eligible",
          publish_notes: `Held after freshness re-eval. ${blockers.join("; ")}`,
        })
        .eq("id", candidate.id);
      held += 1;
      await notifyIndexNow([jobRemovalUrl({ id: jobRow.id, title: candidate.title })]);
      continue;
    }

    await patchJob(sb, jobRow.id, nextPatch, liveStatus);
    await sb
      .from("sourcing_sourced_job_candidates")
      .update({
        last_seen_at: now,
        publish_status: "auto_published",
        publish_notes: "Updated in place after the source content changed. timestamp unchanged.",
      })
      .eq("id", candidate.id);
    updated += 1;
  }

  return { processed: rows.length, unchanged, updated, held, rejected, skippedPaid, skippedUnchanged };
}
