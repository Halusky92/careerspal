import assert from "node:assert/strict";
import test from "node:test";
import { screenListingForBoard } from "./autoReviewListing";
import { paidEmployerPostEligible, publishPaidEmployerListingAfterPayment } from "./paidEmployerPublish";

type JobRow = Record<string, unknown>;

const passingListing = {
  title: "Revenue Operations Manager",
  description:
    "Own revenue operations workflows, Salesforce process design, forecasting, and the weekly pipeline review for the go-to-market team. ".repeat(
      4,
    ),
  salary: "$120k-$150k",
  apply_url: "https://company.example/jobs/revops",
  location: "Remote",
  remote_policy: "Remote (Global)",
  category: "Operations",
  companies: { name: "Acme" },
};

function fakeSb(jobs: JobRow[]) {
  const audits: Array<Record<string, unknown>> = [];
  return {
    audits,
    jobs,
    from(table: string) {
      let op = "read";
      let payload: Record<string, unknown> = {};
      const filters: Record<string, unknown> = {};
      const q: {
        select: () => typeof q;
        eq: (column: string, value: unknown) => typeof q;
        in: (column: string, values: unknown[]) => typeof q;
        update: (next: Record<string, unknown>) => typeof q;
        insert: (rows: unknown) => Promise<{ data: null; error: null }>;
        maybeSingle: () => Promise<{ data: unknown; error: null }>;
        single: () => Promise<{ data: unknown; error: null }>;
        then: (onFulfilled: (value: { data: unknown; error: null }) => unknown) => Promise<unknown>;
      } = {
        select: () => q,
        eq: (column, value) => {
          filters[column] = value;
          return q;
        },
        in: (column, values) => {
          filters[column] = values;
          return q;
        },
        update: (next) => {
          op = "update";
          payload = next;
          return q;
        },
        insert: async (rows) => {
          audits.push(rows as Record<string, unknown>);
          return { data: null, error: null };
        },
        maybeSingle: async () => {
          if (table === "audit_logs") return { data: null, error: null };
          const job = jobs.find((row) => row.id === filters.id) || null;
          const statusOk =
            !filters.status ||
            (Array.isArray(filters.status) ? filters.status.includes(job?.status) : job?.status === filters.status);
          if (op === "update" && job && statusOk) {
            Object.assign(job, payload);
            return { data: job, error: null };
          }
          return { data: job, error: null };
        },
        single: async () => {
          const job = jobs.find((row) => row.id === filters.id) || null;
          return { data: job, error: null };
        },
        then: (onFulfilled) => {
          if (table === "audit_logs") return Promise.resolve({ data: null, error: null }).then(onFulfilled);
          if (op === "update") {
            const job = jobs.find((row) => {
              if (row.id !== filters.id) return false;
              if (!filters.status) return true;
              return Array.isArray(filters.status) ? filters.status.includes(row.status) : row.status === filters.status;
            });
            if (job) Object.assign(job, payload);
            return Promise.resolve({ data: job || null, error: null }).then(onFulfilled);
          }
          const rows = jobs.filter((row) => !filters.id || row.id === filters.id);
          return Promise.resolve({ data: rows, error: null }).then(onFulfilled);
        },
      };
      return q;
    },
  };
}

test("a paid employer listing that passes the existing gate publishes", async () => {
  const screen = await screenListingForBoard(
    {
      title: String(passingListing.title),
      description: String(passingListing.description),
      salary: String(passingListing.salary),
      applyUrl: String(passingListing.apply_url),
      company: "Acme",
      location: String(passingListing.location),
      remotePolicy: String(passingListing.remote_policy),
      category: String(passingListing.category),
    },
    { skipAi: true },
  );
  assert.equal(screen.decision, "publish");

  const sb = fakeSb([
    {
      id: "paid-1",
      status: "draft",
      origin: "employer",
      stripe_payment_status: "paid",
      plan_price: 79,
      plan_type: "Standard",
      created_by: "employer-1",
      published_at: null,
      ...passingListing,
    },
  ]);
  const result = await publishPaidEmployerListingAfterPayment(sb as never, "paid-1", { skipAi: true });
  assert.equal(result.status, "published");
  assert.equal(sb.jobs[0]?.status, "published");
  assert.equal(
    sb.audits.some((row) => row.action === "status_updated"),
    true,
  );
});

test("a paid employer listing that fails the existing gate returns to the employer and records the reason", async () => {
  const sb = fakeSb([
    {
      id: "paid-2",
      status: "draft",
      origin: "employer",
      stripe_payment_status: "paid",
      plan_price: 79,
      plan_type: "Standard",
      created_by: "employer-1",
      published_at: null,
      title: "Revenue Operations Manager",
      description: passingListing.description,
      salary: "competitive",
      apply_url: "https://company.example/jobs/revops",
      location: "Remote",
      remote_policy: "Remote (Global)",
      category: "Operations",
      companies: { name: "Acme" },
    },
  ]);
  const result = await publishPaidEmployerListingAfterPayment(sb as never, "paid-2", { skipAi: true });
  assert.equal(result.status, "draft");
  assert.equal(sb.jobs[0]?.status, "draft");
  assert.ok(result.reasons.length > 0);
  const held = sb.audits.find((row) => row.action === "paid_listing_returned");
  assert.ok(held);
  assert.deepEqual((held?.metadata as { reasons?: string[] } | undefined)?.reasons, result.reasons);
});

test("payment alone does not publish a listing that fails the gate", async () => {
  const sb = fakeSb([
    {
      id: "paid-3",
      status: "draft",
      origin: "employer",
      stripe_payment_status: "unpaid",
      plan_price: 79,
      plan_type: "Standard",
      created_by: "employer-1",
      published_at: null,
      ...passingListing,
    },
  ]);
  const unpaid = await publishPaidEmployerListingAfterPayment(sb as never, "paid-3", { skipAi: true });
  assert.equal(unpaid.status, "draft");
  assert.equal(sb.jobs[0]?.status, "draft");

  sb.jobs[0]!.stripe_payment_status = "paid";
  sb.jobs[0]!.salary = "competitive";
  const failed = await publishPaidEmployerListingAfterPayment(sb as never, "paid-3", { skipAi: true });
  assert.equal(failed.status, "draft");
  assert.equal(sb.jobs[0]?.status, "draft");
  assert.ok(failed.reasons.some((reason) => /salary|USD|range/i.test(reason)));
});

test("a sourced pending listing is not published by the paid employer path", async () => {
  const sourced = {
    id: "sourced-1",
    status: "pending_review",
    origin: "ashby",
    stripe_payment_status: "paid",
    plan_price: 79,
    plan_type: "Standard",
    created_by: null,
    published_at: "2026-12-22T22:23:59.337Z",
    ...passingListing,
    apply_url: "https://jobs.ashbyhq.com/acme/abc",
  };
  assert.deepEqual(paidEmployerPostEligible(sourced), { ok: false, reason: "Sourced listing stays in review." });
  const sb = fakeSb([sourced, { id: "other-sourced", status: "pending_review", origin: "lever" }]);
  const result = await publishPaidEmployerListingAfterPayment(sb as never, "sourced-1", { skipAi: true });
  assert.equal(result.status, "pending_review");
  assert.equal(sb.jobs[0]?.status, "pending_review");
  assert.equal(sb.jobs[1]?.status, "pending_review");
  assert.equal(
    sb.audits.some((row) => row.action === "paid_listing_returned"),
    false,
  );
});
