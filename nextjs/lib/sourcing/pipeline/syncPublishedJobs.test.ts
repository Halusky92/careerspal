import assert from "node:assert/strict";
import test from "node:test";
import {
  applyUrlWouldDuplicate,
  buildSourcedJobContentPatch,
  isPaidEmployerJob,
  nightlyRefreshLeavesAdminDecision,
  omitMissingJobColumns,
  sourcedPublishBlockers,
  syncPublishedSourcedJobs,
} from "./syncPublishedJobs";
import { sourcedOriginFromSourceType } from "../origin";
import { currentQualificationRulesId } from "../qualificationRules";

const desc = `${"Ops systems and RevOps workflows. ".repeat(20)}`;

const base = {
  id: "c1",
  source_id: "s1",
  source_type: "ashby",
  payload_hash: "abc",
  published_job_id: "j1",
  apply_url: "https://jobs.ashbyhq.com/acme/1",
  title: "Revenue Operations Manager",
  location_text: "Remote - US",
  remote_policy: "Remote",
  posted_at: "2026-10-01T00:00:00.000Z",
  description_clean: desc,
  salary_text_raw: "$120k-$150k",
  salary_amount_min: 120000,
  salary_amount_max: 150000,
  salary_currency: "USD",
  salary_period: "year",
  salary_present: true,
  publish_status: "auto_published",
};

test("a still-eligible sourced job has no freshness blockers", () => {
  assert.deepEqual(sourcedPublishBlockers(base, 90, "auto_publish_candidate"), []);
});

test("the two PermitFlow OTE-only postings are held and a labeled base band is not", () => {
  const midwest = sourcedPublishBlockers(
    { ...base, external_job_id: "8a4f2835-e2f1-4d7b-8f92-6f4bf639be7e", title: "Operations Lead (Midwest Remote)" },
    90,
    "auto_publish_candidate",
  );
  const remote = sourcedPublishBlockers(
    { ...base, external_job_id: "88554acb-8afe-4804-81bb-dc981ea37819" },
    90,
    "auto_publish_candidate",
  );
  const baseBand = sourcedPublishBlockers(
    { ...base, external_job_id: "a0d6ecf0-b113-472e-af77-95a535fc4f9d", title: "Senior Revenue Operations Analyst, Marketing Ops" },
    90,
    "auto_publish_candidate",
  );
  assert.ok(midwest.includes("salary_ote_only"));
  assert.ok(remote.includes("salary_ote_only"));
  assert.equal(baseBand.includes("salary_ote_only"), false);
});

test("a salary without a currency does not auto-publish", () => {
  const reasons = sourcedPublishBlockers(
    { ...base, salary_currency: null },
    90,
    "auto_publish_candidate",
  );
  assert.ok(reasons.includes("salary_currency_unconfirmed"));
});

test("salary-first holds when compensation disappears", () => {
  const noSalary = sourcedPublishBlockers(
    { ...base, salary_present: false, salary_amount_min: null, salary_amount_max: null },
    90,
    "auto_publish_candidate",
  );
  assert.ok(noSalary.includes("salary_missing"));
  assert.ok(noSalary.includes("salary_range_missing"));
});

test("refresh does not republish an AI-tool budget or workspace stipend as salary", () => {
  const upvest = sourcedPublishBlockers(
    {
      ...base,
      description_clean: `${desc} Every employee has €20,000 per year to spend on the best AI tools available.`,
      salary_text_raw: "€20,000",
      salary_amount_min: 20000,
      salary_amount_max: null,
      salary_currency: "EUR",
    },
    90,
    "auto_publish_candidate",
  );
  const sprinto = sourcedPublishBlockers(
    {
      ...base,
      description_clean: `${desc} We chip in INR 35,000 to help you build a setup that works for you.`,
      salary_text_raw: "INR 35,000",
      salary_amount_min: 35000,
      salary_amount_max: null,
      salary_currency: "INR",
    },
    90,
    "auto_publish_candidate",
  );
  const realEuro = sourcedPublishBlockers(
    {
      ...base,
      description_clean: `${desc} Salary: €20,000 - €24,000 a year.`,
      salary_text_raw: "EUR 20000-24000",
      salary_amount_min: 20000,
      salary_amount_max: 24000,
      salary_currency: "EUR",
    },
    90,
    "auto_publish_candidate",
  );
  assert.ok(upvest.includes("salary_ai_budget"));
  assert.ok(sprinto.includes("salary_stipend"));
  assert.equal(realEuro.includes("salary_ai_budget"), false);
  assert.equal(realEuro.includes("salary_stipend"), false);
});

