import { isOnNicheJob, titleNeedsBoardDetail } from "../nicheScope";
import { isExcludedPublishTitle } from "../publishExclusions";
import { prepareDecision } from "../sourcing/evaluation/decision";
import { scoreCandidate } from "../sourcing/evaluation/scoring";
import { dedupeAgainst, type CandidateForDedupe } from "../sourcing/evaluation/dedupe";
import { normalizeAshbyRawPayload } from "../sourcing/normalization/ashby";
import { employmentTypeFromProvenance, employmentTypesConflict } from "../sourcing/normalization/atsEmployment";
import { detectEmploymentType } from "../sourcing/normalization/employmentType";
import { normalizeGreenhouseRawPayload } from "../sourcing/normalization/greenhouse";
import { normalizeLeverRawPayload } from "../sourcing/normalization/lever";
import { normalizeSmartRecruitersRawPayload } from "../sourcing/normalization/smartrecruiters";
import { normalizeWorkableRawPayload } from "../sourcing/normalization/workable";
import { contentNicheBlocker } from "../sourcing/pipeline/contentNiche";
import { discoveryMarketBlockers, payBelowBoard, payIsZero } from "../sourcing/pipeline/discoveryPublishGate";
import { sourceContentHash } from "../sourcing/sourceHash";
import { currencyAcceptedForPublishList, currencyNeedsSeparateReview } from "./currency";
import { candidateIdentity, identityKey, type CandidateIdentity } from "./identity";
import { handoffQualityBlockers } from "./quality";

export type HistoricalBoard = {
  ats: string;
  slug: string;
  region: string;
  company?: string | null;
};

export function sourceUrlForBoard(board: HistoricalBoard, host: string) {
  if (board.ats === "greenhouse") return `https://boards-api.greenhouse.io/v1/boards/${board.slug}`;
  if (board.ats === "ashby") return `https://api.ashbyhq.com/posting-api/job-board/${board.slug}`;
  if (board.ats === "lever") return `https://${host}/v0/postings/${board.slug}`;
  if (board.ats === "workable") return `https://apply.workable.com/${board.slug}/`;
  return `https://api.smartrecruiters.com/v1/companies/${board.slug}`;
}

export function normalizeHistoricalPayload(board: HistoricalBoard, host: string, jobId: string, payload: unknown) {
  const args = {
    sourceUrl: sourceUrlForBoard(board, host),
    externalJobId: jobId,
    companyName: board.company || board.slug,
    rawPayload: payload,
  };
  if (board.ats === "greenhouse") return normalizeGreenhouseRawPayload(args);
  if (board.ats === "ashby") return normalizeAshbyRawPayload(args);
  if (board.ats === "lever") return normalizeLeverRawPayload(args);
  if (board.ats === "workable") return normalizeWorkableRawPayload(args);
  return normalizeSmartRecruitersRawPayload(args);
}

export function snapshotFields(candidate: {
  title?: string | null;
  location_text?: string | null;
  remote_policy?: string | null;
  salary_amount_min?: number | null;
  salary_amount_max?: number | null;
  salary_currency?: string | null;
  salary_period?: string | null;
  salary_text_raw?: string | null;
  description_clean?: string | null;
  apply_url?: string | null;
}) {
  const pay = [candidate.salary_amount_min, candidate.salary_amount_max, candidate.salary_currency, candidate.salary_period, candidate.salary_text_raw]
    .map((value) => (value == null ? "" : String(value)))
    .join("|");
  return {
    title: candidate.title || null,
    location: candidate.location_text || null,
    remote: candidate.remote_policy || null,
    pay,
    apply_url: candidate.apply_url || null,
    content_hash: sourceContentHash({
      title: candidate.title,
      location: candidate.location_text,
      remotePolicy: candidate.remote_policy,
      salary: pay,
      description: candidate.description_clean,
    }),
  };
}

