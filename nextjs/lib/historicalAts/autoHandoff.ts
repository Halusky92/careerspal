import { isOnNicheJob } from "../nicheScope";
import { isExcludedPublishTitle } from "../publishExclusions";
import { contentNicheBlocker } from "../sourcing/pipeline/contentNiche";
import { discoveryMarketBlockers, payBelowBoard, payIsZero } from "../sourcing/pipeline/discoveryPublishGate";
import { employmentTypeFromProvenance, employmentTypesConflict } from "../sourcing/normalization/atsEmployment";
import { detectEmploymentType } from "../sourcing/normalization/employmentType";
import { getSourcingAutoPublishMinScore } from "../sourcing/config";
import { currencyAcceptedForPublishList, currencyNeedsSeparateReview } from "./currency";
import { boardKey, candidateIdentity, identityKey, type CandidateIdentity } from "./identity";
import { handoffQualityBlockers, misparsedSalary } from "./quality";

export type SelectedCompany = {
  ats: string;
  slug: string;
  region: string;
  company?: string | null;
  candidate_count?: number;
};

export type ScanOffer = CandidateIdentity & {
  company?: string | null;
  title?: string | null;
  score?: number | null;
  applyUrl?: string | null;
  salaryCurrency?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  location?: string | null;
  applyLive?: string | null;
  description?: string | null;
  blockers?: string[];
  decision?: string | null;
  payload?: unknown;
};

export type HandoffLedgerRow = {
  identity: string;
  status: "published" | "rejected" | "deferred" | "duplicate" | "waiting_recheck";
  reason: string;
  at: string;
};

export type AutoHandoffReadiness = {
  ready: boolean;
  deferred: boolean;
  reason: string | null;
};

export type GateCandidate = {
  title?: string | null;
  company_name?: string | null;
  apply_url?: string | null;
  job_url?: string | null;
  location_text?: string | null;
  remote_policy?: string | null;
  description_clean?: string | null;
  salary_present?: boolean | null;
  salary_amount_min?: number | null;
  salary_amount_max?: number | null;
  salary_currency?: string | null;
  salary_period?: string | null;
  salary_text_raw?: string | null;
  provenance?: unknown;
  source_enabled?: boolean | null;
  source_validation_state?: string | null;
  source_type?: string | null;
};

const BLOCKING_WORKFLOWS = [
  "careerspal-greenhouse-daily.yml",
  "careerspal-discovery-daily.yml",
  "careerspal-historical-ats-monitoring.yml",
  "careerspal-historical-ats-handoff.yml",
  "careerspal-historical-ats-activation.yml",
] as const;

export function bratislavaClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Bratislava",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    hour: Number(value("hour")),
    minute: Number(value("minute")),
  };
}

export function nightlyPipelineHasStarted(now = new Date()) {
  const clock = bratislavaClock(now);
  return clock.hour > 0 || (clock.hour === 0 && clock.minute >= 30);
}

export function parseSelectedCompanies(raw: unknown): SelectedCompany[] {
  const rows = Array.isArray(raw) ? raw : [];
  const out: SelectedCompany[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const ats = String(record.ats || record.provider || "").trim().toLowerCase();
    const slug = String(record.slug || "").trim();
    const region = String(record.region || "").trim();
    if (!ats || !slug || !region) continue;
    const key = boardKey({ ats, slug, region });
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      ats,
      slug,
      region,
      company: typeof record.company === "string" ? record.company : null,
      candidate_count: typeof record.candidate_count === "number" ? record.candidate_count : undefined,
    });
  }
  return out;
}

export function parseScanOffers(raw: unknown): ScanOffer[] {
  const rows = Array.isArray(raw) ? raw : [];
  const out: ScanOffer[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const identity = candidateIdentity({
      ats: String(record.ats || ""),
      slug: String(record.slug || ""),
      region: String(record.region || ""),
      jobId: String(record.jobId || record.job_id || ""),
    });
    if (!identity) continue;
    const key = identityKey(identity);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      ...identity,
      company: typeof record.company === "string" ? record.company : null,
      title: typeof record.title === "string" ? record.title : null,
      score: typeof record.score === "number" ? record.score : null,
      applyUrl: typeof record.apply_url === "string" ? record.apply_url : typeof record.applyUrl === "string" ? record.applyUrl : null,
      salaryCurrency:
        typeof record.salary_currency === "string"
          ? record.salary_currency
          : typeof record.salaryCurrency === "string"
            ? record.salaryCurrency
            : null,
      salaryMin:
        typeof record.salary_min === "number" ? record.salary_min : typeof record.salaryMin === "number" ? record.salaryMin : null,
      salaryMax:
        typeof record.salary_max === "number" ? record.salary_max : typeof record.salaryMax === "number" ? record.salaryMax : null,
      location: typeof record.location === "string" ? record.location : null,
      applyLive:
        typeof record.apply_live === "string" ? record.apply_live : typeof record.applyLive === "string" ? record.applyLive : null,
      description: typeof record.description === "string" ? record.description : null,
      blockers: Array.isArray(record.blockers) ? record.blockers.map((item) => String(item)) : [],
      decision: typeof record.decision === "string" ? record.decision : null,
      payload: record.payload,
    });
  }
  return out;
}