test("freshness keeps a published role whose ATS structured pay is real even if the description mentions funding", () => {
  const blockers = sourcedPublishBlockers(
    {
      ...base,
      description_clean: `${desc} The company raised $115M in Series D funding.`,
      salary_text_raw: "$140K – $200K • Offers Equity",
      salary_amount_min: 140000,
      salary_amount_max: 200000,
      salary_detected_from: "ats_structured",
      salary_present: true,
    },
    90,
    "auto_publish_candidate",
  );
  assert.equal(blockers.includes("salary_funding"), false);
});

test("thin description after an ATS rewrite is held", () => {
  const thin = sourcedPublishBlockers({ ...base, description_clean: "Short update." }, 90, "auto_publish_candidate");
  assert.ok(thin.includes("description_thin"));
});

test("onsite-only remote change is held", () => {
  const onsite = sourcedPublishBlockers(
    { ...base, remote_policy: "Onsite", location_text: "New York, NY" },
    90,
    "auto_publish_candidate",
  );
  assert.ok(onsite.includes("onsite_only"));
});

test("an on-site Deal Desk posting is held even when the ATS workplace field is empty", () => {
  const onsite = sourcedPublishBlockers(
    {
      ...base,
      title: "Deal Desk Lead",
      remote_policy: "Onsite",
      location_text: "San Francisco Office",
      description_clean: `${desc} This is an on-site role based in our San Francisco Office 5 days a week.`,
    },
    90,
    "auto_publish_candidate",
  );
  assert.ok(onsite.includes("onsite_only"));
});

test("missing apply URL is held", () => {
  const missing = sourcedPublishBlockers({ ...base, apply_url: "#" }, 90, "auto_publish_candidate");
  assert.ok(missing.includes("apply_missing"));
});

test("off-niche title after rewrite is held", () => {
  const offNiche = sourcedPublishBlockers({ ...base, title: "Account Executive" }, 90, "auto_publish_candidate");
  assert.ok(offNiche.includes("off_niche_title"));
});

test("apply URL that already belongs to another job is a duplicate", () => {
  assert.equal(applyUrlWouldDuplicate("https://jobs.lever.co/acme/2", "https://jobs.ashbyhq.com/acme/1", true), true);
  assert.equal(applyUrlWouldDuplicate("https://jobs.ashbyhq.com/acme/1", "https://jobs.ashbyhq.com/acme/1", true), false);
  assert.equal(applyUrlWouldDuplicate("https://jobs.lever.co/acme/2", "https://jobs.ashbyhq.com/acme/1", false), false);
});

test("a refresh does not publish an ATS Remote label over a required office week", () => {
  const candidate = {
    ...base,
    title: "Principal Business Operations Manager",
    remote_policy: "Remote",
    location_text: "United States (Remote)",
    description_clean: `${desc} Employees are expected to work from an office hub at least two days per week.`,
  };
  const patch = buildSourcedJobContentPatch(candidate, { applyUrl: base.apply_url || "", lastSeenAt: "2026-11-13T12:00:00.000Z" });
  assert.equal(patch.remote_policy, null);
  const blockers = sourcedPublishBlockers(candidate, 90, "auto_publish_candidate");
  assert.ok(blockers.includes("work_mode_conflict"));
  assert.equal(blockers.includes("onsite_only"), false);
});

test("a refresh keeps Ashby FullTime when the body only says contracting, and does not blank the type", () => {
  const patch = buildSourcedJobContentPatch(
    {
      ...base,
      title: "Senior Manager, Global Deal Desk",
      description_clean: `${desc} True-up provisions are reviewed in the quoting and contracting process.`,
      provenance: { employment_type: "Full-time" },
    },
    { applyUrl: base.apply_url || "", lastSeenAt: "2026-11-13T12:00:00.000Z" },
  );
  assert.equal(patch.type, "Full-time");
  assert.equal(
    sourcedPublishBlockers(
      {
        ...base,
        title: "Senior Manager, Global Deal Desk",
        description_clean: `${desc} True-up provisions are reviewed in the quoting and contracting process.`,
        provenance: { employment_type: "Full-time" },
      },
      90,
      "auto_publish_candidate",
    ).includes("employment_type_conflict"),
    false,
  );
});

