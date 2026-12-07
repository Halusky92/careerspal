import { readFileSync } from "fs";
import path from "path";
import { config } from "dotenv";
import { fetchAshbyJobBoard } from "../lib/sourcing/connectors/ashby";
import { fetchGreenhouseBoardJobs } from "../lib/sourcing/connectors/greenhouse";
import { fetchLeverPostings } from "../lib/sourcing/connectors/lever";
import { normalizeAshbyRawPayload } from "../lib/sourcing/normalization/ashby";
import { normalizeGreenhouseRawPayload } from "../lib/sourcing/normalization/greenhouse";
import { normalizeLeverRawPayload } from "../lib/sourcing/normalization/lever";
import { scoreCandidate } from "../lib/sourcing/evaluation/scoring";
import { prepareDecision } from "../lib/sourcing/evaluation/decision";
import { sourcedPublishBlockers } from "../lib/sourcing/pipeline/syncPublishedJobs";
import { discoveryMarketBlockers } from "../lib/sourcing/pipeline/discoveryPublishGate";
import { employmentTypeFromProvenance } from "../lib/sourcing/normalization/atsEmployment";
import { detectEmploymentType } from "../lib/sourcing/normalization/employmentType";
import { formatSourcedDescription } from "../lib/sourcing/normalization/description";
import { stripHtmlToText } from "../lib/sourcing/normalization/text";
import { salaryTextForSourced } from "../lib/formatSalary";
import { resolveCategoryHub } from "../lib/categories";
import { inferWorkMode } from "../lib/workMode";
import { mentionedPostingTools } from "../lib/postingTools";
import { sourcedOriginFromSourceType } from "../lib/sourcing/origin";
import { probeApplyUrl } from "../lib/jobs/applyLinkHealth";
import { ensureSeedSourcingBoards } from "../lib/sourcing/seedBoards";

config({ path: ".env.local" });
config({ path: ".env" });

type Ats = "ashby" | "greenhouse" | "lever";
type PublishTarget = { company: string; title: string; ats: Ats; token: string; apply?: string | null };
type DeactivateTarget = { id: string; company: string; title: string; apply: string; why: string };

const REASON =
  "Qualification review on 7 Dec 2026, separate from the sourcing experiment. Outside the six CareersPal categories. Deactivated, not deleted, and kept out of auto-publish.";

const record = JSON.parse(
  readFileSync(path.join(__dirname, "qualification-review-2026-12-07.json"), "utf8"),
) as { publish: PublishTarget[]; deactivate: DeactivateTarget[] };