export function selectedCompaniesFromScan(args: {
  boardsForActivation?: unknown;
  publishCandidates?: unknown;
}): SelectedCompany[] {
  const fromBoards = parseSelectedCompanies(args.boardsForActivation);
  if (fromBoards.length > 0) return fromBoards;
  const offers = parseScanOffers(args.publishCandidates);
  return parseSelectedCompanies(
    offers.map((offer) => ({
      ats: offer.ats,
      slug: offer.slug,
      region: offer.region,
      company: offer.company,
    })),
  );
}

export function autoHandoffReadiness(args: {
  now?: Date;
  autoPublishEnabled: boolean;
  scanFinishedAt?: string | null;
  scanSkipped?: boolean;
  scanInProgress?: boolean;
  nightlyInProgress?: boolean;
  discoveryInProgress?: boolean;
  queueHasOpenWork?: boolean;
}): AutoHandoffReadiness {
  const now = args.now || new Date();
  if (!args.autoPublishEnabled) {
    return { ready: false, deferred: false, reason: "HISTORICAL_ATS_AUTO_PUBLISH is off" };
  }
  if (!nightlyPipelineHasStarted(now)) {
    return { ready: false, deferred: true, reason: "before_nightly_pipeline" };
  }
  if (args.scanInProgress) {
    return { ready: false, deferred: true, reason: "scan_not_finished" };
  }
  const finished = args.scanFinishedAt ? new Date(args.scanFinishedAt) : null;
  const finishedOk = Boolean(finished && !Number.isNaN(finished.getTime()));
  if ((args.scanSkipped || !finishedOk) && !args.queueHasOpenWork) {
    return { ready: false, deferred: true, reason: "scan_not_finished" };
  }
  if (args.nightlyInProgress) {
    return { ready: false, deferred: true, reason: "nightly_pipeline_running" };
  }
  if (args.discoveryInProgress) {
    return { ready: false, deferred: true, reason: "discovery_running" };
  }
  return { ready: true, deferred: false, reason: null };
}

export function workflowBlocksAutoHandoff(workflowFile: string) {
  return (BLOCKING_WORKFLOWS as readonly string[]).includes(workflowFile);
}

export function alreadyPublished(identity: CandidateIdentity, ledger: HandoffLedgerRow[]) {
  const key = identityKey(identity);
  return ledger.some((row) => row.identity === key && row.status === "published");
}

export function mergeLedger(previous: HandoffLedgerRow[], next: HandoffLedgerRow[]) {
  const byKey = new Map<string, HandoffLedgerRow>();
  for (const row of previous) byKey.set(row.identity, row);
  for (const row of next) {
    const existing = byKey.get(row.identity);
    if (existing?.status === "published") continue;
    if (existing?.status === "duplicate" && row.status !== "published") continue;
    byKey.set(row.identity, row);
  }
  return Array.from(byKey.values());
}

export function exactRejectionReason(reasons: Array<string | null | undefined>) {
  const cleaned = reasons.map((reason) => (reason || "").trim()).filter(Boolean);
  return cleaned.length > 0 ? cleaned.join("; ") : "rejected_without_reason";
}