test("a refresh does not clear employment type when the posting never states one", () => {
  const patch = buildSourcedJobContentPatch(base, {
    applyUrl: base.apply_url || "",
    lastSeenAt: "2026-11-13T12:00:00.000Z",
  });
  assert.equal("type" in patch, false);
});

test("ATS full-time against an explicit contract term is held, not rewritten", () => {
  const candidate = {
    ...base,
    title: "Operations Manager",
    description_clean: `${desc} This is a 6-month contract.`,
    provenance: { employment_type: "Full-time" },
  };
  assert.equal(sourcedPublishBlockers(candidate, 90, "auto_publish_candidate").includes("employment_type_conflict"), true);
  const patch = buildSourcedJobContentPatch(candidate, {
    applyUrl: base.apply_url || "",
    lastSeenAt: "2026-11-13T12:00:00.000Z",
  });
  assert.equal("type" in patch, false);
});

test("content patch updates salary, location, remote and apply without touching publish dates", () => {
  const patch = buildSourcedJobContentPatch(
    {
      ...base,
      source_type: "lever",
      salary_text_raw: "$140k-$160k",
      salary_amount_min: 140000,
      salary_amount_max: 160000,
      location_text: "Remote - US",
      remote_policy: "Remote",
      apply_url: "https://jobs.lever.co/acme/99",
      description_clean: `${desc} Updated scope.`,
    },
    { applyUrl: "https://jobs.lever.co/acme/99", lastSeenAt: "2026-11-09T12:00:00.000Z" },
  );
  assert.equal(patch.origin, "lever");
  assert.equal(patch.apply_url, "https://jobs.lever.co/acme/99");
  assert.equal(patch.salary_min, 140000);
  assert.equal(patch.remote_policy, "Remote");
  assert.equal(patch.last_seen_at, "2026-11-09T12:00:00.000Z");
  const renamed = buildSourcedJobContentPatch(
    { ...base, title: "E-Commerce Systems & Operations Manager", salary_amount_min: 150000, salary_amount_max: 180000 },
    { applyUrl: "https://jobs.lever.co/acme/99", lastSeenAt: "2026-11-09T12:00:00.000Z" },
  );
  assert.notEqual(renamed.content_hash, patch.content_hash);
  assert.equal(renamed.salary_min, 150000);
  assert.equal("timestamp" in patch, false);
  assert.equal("published_at" in patch, false);
  assert.equal("status" in patch, false);
});

test("ATS source types keep distinct origins", () => {
  for (const type of ["greenhouse", "ashby", "lever", "smartrecruiters"] as const) {
    const patch = buildSourcedJobContentPatch(
      { ...base, source_type: type },
      { applyUrl: base.apply_url || "", lastSeenAt: "2026-11-09T12:00:00.000Z" },
    );
    assert.equal(patch.origin, sourcedOriginFromSourceType(type));
    assert.deepEqual(sourcedPublishBlockers({ ...base, source_type: type }, 90, "auto_publish_candidate"), []);
  }
});

test("a missing origin column is dropped without dropping the rest of the patch", () => {
  const patch = buildSourcedJobContentPatch(base, {
    applyUrl: base.apply_url || "",
    lastSeenAt: "2026-11-09T12:00:00.000Z",
  });
  const next = omitMissingJobColumns(patch, 'column jobs.origin does not exist');
  assert.equal(next?.origin, undefined);
  assert.match(String(next?.content_hash), /^[a-f0-9]{64}$/);
  assert.notEqual(next?.content_hash, "abc");
  assert.equal(next?.last_seen_at, "2026-11-09T12:00:00.000Z");
  assert.equal(next?.apply_url, base.apply_url);
  assert.equal(omitMissingJobColumns(patch, "permission denied"), null);
  const withoutStamp = omitMissingJobColumns(
    { status: "closed", unpublished_at: "2026-12-21T21:00:00.000Z" },
    "Could not find the 'unpublished_at' column of 'jobs' in the schema cache",
  );
  assert.equal(withoutStamp?.status, "closed");
  assert.equal("unpublished_at" in (withoutStamp || {}), false);
});