function jobIdFromTarget(target: PublishTarget) {
  const apply = target.apply || "";
  if (target.ats === "ashby") {
    const match = apply.match(/ashbyhq\.com\/[^/]+\/([^/?#]+)/i);
    return match?.[1] || "";
  }
  if (target.ats === "greenhouse") {
    const match = apply.match(/jobs\/(\d+)/);
    return match?.[1] || "";
  }
  const match = apply.match(/lever\.co\/[^/]+\/([^/?#]+)/i);
  return match?.[1] || "";
}

function gate(normalized: {
  title: string | null;
  company_name: string | null;
  apply_url: string | null;
  job_url: string | null;
  location_text: string | null;
  remote_policy: string | null;
  description_clean: string | null;
  salary_present: boolean;
  salary_amount_min: number | null;
  salary_amount_max: number | null;
  salary_currency: string | null;
  salary_period: string | null;
  salary_text_raw: string | null;
  source_type: string;
  provenance: Record<string, unknown>;
  posted_at: string | null;
  description_raw: string | null;
}) {
  const scored = scoreCandidate({
    title: normalized.title,
    company_name: normalized.company_name,
    apply_url: normalized.apply_url,
    job_url: normalized.job_url,
    location_text: normalized.location_text,
    remote_policy: normalized.remote_policy,
    description_clean: normalized.description_clean,
    salary_present: normalized.salary_present,
    source_type: normalized.source_type,
    source_validation_state: "allowed",
    source_enabled: true,
  });
  const decision = prepareDecision({
    score_total: scored.total,
    reasons: scored.reasons,
    salary_present: normalized.salary_present,
    duplicate_confidence: "none",
  });
  const blockers = sourcedPublishBlockers(
    {
      id: "review",
      source_id: "review",
      source_type: normalized.source_type,
      payload_hash: null,
      published_job_id: null,
      apply_url: normalized.apply_url,
      title: normalized.title,
      location_text: normalized.location_text,
      remote_policy: normalized.remote_policy,
      posted_at: normalized.posted_at,
      description_clean: normalized.description_clean,
      salary_text_raw: normalized.salary_text_raw,
      salary_amount_min: normalized.salary_amount_min,
      salary_amount_max: normalized.salary_amount_max,
      salary_currency: normalized.salary_currency,
      salary_period: normalized.salary_period,
      salary_present: normalized.salary_present,
      publish_status: null,
      provenance: normalized.provenance,
    },
    scored.total,
    decision.decision,
  );
  for (const reason of discoveryMarketBlockers(normalized)) {
    if (!blockers.includes(reason)) blockers.push(reason);
  }
  return { blockers, score: scored.total, decision: decision.decision };
}

async function loadBoard(ats: Ats, token: string) {
  if (ats === "ashby") return fetchAshbyJobBoard(token);
  if (ats === "greenhouse") return fetchGreenhouseBoardJobs(token);
  return fetchLeverPostings(token);
}

function findRaw(jobs: any[], target: PublishTarget) {
  const wantedId = jobIdFromTarget(target);
  if (wantedId) {
    const byId = jobs.find((job) => String(job.id) === wantedId);
    if (byId) return byId;
  }
  const titled = jobs.filter((job) => (job.title || "") === target.title);
  if (titled.length === 1) return titled[0];
  return null;
}

function normalize(target: PublishTarget, raw: unknown) {
  const sourceUrl =
    target.ats === "ashby"
      ? `https://jobs.ashbyhq.com/${target.token}`
      : target.ats === "greenhouse"
        ? `https://job-boards.greenhouse.io/${target.token}`
        : `https://jobs.lever.co/${target.token}`;
  const externalJobId = String((raw as { id?: string | number }).id || jobIdFromTarget(target));
  if (target.ats === "ashby") {
    return normalizeAshbyRawPayload({ sourceUrl, externalJobId, companyName: target.company, rawPayload: raw });
  }
  if (target.ats === "greenhouse") {
    return normalizeGreenhouseRawPayload({ sourceUrl, externalJobId, companyName: target.company, rawPayload: raw });
  }
  return normalizeLeverRawPayload({ sourceUrl, externalJobId, companyName: target.company, rawPayload: raw });
}

async function main() {
  if (record.publish.length !== 39) throw new Error(`expected 39 publish targets, got ${record.publish.length}`);
  if (record.deactivate.length !== 25) throw new Error(`expected 25 deactivations, got ${record.deactivate.length}`);
  const applySet = new Set(record.deactivate.map((row) => (row.apply || "").replace(/\/$/, "").toLowerCase()));
  for (const row of record.publish) {
    if (row.apply && applySet.has(row.apply.replace(/\/$/, "").toLowerCase())) {
      throw new Error(`publish and deactivate overlap: ${row.title}`);
    }
  }

  const boards = new Map<string, any[]>();
  const results: Array<Record<string, unknown>> = [];
  for (const target of record.publish) {
    const key = `${target.ats}:${target.token}`;
    if (!boards.has(key)) boards.set(key, await loadBoard(target.ats, target.token));
    const raw = findRaw(boards.get(key) || [], target);
    if (!raw) {
      results.push({ action: "inactive", company: target.company, title: target.title });
      continue;
    }
    const normalized = normalize(target, raw);
    const judged = gate(normalized);
    results.push({
      action: judged.blockers.length ? "held" : "publish",
      company: target.company,
      title: normalized.title,
      score: judged.score,
      salary: normalized.salary_present
        ? `${normalized.salary_currency} ${normalized.salary_amount_min}–${normalized.salary_amount_max}`
        : "",
      blockers: judged.blockers,
      apply: normalized.apply_url,
      normalized,
    });
  }

  const ready = results.filter((row) => row.action === "publish");
  const held = results.filter((row) => row.action === "held");
  const inactive = results.filter((row) => row.action === "inactive");
  console.log(
    JSON.stringify(
      {
        ready: ready.map((row) => `${row.company} | ${row.title} | ${row.salary} | ${row.score}`),
        held: held.map((row) => `${row.company} | ${row.title} | ${(row.blockers as string[]).join(", ")}`),
        inactive: inactive.map((row) => `${row.company} | ${row.title}`),
      },
      null,
      2,
    ),
  );

  if (process.env.QUALIFICATION_APPLY !== "1") {
    console.log("dry run only");
    return;
  }

  const { supabaseAdmin } = await import("../lib/supabaseAdmin");
  if (!supabaseAdmin) throw new Error("Supabase service role is not configured.");
  const sb = supabaseAdmin;
  const seeded = await ensureSeedSourcingBoards(sb);
  console.log(`seed ${seeded.filter((row) => row.action !== "unchanged").map((row) => `${row.action}:${row.name}`).join(", ") || "unchanged"}`);

  let published = 0;
  let already = 0;
  let failed = 0;
  for (const row of ready) {
    const target = record.publish.find((item) => item.company === row.company && item.title === row.title);
    const normalized = row.normalized as ReturnType<typeof normalize>;
    const applyUrl = (normalized.apply_url || "").trim();
    if (!target || !applyUrl) {
      failed += 1;
      console.log(`skip missing apply ${row.company} | ${row.title}`);
      continue;
    }
    const probe = await probeApplyUrl(applyUrl);
    if (probe.dead) {
      failed += 1;
      console.log(`apply dead ${row.company} | ${row.title} | ${probe.reason}`);
      continue;
    }
    const { data: existing } = await sb.from("jobs").select("id,status,title").eq("apply_url", applyUrl).maybeSingle();
    if (existing?.id) {
      already += 1;
      console.log(`already stored ${existing.status} ${row.company} | ${row.title}`);
      continue;
    }
    const { data: company } = await sb.from("companies").select("id,website,logo_url").eq("name", target.company).maybeSingle();
    if (!company?.id) {
      failed += 1;
      console.log(`missing company ${target.company}`);
      continue;
    }
    const cleaned = stripHtmlToText(normalized.description_raw || normalized.description_clean || "").trim();
    const description = formatSourcedDescription(normalized.description_raw || normalized.description_clean || "") || cleaned;
    const atsType = employmentTypeFromProvenance(normalized.provenance);
    const fromText = detectEmploymentType({
      title: normalized.title,
      description,
      locationText: normalized.location_text,
      remotePolicy: normalized.remote_policy,
    });
    const storedType = atsType
      ? detectEmploymentType({
          title: normalized.title,
          description,
          locationText: normalized.location_text,
          remotePolicy: normalized.remote_policy,
          headerText: atsType,
        })
      : fromText;
    const conflict = Boolean(atsType && fromText.type && atsType !== fromText.type);
    const tools = mentionedPostingTools(cleaned);
    const category = resolveCategoryHub({ title: normalized.title, category: null })?.dbCategories[0] || "Other";
    const salary = salaryTextForSourced({
      raw: normalized.salary_text_raw,
      currency: normalized.salary_currency,
      min: normalized.salary_amount_min,
      max: normalized.salary_amount_max,
      period: normalized.salary_period,
    });
    const insert = {
      company_id: company.id,
      title: (normalized.title || "").trim(),
      description,
      location: normalized.location_text,
      remote_policy:
        inferWorkMode({
          title: normalized.title,
          remotePolicy: normalized.remote_policy,
          location: normalized.location_text,
          description,
        }) || normalized.remote_policy,
      type: storedType.type && !conflict ? storedType.type : null,
      salary: salary || null,
      salary_min: normalized.salary_amount_min,
      salary_max: normalized.salary_amount_max,
      salary_currency: normalized.salary_currency,
      posted_at_text: normalized.posted_at ? new Date(normalized.posted_at).toISOString().slice(0, 10) : null,
      timestamp: normalized.posted_at ? Date.parse(normalized.posted_at) : Date.now(),
      category,
      apply_url: applyUrl,
      company_website: company.website || null,
      logo_url: company.logo_url || null,
      tags: tools.length ? tools : null,
      tools: tools.length ? tools : null,
      is_featured: false,
      status: "published",
      published_at: new Date().toISOString(),
      origin: sourcedOriginFromSourceType(normalized.source_type),
    };
    let created = await sb.from("jobs").insert(insert).select("id").single();
    if (created.error && /origin/i.test(created.error.message || "")) {
      const { origin: _origin, ...rest } = insert;
      created = await sb.from("jobs").insert(rest).select("id").single();
    }
    if (created.error || !created.data?.id) {
      failed += 1;
      console.log(`insert failed ${row.company} | ${row.title} | ${created.error?.message}`);
      continue;
    }
    await sb.from("audit_logs").insert({
      job_id: created.data.id,
      action: "qualification_publish",
      metadata: {
        record: "qualification-review-2026-12-07",
        separate_from: "sourcing_discovery_experiment",
        company: target.company,
        title: insert.title,
        score: row.score,
        salary_min: insert.salary_min,
        salary_max: insert.salary_max,
        apply_url: applyUrl,
      },
    });
    published += 1;
    console.log(`published ${row.company} | ${row.title} | ${insert.salary_min}–${insert.salary_max}`);
  }

  let deactivated = 0;
  for (const row of record.deactivate) {
    const { data: job } = await sb.from("jobs").select("id,status,title,apply_url").eq("id", row.id).maybeSingle();
    if (!job?.id || job.title !== row.title || (job.apply_url || "") !== row.apply) {
      console.log(`deactivate mismatch ${row.company} | ${row.title}`);
      failed += 1;
      continue;
    }
    if (job.status !== "published") {
      console.log(`already inactive ${job.status} ${row.company} | ${row.title}`);
      continue;
    }
    const now = new Date().toISOString();
    let { error } = await sb
      .from("jobs")
      .update({ status: "pending_review", unpublished_at: now })
      .eq("id", job.id)
      .eq("status", "published");
    // Production PostgREST does not expose unpublished_at. Status alone hides the row.
    if (error && /unpublished_at/i.test(error.message || "")) {
      const retry = await sb
        .from("jobs")
        .update({ status: "pending_review" })
        .eq("id", job.id)
        .eq("status", "published");
      error = retry.error;
    }
    if (error) {
      failed += 1;
      console.log(`deactivate failed ${row.company} | ${row.title} | ${error.message}`);
      continue;
    }
    const note = `${REASON} ${row.why}.`;
    await sb
      .from("sourcing_sourced_job_candidates")
      .update({ publish_status: "skipped_not_eligible", publish_notes: note })
      .eq("published_job_id", job.id);
    await sb.from("audit_logs").insert({
      job_id: job.id,
      action: "qualification_deactivate",
      metadata: {
        record: "qualification-review-2026-12-07",
        separate_from: "sourcing_discovery_experiment",
        company: row.company,
        title: row.title,
        why: row.why,
        status: "pending_review",
        deleted: false,
        deactivated_at: now,
      },
    });
    deactivated += 1;
    console.log(`deactivated ${row.company} | ${row.title}`);
  }

  console.log(JSON.stringify({ published, already, deactivated, failed }));
  if (failed) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