/** Recheck used by tests and dry-run. Production handoff calls evaluateCandidates and autoPublishEligibleCandidates. */
export function recheckThroughPublishGate(args: {
  candidate: GateCandidate;
  scoreTotal: number;
  decision: string | null;
  duplicateConfidence?: string | null;
  alreadyPublishedApply?: boolean;
  applyProbe?: { ok?: boolean; dead?: boolean; reason?: string | null } | null;
  ats?: string | null;
  slug?: string | null;
}) {
  const candidate = args.candidate;
  const minScore = getSourcingAutoPublishMinScore();
  const reasons: string[] = [];
  if (args.decision !== "auto_publish_candidate") reasons.push(`decision=${args.decision || "null"}`);
  if (!(args.scoreTotal >= minScore)) reasons.push(`score_below_min(${args.scoreTotal}<${minScore})`);
  if (candidate.salary_present !== true) reasons.push("salary_missing");
  if (candidate.salary_amount_min == null && candidate.salary_amount_max == null) reasons.push("salary_range_missing");
  if (!String(candidate.salary_currency || "").trim()) reasons.push("salary_currency_unconfirmed");
  if (payBelowBoard(candidate)) reasons.push("salary_below_board");
  if (payIsZero(candidate)) reasons.push("salary_zero");
  if (
    misparsedSalary({
      salaryMin: candidate.salary_amount_min,
      salaryMax: candidate.salary_amount_max,
      salaryPeriod: candidate.salary_period,
      salaryTextRaw: candidate.salary_text_raw,
    })
  ) {
    reasons.push("implausible_salary");
  }
  if ((args.duplicateConfidence || "none") === "high") reasons.push("duplicate_high");
  if (!Boolean(candidate.apply_url && candidate.apply_url.trim() && candidate.apply_url.trim() !== "#")) {
    reasons.push("apply_missing");
  }
  if ((candidate.description_clean || "").trim().length < 280) reasons.push("description_thin");
  if (candidate.source_enabled === false) reasons.push("source_disabled");
  if (candidate.source_validation_state && candidate.source_validation_state !== "allowed") {
    reasons.push(`source_not_allowed(${candidate.source_validation_state})`);
  }
  if (!isOnNicheJob({ title: candidate.title, category: null, description: candidate.description_clean })) {
    reasons.push("off_niche_title");
  }
  const content = contentNicheBlocker(candidate.title, candidate.description_clean);
  if (content) reasons.push(content);
  reasons.push(...discoveryMarketBlockers(candidate));
  if (isExcludedPublishTitle(candidate.title)) reasons.push("excluded_publish_title");
  const atsType = employmentTypeFromProvenance(candidate.provenance);
  const textType = detectEmploymentType({
    title: candidate.title,
    description: candidate.description_clean,
    locationText: candidate.location_text,
    remotePolicy: candidate.remote_policy,
  }).type;
  if (employmentTypesConflict(atsType, textType)) reasons.push("employment_type_conflict");
  if (args.alreadyPublishedApply) reasons.push("already_published");
  for (const reason of handoffQualityBlockers({
    ats: args.ats || candidate.source_type,
    slug: args.slug,
    company: candidate.company_name,
    title: candidate.title,
    description: candidate.description_clean,
    applyUrl: candidate.apply_url,
    jobUrl: candidate.job_url,
    location: candidate.location_text,
    salaryMin: candidate.salary_amount_min,
    salaryMax: candidate.salary_amount_max,
    salaryCurrency: candidate.salary_currency,
    salaryPeriod: candidate.salary_period,
    salaryTextRaw: candidate.salary_text_raw,
    applyProbe: args.applyProbe,
  })) {
    if (!reasons.includes(reason)) reasons.push(reason);
  }
  if (currencyNeedsSeparateReview(candidate.salary_currency)) reasons.push("currency_separate_review");
  if (
    candidate.salary_currency &&
    !currencyAcceptedForPublishList(candidate.salary_currency) &&
    !currencyNeedsSeparateReview(candidate.salary_currency)
  ) {
    reasons.push("salary_currency_unconfirmed");
  }
  return {
    pass: reasons.length === 0,
    reasons,
    reason: reasons.length === 0 ? "passed_existing_qualification_gate" : exactRejectionReason(reasons),
  };
}

export type MorningReportRow = {
  company?: string | null;
  ats: string;
  slug?: string | null;
  region?: string | null;
  score?: number | null;
  reason: string;
  title?: string | null;
  jobId?: string | null;
};

export function companyAddedReason(candidateCount: number) {
  return `added_after_scan: ${candidateCount} offer${candidateCount === 1 ? "" : "s"} passed current scan requirements and went to the existing qualification gate`;
}

export function offerAddedReason(score?: number | null) {
  return `added_after_scan: offer passed current scan requirements with score ${score ?? "unknown"} and went to the existing qualification gate`;
}

