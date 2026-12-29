/**
 * Separate automatic handoff for scan-selected Historical ATS companies.
 * Rechecks through the existing nightly qualification gate and publishes only passing roles.
 * Does not edit scoring, discoveryPublishGate, publishing rules, or the 00:30 pipeline.
 * Does not call close/sync. Scanner does not publish.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

import {
  alreadyPublished,
  autoHandoffReadiness,
  bratislavaClock,
  companyAddedReason,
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
import { TEMPORARY_HANDOFF_NOTE } from "../lib/historicalAts/activation";
import { currencyNeedsSeparateReview } from "../lib/historicalAts/currency";
import { evaluateHistoricalCandidate } from "../lib/historicalAts/evaluate";
import { officialBoardUrl } from "../lib/historicalAts/identity";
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
import { historicalAutoPublishEnabled } from "../lib/historicalAts/switches";

const SCAN_DIR = process.env.HISTORICAL_ATS_SCAN_DIR || join(process.cwd(), "historical-ats-scan");
const OUT = process.env.HISTORICAL_ATS_OUT || join(process.cwd(), "historical-ats-out");
const LEDGER = process.env.HISTORICAL_ATS_LEDGER || join(OUT, "handoff-ledger.json");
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

async function main() {
  mkdirSync(OUT, { recursive: true });
  const now = new Date();
  const clock = bratislavaClock(now);
  const summary = readJson<Record<string, unknown> | null>(join(SCAN_DIR, "summary.json"), null);
  const inProgress = readJson<Array<{ workflowName?: string; name?: string; path?: string }>>(IN_PROGRESS, []);
  const previousLedger = readJson<HandoffLedgerRow[]>(LEDGER, []);
  const previousPublishedToday = readJson<PublishedTodayRow[]>(PUBLISHED_TODAY, []).filter((row) => row.date === clock.date);
  const runStartedAt = now.toISOString();
  const selected = selectedCompaniesFromScan({
    boardsForActivation: readJson(join(SCAN_DIR, "boards-for-activation.json"), []),
    publishCandidates: readJson(join(SCAN_DIR, "publish-candidates.json"), []),
  });
  const scanCandidates = parseScanOffers(readJson(join(SCAN_DIR, "publish-candidates.json"), []));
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
      production_write: false,
      blocked_nightly_pipeline: false,
    };
    writeJson("summary.json", report);
    writeJson("handoff-ledger.json", previousLedger);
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
      currentCheck: currentCheckReportRows(currentCheck),
    });
    writeKeptOrUnsentEmail(clock.date, { sent: false, reason: readiness.reason, one_summary_email: true });
    console.log(JSON.stringify({ ...report, current_check: currentCheck.length }));
    return;
  }

  if (DRY_RUN) {
    const dry = dryRunRecheck({ selected, scanCandidates, scanHeld, scanCurrency, ledger: previousLedger, date: clock.date });
    writeOutputs(dry, previousLedger);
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

      const { data: stored } = await supabaseAdmin
        .from("sourcing_sourced_job_candidates")
        .select(
          "id,external_job_id,title,company_name,apply_url,salary_currency,publish_status,publish_notes,published_job_id,sourcing_candidate_scores(score_total),sourcing_candidate_decisions(decision)",
        )
        .eq("source_id", ensured.id);
      const rows = (stored || []) as Array<{
        id: string;
        external_job_id: string | null;
        title: string | null;
        company_name: string | null;
        apply_url: string | null;
        salary_currency: string | null;
        publish_status: string | null;
        publish_notes: string | null;
        published_job_id: string | null;
        sourcing_candidate_scores?: { score_total?: number } | null;
        sourcing_candidate_decisions?: { decision?: string } | null;
      }>;

      const publishIds: string[] = [];
      const publishExternal: string[] = [];
      for (const row of rows) {
        const identity = {
          ats: company.ats,
          slug: company.slug,
          region: company.region,
          jobId: String(row.external_job_id || ""),
        };
        if (!identity.jobId) continue;
        const score = Number(row.sourcing_candidate_scores?.score_total ?? 0);
        if (alreadyPublished(identity, previousLedger) || row.published_job_id) {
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
          .update({ enabled: false, approval_notes: "historical monitoring handoff restored" })
          .eq("id", ensured.id);
        if (error) throw new Error(error.message);
      }
    }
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
    recovered,
    production_write: published.length > 0,
    blocked_nightly_pipeline: false,
    lasting_activation: false,
    scanner_published: false,
    current_check: currentCheck.length,
  };
  writeOutputs({
    summary: result,
    published,
    rejected,
    ledger: nextLedger,
    date: clock.date,
    selected,
    scanCandidates,
    currentCheck: currentCheckReportRows(currentCheck),
  }, nextLedger);
  const mail = await sendOneMorningSummaryEmail(clock.date);
  console.log(JSON.stringify({ selected: selected.length, published: published.length, rejected: rejected.length, current_check: currentCheck.length, mail }));
}

function dryRunRecheck(args: {
  selected: SelectedCompany[];
  scanCandidates: ScanOffer[];
  scanHeld: ScanOffer[];
  scanCurrency: ScanOffer[];
  ledger: HandoffLedgerRow[];
  date: string;
}) {
  const published: ReportRow[] = [];
  const rejected: ReportRow[] = [];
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
      continue;
    }
    if (alreadyPublished(offer, args.ledger)) {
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
      const gate = recheckThroughPublishGate({
        candidate: { ...evaluated.candidate, source_enabled: true, source_validation_state: "allowed" },
        scoreTotal: evaluated.scoring.total,
        decision: evaluated.decision.decision,
        duplicateConfidence: evaluated.dedupe.confidence,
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
      if (gate.pass) published.push(row);
      else rejected.push(row);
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
      production_write: false,
      blocked_nightly_pipeline: false,
    },
    published,
    rejected,
    ledger: args.ledger,
    selected: args.selected,
    scanCandidates: args.scanCandidates,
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
  writeJson("handoff-ledger.json", ledger);
  writeMorningReport({
    date: result.date,
    addedCompanies,
    addedOffers,
    published: result.published,
    rejectedCompanies,
    rejected: result.rejected,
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
      .update({ enabled: false, approval_notes: "historical monitoring handoff restored" })
      .eq("id", row.id);
    if (updateError) throw new Error(updateError.message);
  }
  return rows.map((row) => row.id);
}

async function latestSourceRunStatus(
  sb: NonNullable<typeof import("../lib/supabaseAdmin").supabaseAdmin>,
  board: { ats: string; slug: string },
) {
  const { data: source } = await sb
    .from("sourcing_sources")
    .select("id")
    .eq("source_type", board.ats)
    .eq("ats_identifier", board.slug)
    .maybeSingle();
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
  const { data: existing, error } = await sb
    .from("sourcing_sources")
    .select("id,enabled,validation_state,company_id")
    .eq("source_type", board.ats)
    .eq("ats_identifier", board.slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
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
    return { id: existing.id as string, wasEnabled };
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
  return { id: inserted.id as string, wasEnabled: false };
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "historical auto handoff failed");
  process.exit(1);
});