test("a nightly refresh does not rewrite an admin rejected or pending_review job", async () => {
  assert.equal(nightlyRefreshLeavesAdminDecision("rejected"), true);
  assert.equal(nightlyRefreshLeavesAdminDecision("pending_review"), true);
  assert.equal(nightlyRefreshLeavesAdminDecision("published"), false);
  assert.equal(nightlyRefreshLeavesAdminDecision("rejected", true), false);

  for (const status of ["rejected", "pending_review"] as const) {
    const updates: Array<{ table: string; payload: Record<string, unknown> }> = [];
    const out = await syncPublishedSourcedJobs(
      fakeSyncSb({
        candidate: { ...base, payload_hash: "changed", apply_url: "mailto:jobs@example.com" },
        job: {
          id: "j1",
          origin: "ashby",
          status,
          content_hash: "stored",
          apply_url: "mailto:jobs@example.com",
          plan_price: null,
          stripe_payment_status: null,
        },
        updates,
      }) as never,
      {},
    );
    assert.equal(out.updated, 0);
    assert.equal(out.held, 0);
    assert.equal(updates.filter((update) => update.table === "jobs").length, 0);
  }
});

test("a confirmed gone apply page closes the listing instead of pending review", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("api.ashbyhq.com")) {
      return new Response(JSON.stringify({ jobs: [{ id: "still-open" }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
  const updates: Array<{ table: string; payload: Record<string, unknown>; statusFilter?: string }> = [];
  try {
    const out = await syncPublishedSourcedJobs(
      fakeSyncSb({
        candidate: {
          ...base,
          payload_hash: "changed",
          apply_url: "https://jobs.ashbyhq.com/acme/gone-role/application",
          external_job_id: "gone-role",
        },
        job: {
          id: "j1",
          origin: "ashby",
          status: "published",
          content_hash: "stored",
          apply_url: "https://jobs.ashbyhq.com/acme/gone-role/application",
          plan_price: null,
          stripe_payment_status: null,
        },
        updates,
      }) as never,
      {},
    );
    assert.equal(out.held, 1);
    const jobUpdate = updates.find((update) => update.table === "jobs");
    assert.equal(jobUpdate?.payload.status, "closed");
    assert.equal(jobUpdate?.statusFilter, "published");
  } finally {
    globalThis.fetch = original;
  }
});

test("a published job with blockers still moves to pending review", async () => {
  const updates: Array<{ table: string; payload: Record<string, unknown>; statusFilter?: string }> = [];
  const out = await syncPublishedSourcedJobs(
    fakeSyncSb({
      candidate: {
        ...base,
        payload_hash: "changed",
        apply_url: "mailto:jobs@example.com",
        salary_present: false,
        salary_amount_min: null,
        salary_amount_max: null,
      },
      job: {
        id: "j1",
        origin: "ashby",
        status: "published",
        content_hash: "stored",
        apply_url: "mailto:jobs@example.com",
        plan_price: null,
        stripe_payment_status: null,
      },
      updates,
    }) as never,
    {},
  );
  assert.equal(out.held, 1);
  const jobUpdate = updates.find((update) => update.table === "jobs");
  assert.equal(jobUpdate?.payload.status, "pending_review");
  assert.equal(jobUpdate?.statusFilter, "published");
});

function fakeSyncSb(opts: {
  candidate: Record<string, unknown>;
  job: Record<string, unknown>;
  updates: Array<{ table: string; payload: Record<string, unknown>; statusFilter?: string }>;
}) {
  return {
    from(table: string) {
      const q: {
        select: () => typeof q;
        eq: (column?: string, value?: unknown) => typeof q;
        in: () => typeof q;
        not: () => typeof q;
        order: () => typeof q;
        limit: () => typeof q;
        maybeSingle: () => Promise<{ data: unknown; error: unknown }>;
        update: (payload: Record<string, unknown>) => {
          eq: (column?: string, value?: unknown) => ReturnType<typeof q.update>;
          in: () => ReturnType<typeof q.update>;
          then: (onFulfilled: (value: { data: unknown; error: unknown }) => unknown) => Promise<unknown>;
        };
        then: (onFulfilled: (value: { data: unknown; error: unknown }) => unknown) => Promise<unknown>;
      } = {
        select: () => q,
        eq: () => q,
        in: () => q,
        not: () => q,
        order: () => q,
        limit: () => q,
        maybeSingle: () => Promise.resolve({ data: table === "jobs" ? opts.job : null, error: null }),
        update: (payload) => {
          let statusFilter: string | undefined;
          const write = {
            eq: (column?: string, value?: unknown) => {
              if (column === "status" && typeof value === "string") statusFilter = value;
              return write;
            },
            in: () => write,
            then: (onFulfilled: (value: { data: unknown; error: unknown }) => unknown) => {
              opts.updates.push({ table, payload, statusFilter });
              return Promise.resolve({ data: null, error: null }).then(onFulfilled);
            },
          };
          return write;
        },
        then: (onFulfilled) => {
          const data =
            table === "sourcing_sourced_job_candidates"
              ? [opts.candidate]
              : table === "sourcing_sourced_jobs_raw"
                ? [{ id: opts.candidate.raw_job_id || "raw-1", payload_hash: opts.candidate.payload_hash || "abc" }]
                : [];
          return Promise.resolve({ data, error: null }).then(onFulfilled);
        },
      };
      return q;
    },
  };
}

const perkJob = {
  id: "j1",
  origin: "ashby",
  status: "published",
  content_hash: "stored",
  apply_url: "https://jobs.ashbyhq.com/acme/1",
  plan_price: null,
  stripe_payment_status: null,
};

test("a published perk-only listing is rejected and is not sent to pending review", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response("Apply for this job Revenue Operations Manager", {
      status: 200,
      headers: { "content-type": "text/html" },
    })) as typeof fetch;
  const updates: Array<{ table: string; payload: Record<string, unknown>; statusFilter?: string }> = [];
  try {
  const out = await syncPublishedSourcedJobs(
    fakeSyncSb({
      candidate: {
        ...base,
        description_clean: `${desc} Every employee has €20,000 per year to spend on the best AI tools available.`,
        salary_text_raw: "€20,000",
        salary_amount_min: 20000,
        salary_amount_max: null,
        salary_currency: "EUR",
      },
      job: perkJob,
      updates,
    }) as never,
    {},
  );
  assert.equal(out.rejected, 1);
  assert.equal(out.held, 0);
  const jobUpdate = updates.find((update) => update.table === "jobs" && update.payload.status);
  assert.equal(jobUpdate?.payload.status, "rejected");
  assert.equal(jobUpdate?.statusFilter, "published");
  const candidateUpdate = updates.find((update) => update.table === "sourcing_sourced_job_candidates");
  assert.match(String(candidateUpdate?.payload.publish_notes), /salary_ai_budget/);
  } finally {
    globalThis.fetch = original;
  }
});

test("an unchanged perk reject stays rejected on the next refresh", async () => {
  const updates: Array<{ table: string; payload: Record<string, unknown> }> = [];
  const out = await syncPublishedSourcedJobs(
    fakeSyncSb({
      candidate: {
        ...base,
        publish_status: "skipped_not_eligible",
        publish_notes: "Rejected after freshness re-eval. salary_ai_budget",
        description_clean: `${desc} Every employee has €20,000 per year to spend on the best AI tools available.`,
        salary_present: false,
        salary_amount_min: null,
        salary_amount_max: null,
        salary_text_raw: null,
        salary_currency: null,
      },
      job: { ...perkJob, status: "rejected" },
      updates,
    }) as never,
    {},
  );
  assert.equal(out.updated, 0);
  assert.equal(out.rejected, 0);
  assert.equal(updates.some((update) => update.payload.status === "published"), false);
});

test("a perk reject requalifies when the employer later adds a real salary", async () => {
  const updates: Array<{ table: string; payload: Record<string, unknown>; statusFilter?: string }> = [];
  const out = await syncPublishedSourcedJobs(
    fakeSyncSb({
      candidate: {
        ...base,
        publish_status: "skipped_not_eligible",
        publish_notes: "Rejected after freshness re-eval. salary_ai_budget",
        description_clean: `${desc} Salary: €55,000 - €70,000 a year.`,
        salary_text_raw: "€55,000 - €70,000",
        salary_amount_min: 55000,
        salary_amount_max: 70000,
        salary_currency: "EUR",
        salary_present: true,
        apply_url: "mailto:jobs@example.com",
        sourcing_candidate_scores: { score_total: 90 },
        sourcing_candidate_decisions: { decision: "auto_publish_candidate" },
      },
      job: { ...perkJob, status: "rejected", apply_url: "mailto:jobs@example.com" },
      updates,
    }) as never,
    {},
  );
  assert.equal(out.updated, 1);
  const jobUpdate = updates.find((update) => update.table === "jobs" && update.payload.status === "published");
  assert.equal(jobUpdate?.statusFilter, "rejected");
});

test("an empty description after a source miss does not reject a published listing as a perk", async () => {
  const reasons = sourcedPublishBlockers(
    { ...base, description_clean: "", salary_present: true },
    90,
    "auto_publish_candidate",
  );
  assert.equal(reasons.includes("salary_ai_budget"), false);
  assert.equal(reasons.includes("salary_perk_not_base"), false);
});

test("a keep-list listing stays published even if a perk blocker is present", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response("Apply for this job Revenue Operations Manager", {
      status: 200,
      headers: { "content-type": "text/html" },
    })) as typeof fetch;
  const updates: Array<{ table: string; payload: Record<string, unknown> }> = [];
  try {
  const out = await syncPublishedSourcedJobs(
    fakeSyncSb({
      candidate: {
        ...base,
        published_job_id: "976c1a2f-074b-4417-be3f-2129b77be54a",
        description_clean: `${desc} Every employee has €20,000 per year to spend on the best AI tools available.`,
        salary_text_raw: "€20,000",
        salary_amount_min: 20000,
        salary_amount_max: null,
        salary_currency: "EUR",
      },
      job: { ...perkJob, id: "976c1a2f-074b-4417-be3f-2129b77be54a" },
      updates,
    }) as never,
    {},
  );
  assert.equal(out.rejected, 0);
  assert.equal(out.held, 0);
  assert.equal(updates.some((update) => update.payload.status === "rejected" || update.payload.status === "pending_review"), false);
  } finally {
    globalThis.fetch = original;
  }
});