export function morningReportMarkdown(args: {
  date: string;
  skipped?: boolean;
  reason?: string | null;
  addedCompanies?: MorningReportRow[];
  addedOffers?: MorningReportRow[];
  published: MorningReportRow[];
  rejectedCompanies?: MorningReportRow[];
  rejected: MorningReportRow[];
  duplicate?: MorningReportRow[];
  deferred?: MorningReportRow[];
  currentCheck?: MorningReportRow[];
}) {
  const line = (row: MorningReportRow) =>
    `- ${row.company || "unknown"} | ${row.ats}${row.slug ? `/${row.slug}` : ""}${row.region ? `/${row.region}` : ""} | score ${row.score ?? "—"} | ${row.title || row.jobId || "company"} | ${row.reason}`;
  const addedCompanies = args.addedCompanies || [];
  const addedOffers = args.addedOffers || [];
  const rejectedCompanies = args.rejectedCompanies || [];
  const duplicate = args.duplicate || [];
  const deferred = args.deferred || [];
  const currentCheck = args.currentCheck || [];
  return [
    `# Historical ATS automatic handoff — ${args.date}`,
    "",
    args.skipped ? `Skipped: ${args.reason || "not ready"}` : "Separate handoff. Scanner did not publish. Existing nightly pipeline was not blocked.",
    "This report is the GitHub Actions artifact of the handoff run. One summary email is also sent through the existing CareersPal mail path.",
    "Use the score and the exact reason to adjust settings later. Quality criteria stay unchanged in this run.",
    "",
    `Added companies: ${addedCompanies.length}`,
    `Added offers: ${addedOffers.length}`,
    `Published: ${args.published.length}`,
    `Rejected companies: ${rejectedCompanies.length}`,
    `Rejected offers: ${args.rejected.length}`,
    `Duplicate offers: ${duplicate.length}`,
    `Deferred offers: ${deferred.length}`,
    `Later current check: ${currentCheck.length}`,
    "",
    "## Added companies",
    "",
    ...(addedCompanies.length > 0 ? addedCompanies.map(line) : ["- none"]),
    "",
    "## Added offers",
    "",
    ...(addedOffers.length > 0 ? addedOffers.map(line) : ["- none"]),
    "",
    "## Published",
    "",
    ...(args.published.length > 0 ? args.published.map(line) : ["- none"]),
    "",
    "## Rejected companies",
    "",
    ...(rejectedCompanies.length > 0 ? rejectedCompanies.map(line) : ["- none"]),
    "",
    "## Rejected offers",
    "",
    ...(args.rejected.length > 0 ? args.rejected.map(line) : ["- none"]),
    "",
    "## Duplicate offers",
    "",
    ...(duplicate.length > 0 ? duplicate.map(line) : ["- none"]),
    "",
    "## Deferred offers",
    "",
    ...(deferred.length > 0 ? deferred.map(line) : ["- none"]),
    "",
    "## Later current check",
    "",
    "A later handoff slot rechecks offers published earlier the same day. This check does not publish and does not close jobs.",
    "",
    ...(currentCheck.length > 0 ? currentCheck.map(line) : ["- none yet"]),
    "",
  ].join("\n");
}

export function reportRowFromQueue(row: {
  company?: string | null;
  ats: string;
  slug?: string | null;
  region?: string | null;
  jobId?: string | null;
  title?: string | null;
  score?: number | null;
  reason: string;
}): MorningReportRow {
  return {
    company: row.company,
    ats: row.ats,
    slug: row.slug,
    region: row.region,
    jobId: row.jobId,
    title: row.title,
    score: row.score,
    reason: row.reason,
  };
}

export function duplicateOffersFromQueue(
  queue: Array<{
    state: string;
    company?: string | null;
    ats: string;
    slug?: string | null;
    region?: string | null;
    jobId?: string | null;
    title?: string | null;
    score?: number | null;
    reason: string;
  }>,
) {
  return queue.filter((row) => row.state === "duplicate").map(reportRowFromQueue);
}

export function deferredOffersFromQueue(
  queue: Array<{
    state: string;
    company?: string | null;
    ats: string;
    slug?: string | null;
    region?: string | null;
    jobId?: string | null;
    title?: string | null;
    score?: number | null;
    reason: string;
  }>,
  args: { skipped?: boolean; skipReason?: string | null } = {},
) {
  return queue
    .filter((row) => row.state === "waiting_recheck" || row.state === "waiting")
    .map((row) =>
      reportRowFromQueue({
        ...row,
        reason:
          row.state === "waiting_recheck"
            ? row.reason || "apply_unconfirmed"
            : args.skipped
              ? args.skipReason || row.reason || "deferred"
              : row.reason || "waiting_for_handoff",
      }),
    );
}

export function rejectedCompaniesFromOffers(rejected: MorningReportRow[], selected: SelectedCompany[]) {
  const selectedKeys = new Set(selected.map((row) => boardKey(row)));
  const byCompany = new Map<string, MorningReportRow[]>();
  for (const row of rejected) {
    const key = boardKey({ ats: row.ats, slug: row.slug, region: row.region });
    if (!key || selectedKeys.has(key)) continue;
    const list = byCompany.get(key) || [];
    list.push(row);
    byCompany.set(key, list);
  }
  return Array.from(byCompany.values()).map((rows) => ({
    company: rows[0]?.company,
    ats: rows[0]?.ats || "unknown",
    slug: rows[0]?.slug,
    region: rows[0]?.region,
    score: rows[0]?.score ?? null,
    title: rows[0]?.company || rows[0]?.slug || "company",
    reason: exactRejectionReason(rows.map((row) => `${row.title || row.jobId || "offer"} score ${row.score ?? "—"}: ${row.reason}`)),
  }));
}