export function evaluateHistoricalCandidate(args: {
  board: HistoricalBoard;
  host: string;
  jobId: string;
  payload: unknown;
  publishedApply: Set<string>;
  publishedJobs: CandidateForDedupe[];
}) {
  const candidate = normalizeHistoricalPayload(args.board, args.host, args.jobId, args.payload);
  const identity = candidateIdentity({
    ats: args.board.ats,
    slug: args.board.slug,
    region: args.board.region,
    jobId: args.jobId,
  });
  const scoring = scoreCandidate({
    title: candidate.title,
    company_name: candidate.company_name,
    apply_url: candidate.apply_url,
    job_url: candidate.job_url,
    location_text: candidate.location_text,
    remote_policy: candidate.remote_policy,
    description_clean: candidate.description_clean,
    team_text:
      candidate.provenance && typeof candidate.provenance === "object"
        ? String((candidate.provenance as { team_text?: string | null }).team_text || "") || null
        : null,
    salary_present: Boolean(candidate.salary_present),
    source_type: candidate.source_type,
    source_validation_state: "allowed",
    source_enabled: true,
  });
  const jobsByApplyUrl = new Map<string, string>();
  const applyKey = (value?: string | null) =>
    (value || "")
      .toLowerCase()
      .replace(/https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/[\s\W_]+/g, " ")
      .trim();
  for (const job of args.publishedJobs) {
    const apply = applyKey(job.apply_url);
    if (apply) jobsByApplyUrl.set(apply, job.id);
    const jobUrl = applyKey(job.job_url);
    if (jobUrl) jobsByApplyUrl.set(jobUrl, job.id);
  }
  const dedupe = dedupeAgainst(
    {
      id: identity ? identityKey(identity) : args.jobId,
      title: candidate.title,
      company_name: candidate.company_name,
      apply_url: candidate.apply_url,
      job_url: candidate.job_url,
    },
    args.publishedJobs,
    jobsByApplyUrl,
  );
  const decision = prepareDecision({
    score_total: scoring.total,
    reasons: scoring.reasons,
    salary_present: Boolean(candidate.salary_present),
    duplicate_confidence: dedupe.confidence,
  });
  const blockers: string[] = [];
  if (decision.decision !== "auto_publish_candidate") blockers.push(`decision=${decision.decision}`);
  if (scoring.total < 85) blockers.push(`score_below_min(${scoring.total}<85)`);
  if (candidate.salary_present !== true) blockers.push("salary_missing");
  if (candidate.salary_amount_min == null && candidate.salary_amount_max == null) blockers.push("salary_range_missing");
  if (!String(candidate.salary_currency || "").trim()) blockers.push("salary_currency_unconfirmed");
  if (payBelowBoard(candidate)) blockers.push("salary_below_board");
  if (payIsZero(candidate)) blockers.push("salary_zero");
  if (!Boolean(candidate.apply_url && candidate.apply_url.trim() && candidate.apply_url.trim() !== "#")) blockers.push("apply_missing");
  if ((candidate.description_clean || "").trim().length < 280) blockers.push("description_thin");
  if (!isOnNicheJob({ title: candidate.title, category: null, description: candidate.description_clean })) blockers.push("off_niche_title");
  const content = contentNicheBlocker(candidate.title, candidate.description_clean);
  if (content) blockers.push(content);
  blockers.push(...discoveryMarketBlockers(candidate));
  if (isExcludedPublishTitle(candidate.title)) blockers.push("excluded_publish_title");
  const atsType = employmentTypeFromProvenance(candidate.provenance);
  const textType = detectEmploymentType({
    title: candidate.title,
    description: candidate.description_clean,
    locationText: candidate.location_text,
    remotePolicy: candidate.remote_policy,
  }).type;
  if (employmentTypesConflict(atsType, textType)) blockers.push("employment_type_conflict");
  if (dedupe.confidence === "high") blockers.push("duplicate_high");
  const publishedApplyKey = (candidate.apply_url || "").trim().toLowerCase().replace(/\/+$/, "");
  const already = Boolean(publishedApplyKey && args.publishedApply.has(publishedApplyKey));
  if (already) blockers.push("already_published");
  const currencyReview = currencyNeedsSeparateReview(candidate.salary_currency);
  if (currencyReview) blockers.push("currency_separate_review");
  if (candidate.salary_currency && !currencyAcceptedForPublishList(candidate.salary_currency) && !currencyReview) {
    blockers.push("salary_currency_unconfirmed");
  }
  for (const reason of handoffQualityBlockers({
    ats: args.board.ats,
    slug: args.board.slug,
    company: candidate.company_name || args.board.company,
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
    department:
      candidate.provenance && typeof candidate.provenance === "object"
        ? String((candidate.provenance as { team_text?: string | null }).team_text || "") || null
        : null,
  })) {
    if (!blockers.includes(reason) && reason !== "apply_unconfirmed") blockers.push(reason);
  }
  return {
    identity: identity as CandidateIdentity,
    candidate,
    scoring,
    decision,
    dedupe,
    blockers,
    snapshot: snapshotFields(candidate),
    nicheTitle: titleNeedsBoardDetail(candidate.title),
  };
}
