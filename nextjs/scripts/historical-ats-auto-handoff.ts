/**
 * Separate automatic handoff for scan-selected Historical ATS companies.
 * Rechecks through the existing nightly qualification gate and publishes only passing roles.
 * Does not edit scoring, discoveryPublishGate, publishing rules, or the 00:30 pipeline.
 * Does not call close/sync. Scanner does not publish.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

import {
  alreadyPublished,
  autoHandoffReadiness,
  bratislavaClock,
  companyAddedReason,
  deferredOffersFromQueue,
  duplicateOffersFromQueue,
  exactRejectionReason,
  mergeLedger,
  morningReportMarkdown,
  offerAddedReason,
  parseScanOffers,
  recheckThroughPublishGate,
  rejectedCompaniesFromOffers,
  selectedCompaniesFromScan,
  type HandoffLedgerRow,
  type ScanOffer,
  type SelectedCompany,
} from "../lib/historicalAts/autoHandoff";
import { RESTORED_HANDOFF_NOTE, TEMPORARY_HANDOFF_NOTE } from "../lib/historicalAts/activation";
import { activateBoardAfterSuccessfulHandoff } from "../lib/historicalAts/activationApply";
import { currencyNeedsSeparateReview } from "../lib/historicalAts/currency";
import { evaluateHistoricalCandidate } from "../lib/historicalAts/evaluate";
import { identityKey, officialBoardUrl } from "../lib/historicalAts/identity";
import { lookupExistingSourcingSource } from "../lib/sourcing/sourceLookup";
import {
  applyProbeNeedsRecheck,
  applyUrlConfirmedAvailable,
  descriptionDutyHash,
  qualityDecision,
} from "../lib/historicalAts/quality";
import {
  collectQueuesFromScanRuns,
  companiesFromOpenQueue,
  markCityVariantDuplicates,
  mergeCandidateQueues,
  openQueueRows,
  parseCandidateQueue,
  publishedIdentitiesFromQueue,
  queueHasOpenWork,
  updateQueueRow,
  type CandidateQueueRow,
} from "../lib/historicalAts/queue";
import { restoreBoardEnabledAfterHandoff } from "../lib/historicalAts/handoff";
import { keepSummaryEmailSentRecord, type SummaryEmailSentRecord } from "../lib/historicalAts/handoffMail";
import {
  currentCheckReportRows,
  mergePublishedToday,
  offersPublishedEarlierToday,
  publishedOfferStillCurrent,
  type CurrentCheckRow,
  type PublishedTodayRow,
} from "../lib/historicalAts/publishedCurrent";
import { boardsNeedingRecovery, shouldSkipHandoffForOpenRun } from "../lib/historicalAts/recovery";
import { historicalActivateEnabled, historicalAutoPublishEnabled } from "../lib/historicalAts/switches";

const SCAN_DIR = process.env.HISTORICAL_ATS_SCAN_DIR || join(process.cwd(), "historical-ats-scan");
const SCAN_HISTORY = process.env.HISTORICAL_ATS_SCAN_HISTORY || join(process.cwd(), "historical-ats-scan-history");
const OUT = process.env.HISTORICAL_ATS_OUT || join(process.cwd(), "historical-ats-out");
const LEDGER = process.env.HISTORICAL_ATS_LEDGER || join(OUT, "handoff-ledger.json");
const PREV_QUEUE = process.env.HISTORICAL_ATS_QUEUE || join(OUT, "prev-candidate-queue.json");
const PUBLISHED_TODAY = process.env.HISTORICAL_ATS_PUBLISHED_TODAY || join(OUT, "prev-published-today.json");
const IN_PROGRESS = process.env.HISTORICAL_ATS_IN_PROGRESS || join(OUT, "in-progress.json");
const DRY_RUN = ["1", "true", "yes", "on"].includes((process.env.HISTORICAL_ATS_AUTO_HANDOFF_DRY_RUN || "").trim().toLowerCase());

type ReportRow = {
  company?: string | null;
  ats: string;
  slug?: string | null;
  region?: string | null;
  jobId?: string | null;
  title?: string | null;
  score?: number | null;
  reason: string;
};

function readJson<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function writeJson(name: string, value: unknown) {
  writeFileSync(join(OUT, name), JSON.stringify(value, null, 2));
}

function workflowInProgress(rows: Array<{ workflowName?: string; name?: string; path?: string }>, file: string, title: string) {
  return rows.some((row) => {
    const name = `${row.workflowName || ""} ${row.name || ""} ${row.path || ""}`.toLowerCase();
    return name.includes(file.toLowerCase()) || name.includes(title.toLowerCase());
  });
}

function scanFinishedAt(summary: Record<string, unknown> | null) {
  if (!summary) return null;
  if (summary.skipped === true) return null;
  return typeof summary.finished_at === "string" ? summary.finished_at : null;
}

function loadScanHistoryRuns() {
  if (!existsSync(SCAN_HISTORY)) return [];
  return readdirSync(SCAN_HISTORY)
    .map((scanRunId) => {
      const dir = join(SCAN_HISTORY, scanRunId);
      const summary = readJson<Record<string, unknown> | null>(join(dir, "summary.json"), null);
      return {
        scanRunId,
        scanFinishedAt: scanFinishedAt(summary),
        queue: readJson(join(dir, "candidate-queue.json"), []),
        publishCandidates: readJson(join(dir, "publish-candidates.json"), []),
      };
    })
    .filter((run) => (Array.isArray(run.queue) && run.queue.length > 0) || (Array.isArray(run.publishCandidates) && run.publishCandidates.length > 0));
}

function loadDurableQueue(args: {
  previousQueue: CandidateQueueRow[];
  latestScanQueue: unknown;
  latestPublishCandidates: unknown;
  latestScanFinishedAt: string | null;
}) {
  const history = collectQueuesFromScanRuns(loadScanHistoryRuns());
  const latest = collectQueuesFromScanRuns([
    {
      scanRunId: "latest",
      scanFinishedAt: args.latestScanFinishedAt,
      queue: args.latestScanQueue,
      publishCandidates: args.latestPublishCandidates,
    },
  ]);
  return markCityVariantDuplicates(mergeCandidateQueues(history, latest, args.previousQueue));
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const now = new Date();
  const clock = bratislavaClock(now);
  const summary = readJson<Record<string, unknown> | null>(join(SCAN_DIR, "summary.json"), null);
  const inProgress = readJson<Array<{ workflowName?: string; name?: string; path?: string }>>(IN_PROGRESS, []);
  const previousLedger = readJson<HandoffLedgerRow[]>(LEDGER, []);
  const previousQueue = parseCandidateQueue(readJson(PREV_QUEUE, []));
  const previousPublishedToday = readJson<PublishedTodayRow[]>(PUBLISHED_TODAY, []).filter((row) => row.date === clock.date);
  const runStartedAt = now.toISOString();
  const latestPublishCandidates = readJson(join(SCAN_DIR, "publish-candidates.json"), []);
  let queue = loadDurableQueue({
    previousQueue,
    latestScanQueue: readJson(join(SCAN_DIR, "candidate-queue.json"), []),
    latestPublishCandidates,
    latestScanFinishedAt: scanFinishedAt(summary),
  });
  const selectedFromQueue = companiesFromOpenQueue(queue);
  const selected = selectedFromQueue.length
    ? selectedFromQueue
    : selectedCompaniesFromScan({
        boardsForActivation: readJson(join(SCAN_DIR, "boards-for-activation.json"), []),
        publishCandidates: latestPublishCandidates,
      });
  const scanCandidates = parseScanOffers(
    openQueueRows(queue).length > 0 ? openQueueRows(queue) : latestPublishCandidates,
  );
  const scanHeld = parseScanOffers(readJson(join(SCAN_DIR, "held.json"), []));
  const scanCurrency = parseScanOffers(readJson(join(SCAN_DIR, "currency-review.json"), []));

  const readiness = autoHandoffReadiness({
    now,
    autoPublishEnabled: DRY_RUN ? true : historicalAutoPublishEnabled(),
    scanFinishedAt: scanFinishedAt(summary),
    scanSkipped: summary?.skipped === true,
    scanInProgress: workflowInProgress(inProgress, "careerspal-historical-ats-monitoring.yml", "Historical ATS Monitoring"),
    nightlyInProgress: workflowInProgress(inProgress, "careerspal-greenhouse-daily.yml", "Greenhouse daily pipeline"),
    discoveryInProgress: workflowInProgress(inProgress, "careerspal-discovery-daily.yml", "Discovery daily"),
    queueHasOpenWork: queueHasOpenWork(queue),
  });

  if (!readiness.ready) {
    const report = {
      date: clock.date,
      skipped: true,
      deferred: readiness.deferred,
      reason: readiness.reason,
      selected_companies: selected.length,
      published: [],
      rejected: [],
      duplicate: duplicateOffersFromQueue(queue),
      deferred_offers: deferredOffersFromQueue(queue, { skipped: true, skipReason: readiness.reason }),
      production_write: false,
      blocked_nightly_pipeline: false,
      lasting_activation: false,
    };
    writeJson("summary.json", report);
    writeJson("handoff-ledger.json", previousLedger);
    writeJson("candidate-queue.json", queue);
    writeJson("published-today.json", previousPublishedToday);
    const currentCheck = await runLaterCurrentCheck({
      date: clock.date,
      runStartedAt,
      previousPublishedToday,
    });
    writeMorningReport({
      date: clock.date,
      skipped: true,
      reason: readiness.reason,
      addedCompanies: [],
      addedOffers: [],
      published: [],
      rejectedCompanies: [],
      rejected: [],
      duplicate: duplicateOffersFromQueue(queue),
      deferred: deferredOffersFromQueue(queue, { skipped: true, skipReason: readiness.reason }),
      currentCheck: currentCheckReportRows(currentCheck),
    });
    writeKeptOrUnsentEmail(clock.date, { sent: false, reason: readiness.reason, one_summary_email: true });
    console.log(JSON.stringify({ ...report, current_check: currentCheck.length }));
    return;
  }

  if (DRY_RUN) {
    const dry = dryRunRecheck({ selected, scanCandidates, scanHeld, scanCurrency, ledger: previousLedger, date: clock.date, queue });
    queue = dry.queue;
    writeOutputs(dry, previousLedger);
    writeJson("candidate-queue.json", queue);
    writeJson("published-today.json", previousPublishedToday);
    writeJson("current-check.json", []);
    writeKeptOrUnsentEmail(clock.date, { sent: false, reason: "dry_run", one_summary_email: true });
    console.log(JSON.stringify(dry.summary));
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
  const published: ReportRow[] = [];
  const rejected: ReportRow[] = [];
  const ledgerUpdates: HandoffLedgerRow[] = [];
  const publishedTodayUpdates: PublishedTodayRow[] = [];
  const lastingActivation: Array<Record<string, unknown>> = [];
  const activateEnabled = historicalActivateEnabled();

  for (const offer of [...scanHeld, ...scanCurrency]) {
    rejected.push({
      company: offer.company,
      ats: offer.ats,
      slug: offer.slug,
      region: offer.region,
      jobId: offer.jobId,
      title: offer.title,
      score: offer.score,
      reason: exactRejectionReason(offer.blockers || [offer.decision || "scan_held"]),
    });
  }

  for (const company of selected) {
    const openRun = await latestSourceRunStatus(supabaseAdmin, company);
    if (shouldSkipHandoffForOpenRun(openRun)) {
      rejected.push({
        company: company.company,
        ats: company.ats,
        slug: company.slug,
        region: company.region,
        jobId: "*",
        title: company.company || company.slug,
        score: null,
        reason: "production pipeline run is still partial",
      });
      continue;
    }

    const publishedBefore = published.length;
    const rejectedBefore = rejected.length;
    const ensured = await ensureSelectedSource(supabaseAdmin, company);
    try {
      if (company.ats === "ashby") await ingestAshbyRawJobs(supabaseAdmin, { sourceId: ensured.id });
      else if (company.ats === "lever") await ingestLeverRawJobs(supabaseAdmin, { sourceId: ensured.id });
      else if (company.ats === "smartrecruiters") await ingestSmartRecruitersRawJobs(supabaseAdmin, { sourceId: ensured.id });
      else if (company.ats === "workable") await ingestWorkableRawJobs(supabaseAdmin, { sourceId: ensured.id });
      else await ingestGreenhouseRawJobs(supabaseAdmin, { sourceId: ensured.id });

      await normalizeGreenhouseRawJobsToCandidates(supabaseAdmin, {
        sourceId: ensured.id,
        limit: 400,
        scanLimit: 4000,
      });
      await evaluateCandidates(supabaseAdmin, { sourceId: ensured.id, limit: 400 });

      const { probeApplyUrl } = await import("../lib/jobs/applyLinkHealth");
      const { data: stored } = await supabaseAdmin
        .from("sourcing_sourced_job_candidates")
        .select(
          "id,external_job_id,title,company_name,apply_url,job_url,location_text,description_clean,salary_amount_min,salary_amount_max,salary_currency,salary_period,salary_text_raw,publish_status,publish_notes,published_job_id,sourcing_candidate_scores(score_total),sourcing_candidate_decisions(decision)",
        )
        .eq("source_id", ensured.id);
      const rows = (stored || []) as Array<{
        id: string;
        external_job_id: string | null;
        title: string | null;
        company_name: string | null;
        apply_url: string | null;
        job_url: string | null;
        location_text: string | null;
        description_clean: string | null;
        salary_amount_min: number | null;
        salary_amount_max: number | null;
        salary_currency: string | null;
        salary_period: string | null;
        salary_text_raw: string | null;
        publish_status: string | null;
        publish_notes: string | null;
        published_job_id: string | null;
        sourcing_candidate_scores?: { score_total?: number } | null;
        sourcing_candidate_decisions?: { decision?: string } | null;
      }>;

      const queuedForCompany = openQueueRows(queue).filter(
        (offer) => offer.ats === company.ats && offer.slug.toLowerCase() === company.slug.toLowerCase() && offer.region === company.region,
      );
      const queuedIds = new Set(queuedForCompany.map((offer) => offer.jobId));
      const liveIds = new Set(rows.map((row) => String(row.external_job_id || "")).filter(Boolean));
      const publishedIds = publishedIdentitiesFromQueue(queue);
      const publishIds: string[] = [];
      const publishExternal: string[] = [];
      for (const offer of queuedForCompany) {
        if (!liveIds.has(offer.jobId)) {
          rejected.push({
            company: offer.company,
            ats: offer.ats,
            slug: offer.slug,
            region: offer.region,
            jobId: offer.jobId,
            title: offer.title,
            score: offer.score,
            reason: "offer_not_current",
          });
          queue = updateQueueRow(queue, offer.identity, { state: "rejected", reason: "offer_not_current" });
          ledgerUpdates.push({ identity: offer.identity, status: "rejected", reason: "offer_not_current", at: new Date().toISOString() });
        }
      }
      for (const row of rows) {
        const identity = {
          ats: company.ats,
          slug: company.slug,
          region: company.region,
          jobId: String(row.external_job_id || ""),
        };
        if (!identity.jobId || !queuedIds.has(identity.jobId)) continue;
        const key = identityKey(identity);
        const score = Number(row.sourcing_candidate_scores?.score_total ?? 0);
        if (alreadyPublished(identity, previousLedger) || publishedIds.has(key) || row.published_job_id) {
          rejected.push({
            company: row.company_name || company.company,
            ats: company.ats,
            slug: company.slug,
            region: company.region,
            jobId: identity.jobId,
            title: row.title,
            score,
            reason: "already_published",
          });
          queue = updateQueueRow(queue, key, { state: "published", reason: "already_published" });
          continue;
        }
        if (currencyNeedsSeparateReview(row.salary_currency)) {
          rejected.push({
            company: row.company_name || company.company,
            ats: company.ats,
            slug: company.slug,
            region: company.region,
            jobId: identity.jobId,
            title: row.title,
            score,
            reason: "currency_separate_review",
          });
          queue = updateQueueRow(queue, key, { state: "rejected", reason: "currency_separate_review" });
          continue;
        }
        const applyProbe = row.apply_url ? await probeApplyUrl(row.apply_url) : { ok: false, dead: true, reason: "missing" };
        const quality = qualityDecision({
          ats: company.ats,
          slug: company.slug,
          company: row.company_name || company.company,
          title: row.title,
          description: row.description_clean,
          applyUrl: row.apply_url,
          jobUrl: row.job_url,
          location: row.location_text,
          salaryMin: row.salary_amount_min,
          salaryMax: row.salary_amount_max,
          salaryCurrency: row.salary_currency,
          salaryPeriod: row.salary_period,
          salaryTextRaw: row.salary_text_raw,
          applyProbe,
        });
        queue = updateQueueRow(queue, key, {
          description: row.description_clean,
          descriptionHash: descriptionDutyHash(row.description_clean),
          applyLive: applyProbe.reason,
          title: row.title,
          company: row.company_name || company.company,
          score,
        });
        if (!applyProbe.dead && (!applyUrlConfirmedAvailable(applyProbe) || applyProbeNeedsRecheck(applyProbe))) {
          const otherReasons = quality.reasons.filter((reason) => reason !== "apply_unconfirmed");
          if (otherReasons.length === 0) {
            queue = updateQueueRow(queue, key, { state: "waiting_recheck", reason: "apply_unconfirmed" });
            ledgerUpdates.push({ identity: key, status: "waiting_recheck", reason: "apply_unconfirmed", at: new Date().toISOString() });
            continue;
          }
        }
        if (!quality.pass) {
          rejected.push({
            company: row.company_name || company.company,
            ats: company.ats,
            slug: company.slug,
            region: company.region,
            jobId: identity.jobId,
            title: row.title,
            score,
            reason: quality.reason,
          });
          queue = updateQueueRow(queue, key, { state: "rejected", reason: quality.reason });
          ledgerUpdates.push({ identity: key, status: "rejected", reason: quality.reason, at: new Date().toISOString() });
          continue;
        }
        publishIds.push(row.id);
        publishExternal.push(identity.jobId);
      }

      if (publishIds.length > 0) {
        await autoPublishEligibleCandidates(supabaseAdmin, {
          actorId: null,
          sourceId: ensured.id,
          limit: Math.max(publishIds.length, 1),
          candidateIds: publishIds,
          externalJobIds: publishExternal,
        });
      }

      const { data: after } = await supabaseAdmin
        .from("sourcing_sourced_job_candidates")
        .select("id,external_job_id,title,company_name,apply_url,publish_status,publish_notes,published_job_id,sourcing_candidate_scores(score_total)")
        .eq("source_id", ensured.id);
      for (const row of (after || []) as unknown as typeof rows) {
        const jobId = String(row.external_job_id || "");
        if (!jobId) continue;
        const score = Number(row.sourcing_candidate_scores?.score_total ?? 0);
        const reportRow = {
          company: row.company_name || company.company,
          ats: company.ats,
          slug: company.slug,
          region: company.region,
          jobId,
          title: row.title,
          score,
          reason: row.publish_notes || row.publish_status || "rejected_without_reason",
        };
        const publishedThisRun = publishIds.includes(row.id) || publishExternal.includes(jobId);
        if (publishedThisRun && (row.publish_status === "auto_published" || row.publish_status === "updated") && row.published_job_id) {
          published.push({ ...reportRow, reason: row.publish_notes || "passed_existing_qualification_gate" });
          queue = updateQueueRow(queue, `${company.ats}|${company.slug.toLowerCase()}|${company.region}|${jobId}`, {
            state: "published",
            reason: reportRow.reason,
          });
          ledgerUpdates.push({
            identity: `${company.ats}|${company.slug.toLowerCase()}|${company.region}|${jobId}`,
            status: "published",
            reason: reportRow.reason,
            at: new Date().toISOString(),
          });
          publishedTodayUpdates.push({
            identity: `${company.ats}|${company.slug.toLowerCase()}|${company.region}|${jobId}`,
            date: clock.date,
            publishedAt: new Date().toISOString(),
            publishedJobId: row.published_job_id,
            applyUrl: row.apply_url,
            company: reportRow.company,
            ats: company.ats,
            slug: company.slug,
            region: company.region,
            jobId,
            title: row.title,
            score,
          });
        } else if (publishExternal.includes(jobId) || publishIds.includes(row.id)) {
          rejected.push(reportRow);
          queue = updateQueueRow(queue, `${company.ats}|${company.slug.toLowerCase()}|${company.region}|${jobId}`, {
            state: "rejected",
            reason: reportRow.reason,
          });
          ledgerUpdates.push({
            identity: `${company.ats}|${company.slug.toLowerCase()}|${company.region}|${jobId}`,
            status: "rejected",
            reason: reportRow.reason,
            at: new Date().toISOString(),
          });
        }
      }
    } finally {
      if (!restoreBoardEnabledAfterHandoff(ensured.wasEnabled)) {
        const { error } = await supabaseAdmin
          .from("sourcing_sources")
          .update({ enabled: false, approval_notes: RESTORED_HANDOFF_NOTE })
          .eq("id", ensured.id);
        if (error) throw new Error(error.message);
      }
    }
    const deferredCount = queue.filter(
      (row) =>
        row.ats === company.ats &&
        row.slug.toLowerCase() === company.slug.toLowerCase() &&
        row.region === company.region &&
        (row.state === "waiting_recheck" || row.state === "waiting"),
    ).length;
    const activation = await activateBoardAfterSuccessfulHandoff(supabaseAdmin, {
      activateEnabled,
      dryRun: false,
      sourceId: ensured.id,
      ats: company.ats,
      slug: company.slug,
      publishedCount: published.length - publishedBefore,
      wasEnabledBeforeHandoff: ensured.wasEnabled,
      existedBeforeHandoff: ensured.existedBeforeHandoff,
      originalEnabled: ensured.originalEnabled,
      originalNotes: ensured.originalNotes,
      originalValidationState: ensured.originalValidationState,
      originalApprovalDecision: ensured.originalApprovalDecision,
      deferredCount,
      rejectedCount: rejected.length - rejectedBefore,
      unqualified: published.length === publishedBefore && rejected.length === rejectedBefore && deferredCount === 0,
    });
    lastingActivation.push({
      ats: company.ats,
      slug: company.slug,
      region: company.region,
      activated: activation.wrote,
      reason: activation.reason,
    });
  }

  const nextLedger = mergeLedger(previousLedger, ledgerUpdates);
  const nextPublishedToday = mergePublishedToday(previousPublishedToday, publishedTodayUpdates);
  writeJson("published-today.json", nextPublishedToday);
  const currentCheck = await runLaterCurrentCheck({
    date: clock.date,
    runStartedAt,
    previousPublishedToday,
  });
  const result = {
    date: clock.date,
    skipped: false,
    selected_companies: selected.length,
    published,
    rejected,
    duplicate: duplicateOffersFromQueue(queue),
    deferred: deferredOffersFromQueue(queue),
    recovered,
    production_write: published.length > 0,
    blocked_nightly_pipeline: false,
    lasting_activation: lastingActivation.some((row) => row.activated === true),
    lasting_activation_results: lastingActivation,
    scanner_published: false,
    current_check: currentCheck.length,
  };
  writeJson("candidate-queue.json", queue);
  writeOutputs({
    summary: result,
    published,
    rejected,
    duplicate: duplicateOffersFromQueue(queue),
    deferred: deferredOffersFromQueue(queue),
    ledger: nextLedger,
    date: clock.date,
    selected,
    scanCandidates,
    currentCheck: currentCheckReportRows(currentCheck),
  }, nextLedger);
  const mail = await sendOneMorningSummaryEmail(clock.date);
  console.log(JSON.stringify({ selected: selected.length, published: published.length, rejected: rejected.length, duplicate: duplicateOffersFromQueue(queue).length, deferred: deferredOffersFromQueue(queue).length, current_check: currentCheck.length, mail }));
}

function dryRunRecheck(args: {
  selected: SelectedCompany[];
  scanCandidates: ScanOffer[];
  scanHeld: ScanOffer[];
  scanCurrency: ScanOffer[];
  ledger: HandoffLedgerRow[];
  date: string;
  queue: CandidateQueueRow[];
}) {
  const published: ReportRow[] = [];
  const rejected: ReportRow[] = [];
  let queue = markCityVariantDuplicates(args.queue);
  const selectedKeys = new Set(args.selected.map((row) => `${row.ats}|${row.slug.toLowerCase()}|${row.region}`));
  for (const offer of [...args.scanHeld, ...args.scanCurrency]) {
    rejected.push({
      company: offer.company,
      ats: offer.ats,
      slug: offer.slug,
      region: offer.region,
      jobId: offer.jobId,
      title: offer.title,
      score: offer.score,
      reason: exactRejectionReason(offer.blockers || ["scan_held"]),
    });
  }
  for (const offer of args.scanCandidates) {
    const key = identityKey(offer);
    const queued = queue.find((row) => row.identity === key);
    if (queued?.state === "duplicate") continue;
    const board = `${offer.ats}|${offer.slug.toLowerCase()}|${offer.region}`;
    if (!selectedKeys.has(board)) {
      rejected.push({
        company: offer.company,
        ats: offer.ats,
        slug: offer.slug,
        region: offer.region,
        jobId: offer.jobId,
        title: offer.title,
        score: offer.score,
        reason: "company_not_selected",
      });
      queue = updateQueueRow(queue, key, { state: "rejected", reason: "company_not_selected" });
      continue;
    }
    if (alreadyPublished(offer, args.ledger) || queued?.state === "published") {
      rejected.push({
        company: offer.company,
        ats: offer.ats,
        slug: offer.slug,
        region: offer.region,
        jobId: offer.jobId,
        title: offer.title,
        score: offer.score,
        reason: "already_published",
      });
      continue;
    }
    const payload = offer.payload;
    if (payload) {
      const evaluated = evaluateHistoricalCandidate({
        board: { ats: offer.ats, slug: offer.slug, region: offer.region, company: offer.company },
        host: offer.ats === "lever" && offer.region === "eu" ? "api.eu.lever.co" : "boards-api.greenhouse.io",
        jobId: offer.jobId,
        payload,
        publishedApply: new Set(),
        publishedJobs: [],
      });
      const applyLive = offer.applyLive || queued?.applyLive || "";
      const applyProbe = /temporary\s*403|\b403\b/i.test(applyLive)
        ? { ok: true, dead: false, reason: "temporary 403" }
        : { ok: true, dead: false, reason: applyLive || "ok" };
      const gate = recheckThroughPublishGate({
        candidate: { ...evaluated.candidate, source_enabled: true, source_validation_state: "allowed" },
        scoreTotal: evaluated.scoring.total,
        decision: evaluated.decision.decision,
        duplicateConfidence: evaluated.dedupe.confidence,
        applyProbe,
        ats: offer.ats,
        slug: offer.slug,
      });
      const row = {
        company: evaluated.candidate.company_name || offer.company,
        ats: offer.ats,
        slug: offer.slug,
        region: offer.region,
        jobId: offer.jobId,
        title: evaluated.candidate.title,
        score: evaluated.scoring.total,
        reason: gate.reason,
      };
      if (gate.reasons.includes("apply_unconfirmed") && gate.reasons.every((reason) => reason === "apply_unconfirmed")) {
        queue = updateQueueRow(queue, key, { state: "waiting_recheck", reason: "apply_unconfirmed" });
      } else if (gate.pass) {
        published.push(row);
        queue = updateQueueRow(queue, key, { state: "waiting", reason: "dry_run_pass_not_published" });
      } else {
        rejected.push(row);
        queue = updateQueueRow(queue, key, { state: "rejected", reason: gate.reason });
      }
      continue;
    }
    const quality = qualityDecision({
      ats: offer.ats,
      slug: offer.slug,
      company: offer.company,
      title: offer.title,
      description: offer.description,
      applyUrl: offer.applyUrl,
      location: offer.location,
      salaryMin: offer.salaryMin,
      salaryMax: offer.salaryMax,
      salaryCurrency: offer.salaryCurrency,
      applyProbe: /temporary\s*403|\b403\b/i.test(offer.applyLive || "")
        ? { ok: true, dead: false, reason: "temporary 403" }
        : offer.applyLive
          ? { ok: true, dead: false, reason: offer.applyLive }
          : null,
    });
    if (quality.recheck) {
      queue = updateQueueRow(queue, key, { state: "waiting_recheck", reason: "apply_unconfirmed" });
      continue;
    }
    if (!quality.pass) {
      rejected.push({
        company: offer.company,
        ats: offer.ats,
        slug: offer.slug,
        region: offer.region,
        jobId: offer.jobId,
        title: offer.title,
        score: offer.score,
        reason: quality.reason,
      });
      queue = updateQueueRow(queue, key, { state: "rejected", reason: quality.reason });
      continue;
    }
    rejected.push({
      company: offer.company,
      ats: offer.ats,
      slug: offer.slug,
      region: offer.region,
      jobId: offer.jobId,
      title: offer.title,
      score: offer.score,
      reason: "dry_run_missing_payload",
    });
  }
  return {
    date: args.date,
    summary: {
      date: args.date,
      skipped: false,
      dry_run: true,
      selected_companies: args.selected.length,
      published,
      rejected,
      duplicate: duplicateOffersFromQueue(queue),
      deferred: deferredOffersFromQueue(queue),
      production_write: false,
      blocked_nightly_pipeline: false,
      lasting_activation: false,
    },
    published,
    rejected,
    duplicate: duplicateOffersFromQueue(queue),
    deferred: deferredOffersFromQueue(queue),
    ledger: args.ledger,
    selected: args.selected,
    scanCandidates: args.scanCandidates,
    queue,
  };
}

function addedCompaniesFromScan(selected: SelectedCompany[], scanCandidates: ScanOffer[]) {
  return selected.map((company) => {
    const offers = scanCandidates.filter(
      (offer) => offer.ats === company.ats && offer.slug.toLowerCase() === company.slug.toLowerCase() && offer.region === company.region,
    );
    return {
      company: company.company,
      ats: company.ats,
      slug: company.slug,
      region: company.region,
      score: offers[0]?.score ?? null,
      title: company.company || company.slug,
      reason: companyAddedReason(company.candidate_count || offers.length || 0),
    };
  });
}

function addedOffersFromScan(scanCandidates: ScanOffer[]) {
  return scanCandidates.map((offer) => ({
    company: offer.company,
    ats: offer.ats,
    slug: offer.slug,
    region: offer.region,
    jobId: offer.jobId,
    title: offer.title,
    score: offer.score,
    reason: offerAddedReason(offer.score),
  }));
}

function readSummaryEmailRecords() {
  return {
    previous: readJson<SummaryEmailSentRecord>(join(OUT, "email-sent.json"), {}),
    restored: readJson<SummaryEmailSentRecord>(process.env.HISTORICAL_ATS_EMAIL_SENT || join(OUT, "prev-email-sent.json"), {}),
  };
}

function writeKeptOrUnsentEmail(date: string, unsent: SummaryEmailSentRecord) {
  const records = readSummaryEmailRecords();
  const kept = keepSummaryEmailSentRecord({ date, previous: records.previous, restored: records.restored });
  if (kept) {
    writeJson("email-sent.json", kept);
    return kept;
  }
  writeJson("email-sent.json", { date, ...unsent });
  return unsent;
}

async function sendOneMorningSummaryEmail(date: string) {
  const kept = writeKeptOrUnsentEmail(date, { sent: false, skipped: true, reason: "summary_email_pending", oneEmail: true });
  if (kept.sent && kept.reason === "summary_email_already_sent_today") return kept;
  if (DRY_RUN || ["1", "true", "yes", "on"].includes((process.env.HISTORICAL_ATS_HANDOFF_MAIL_DRY_RUN || "").trim().toLowerCase())) {
    return writeKeptOrUnsentEmail(date, { sent: false, skipped: true, reason: "mail_dry_run", oneEmail: true });
  }
  const secret = (process.env.CAREERSPAL_CRON_SECRET || process.env.CRON_SECRET || "").trim();
  const url = (process.env.CAREERSPAL_HANDOFF_MAIL_URL || "https://www.careerspal.com/api/cron/historical-ats-handoff-mail").trim();
  if (!secret) {
    return writeKeptOrUnsentEmail(date, { sent: false, skipped: true, reason: "missing_cron_secret", oneEmail: true });
  }
  const report = readJson(join(OUT, "morning-report.json"), null);
  if (!report) {
    return writeKeptOrUnsentEmail(date, { sent: false, skipped: true, reason: "missing_morning_report", oneEmail: true });
  }
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(report),
  });
  const body = await response.json().catch(() => ({ ok: false, error: "invalid_mail_response" }));
  const result = {
    date,
    sent: Boolean((body as { sent?: boolean }).sent),
    skipped: Boolean((body as { skipped?: boolean }).skipped),
    reason: (body as { reason?: string | null }).reason || (response.ok ? null : `http_${response.status}`),
    recipients: (body as { recipients?: string[] }).recipients || [],
    oneEmail: true,
    perOfferEmails: 0,
  };
  writeJson("email-sent.json", result);
  return result;
}

function writeMorningReport(args: {
  date: string;
  skipped?: boolean;
  reason?: string | null;
  addedCompanies: ReportRow[];
  addedOffers: ReportRow[];
  published: ReportRow[];
  rejectedCompanies: ReportRow[];
  rejected: ReportRow[];
  duplicate?: ReportRow[];
  deferred?: ReportRow[];
  currentCheck?: ReportRow[];
}) {
  const markdown = morningReportMarkdown(args);
  writeFileSync(join(OUT, "morning-report.md"), markdown);
  writeJson("morning-report.json", {
    ...args,
    artifact: "historical-ats-auto-handoff",
    email: true,
    one_summary_email: true,
  });
}

function writeOutputs(
  result: {
    summary: Record<string, unknown>;
    published: ReportRow[];
    rejected: ReportRow[];
    duplicate?: ReportRow[];
    deferred?: ReportRow[];
    ledger: HandoffLedgerRow[];
    date: string;
    selected: SelectedCompany[];
    scanCandidates: ScanOffer[];
    currentCheck?: ReportRow[];
  },
  ledger: HandoffLedgerRow[],
) {
  const addedCompanies = addedCompaniesFromScan(result.selected, result.scanCandidates);
  const addedOffers = addedOffersFromScan(result.scanCandidates);
  const rejectedCompanies = rejectedCompaniesFromOffers(result.rejected, result.selected);
  writeJson("summary.json", {
    ...result.summary,
    added_companies: addedCompanies,
    added_offers: addedOffers,
    rejected_companies: rejectedCompanies,
    morning_report_artifact: "historical-ats-auto-handoff",
    email: true,
    one_summary_email: true,
  });
  writeJson("published.json", result.published);
  writeJson("rejected.json", result.rejected);
  writeJson("duplicate.json", result.duplicate || []);
  writeJson("deferred.json", result.deferred || []);
  writeJson("handoff-ledger.json", ledger);
  if (!existsSync(join(OUT, "candidate-queue.json"))) {
    writeJson("candidate-queue.json", []);
  }
  writeMorningReport({
    date: result.date,
    addedCompanies,
    addedOffers,
    published: result.published,
    rejectedCompanies,
    rejected: result.rejected,
    duplicate: result.duplicate || [],
    deferred: result.deferred || [],
    currentCheck: result.currentCheck,
  });
}

async function runLaterCurrentCheck(args: {
  date: string;
  runStartedAt: string;
  previousPublishedToday: PublishedTodayRow[];
}): Promise<CurrentCheckRow[]> {
  const earlier = offersPublishedEarlierToday({
    records: args.previousPublishedToday,
    date: args.date,
    runStartedAt: args.runStartedAt,
  });
  if (earlier.length === 0) {
    writeJson("current-check.json", []);
    return [];
  }
  const { supabaseAdmin } = await import("../lib/supabaseAdmin");
  if (!supabaseAdmin) throw new Error("Supabase not configured.");
  const { probeApplyUrl } = await import("../lib/jobs/applyLinkHealth");
  const checked: CurrentCheckRow[] = [];
  for (const row of earlier) {
    const { data: job, error } = await supabaseAdmin
      .from("jobs")
      .select("id,status,apply_url")
      .eq("id", row.publishedJobId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const applyUrl = (job?.apply_url || row.applyUrl || "").trim();
    const probe = applyUrl ? await probeApplyUrl(applyUrl) : null;
    const verdict = publishedOfferStillCurrent({
      job: job ? { id: job.id, status: job.status, apply_url: job.apply_url } : null,
      probe,
    });
    checked.push({ ...row, current: verdict.current, reason: verdict.reason });
  }
  writeJson("current-check.json", checked);
  return checked;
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
  if (found.error) throw new Error(found.error.message || "Unable to look up auto-handoff source");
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

async function ensureSelectedSource(
  sb: NonNullable<typeof import("../lib/supabaseAdmin").supabaseAdmin>,
  board: SelectedCompany,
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
  if (found.error) throw new Error(found.error.message || "Unable to look up auto-handoff source");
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
          approval_notes: wasEnabled ? "historical monitoring auto handoff" : TEMPORARY_HANDOFF_NOTE,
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
  console.error(error instanceof Error ? error.message : "historical auto handoff failed");
  process.exit(1);
});