test("an unchanged published payload skips content freshness and only records a verified sighting", async () => {
  const updates: Array<{ table: string; payload: Record<string, unknown>; statusFilter?: string }> = [];
  const out = await syncPublishedSourcedJobs(
    fakeSyncSb({
      candidate: {
        ...base,
        raw_job_id: "raw-1",
        payload_hash: "abc",
        external_job_id: "101",
        qualification_rules_id: currentQualificationRulesId(),
      },
      job: perkJob,
      updates,
    }) as never,
    {
      skipUnchangedPublished: true,
      verifiedExternalIds: ["101"],
    },
  );
  assert.equal(out.skippedUnchanged, 1);
  assert.equal(out.updated, 0);
  assert.equal(out.held, 0);
  assert.equal(
    updates.some((update) => update.payload.status === "pending_review" || update.payload.status === "rejected"),
    false,
  );
  assert.equal(updates.some((update) => update.table === "jobs" && update.payload.last_seen_at), true);
});

test("an empty qualification_rules_id does not skip freshness without a verified qualification", async () => {
  const updates: Array<{ table: string; payload: Record<string, unknown>; statusFilter?: string }> = [];
  const out = await syncPublishedSourcedJobs(
    fakeSyncSb({
      candidate: {
        ...base,
        raw_job_id: "raw-1",
        payload_hash: "abc",
        external_job_id: "101",
        qualification_rules_id: null,
      },
      job: perkJob,
      updates,
    }) as never,
    {
      skipUnchangedPublished: true,
      verifiedExternalIds: ["101"],
    },
  );
  assert.equal(out.skippedUnchanged, 0);
});

test("paid employer listings are skipped; sourced rows are not treated as paid", () => {
  assert.equal(isPaidEmployerJob({ origin: "employer", plan_price: 79, stripe_payment_status: "paid" }), true);
  assert.equal(isPaidEmployerJob({ origin: "ashby", plan_price: 0, stripe_payment_status: null }), false);
  assert.equal(isPaidEmployerJob({ origin: "greenhouse", plan_price: null, stripe_payment_status: null }), false);
  assert.equal(isPaidEmployerJob({ plan_price: null, stripe_payment_status: null }), false);
  assert.equal(isPaidEmployerJob({ plan_price: 0, stripe_payment_status: "founding" }), false);
});
