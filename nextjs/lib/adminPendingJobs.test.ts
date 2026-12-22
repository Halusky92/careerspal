import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { deleteWaitingJobs, publishWaitingJobs, waitingPublishDecision } from "./adminPendingJobs";

type JobRow = Record<string, unknown>;

function fakeSb(jobs: JobRow[]) {
  const updates: Array<{ id: string; payload: Record<string, unknown> }> = [];
  const deletedStatuses: string[] = [];
  const audits: unknown[] = [];
  return {
    updates,
    deletedStatuses,
    audits,
    from(table: string) {
      let op = "read";
      let payload: Record<string, unknown> = {};
      const filters: Record<string, unknown> = {};
      const q: {
        select: () => typeof q;
        eq: (column: string, value: unknown) => typeof q;
        update: (next: Record<string, unknown>) => typeof q;
        delete: () => typeof q;
        insert: (rows: unknown) => Promise<{ data: null; error: null }>;
        then: (onFulfilled: (value: { data: unknown; error: unknown }) => unknown) => Promise<unknown>;
      } = {
        select: () => q,
        eq: (column, value) => {
          filters[column] = value;
          return q;
        },
        update: (next) => {
          op = "update";
          payload = next;
          return q;
        },
        delete: () => {
          op = "delete";
          return q;
        },
        insert: async (rows) => {
          audits.push(rows);
          return { data: null, error: null };
        },
        then: (onFulfilled) => {
          if (table === "audit_logs") {
            return Promise.resolve({ data: null, error: null }).then(onFulfilled);
          }
          if (op === "update") {
            const id = String(filters.id || "");
            const status = filters.status;
            const job = jobs.find((row) => row.id === id && (!status || row.status === status));
            if (job) {
              Object.assign(job, payload);
              updates.push({ id, payload });
            }
            return Promise.resolve({ data: job || null, error: null }).then(onFulfilled);
          }
          if (op === "delete") {
            deletedStatuses.push(String(filters.status || ""));
            for (let i = jobs.length - 1; i >= 0; i -= 1) {
              if (!filters.status || jobs[i].status === filters.status) jobs.splice(i, 1);
            }
            return Promise.resolve({ data: null, error: null }).then(onFulfilled);
          }
          const rows = jobs.filter((row) => !filters.status || row.status === filters.status);
          return Promise.resolve({ data: rows, error: null }).then(onFulfilled);
        },
      };
      return q;
    },
  };
}

describe("waiting review publish rules", () => {
  it("lets a sourced waiting role publish without an employer payment", () => {
    assert.deepEqual(
      waitingPublishDecision({
        id: "src",
        title: "Revenue Operations Manager",
        category: "Operations",
        description: "Own the weekly revenue operations review.",
        origin: "ashby",
        apply_url: "https://jobs.ashbyhq.com/acme/abc",
        plan_price: null,
        stripe_payment_status: null,
      }),
      { ok: true },
    );
  });

  it("holds an unpaid employer listing", () => {
    const decision = waitingPublishDecision({
      id: "paid-missing",
      title: "Revenue Operations Manager",
      category: "Operations",
      description: "Own the weekly revenue operations review.",
      origin: "employer",
      plan_type: "Standard",
      plan_price: 79,
      stripe_payment_status: null,
    });
    assert.equal(decision.ok, false);
    if (!decision.ok) assert.equal(decision.error, "Payment not confirmed.");
  });

  it("holds an off-niche waiting role", () => {
    const decision = waitingPublishDecision({
      id: "off",
      title: "Account Executive",
      category: "Sales",
      description: "Sell the product.",
      origin: "ashby",
    });
    assert.equal(decision.ok, false);
  });
});

describe("waiting review bulk actions", () => {
  it("publishes waiting roles and leaves live roles alone", async () => {
    const jobs: JobRow[] = [
      {
        id: "wait-1",
        status: "pending_review",
        title: "Revenue Operations Manager",
        category: "Operations",
        description: "Own the weekly revenue operations review.",
        origin: "greenhouse",
        apply_url: "https://boards.greenhouse.io/acme/jobs/1",
      },
      {
        id: "live-1",
        status: "published",
        title: "Sales Operations Manager",
        category: "Operations",
        description: "Own sales operations.",
        origin: "ashby",
      },
    ];
    const sb = fakeSb(jobs);
    const result = await publishWaitingJobs(sb as never, "admin-1");
    assert.equal(result.scanned, 1);
    assert.equal(result.published, 1);
    assert.equal(result.held, 0);
    assert.equal(jobs[0].status, "published");
    assert.equal(jobs[1].status, "published");
    assert.equal(sb.updates.length, 1);
    assert.equal(sb.updates[0].id, "wait-1");
  });

  it("deletes only waiting roles", async () => {
    const jobs: JobRow[] = [
      { id: "wait-1", status: "pending_review", title: "Revenue Operations Manager" },
      { id: "live-1", status: "published", title: "Sales Operations Manager" },
    ];
    const sb = fakeSb(jobs);
    const result = await deleteWaitingJobs(sb as never, "admin-1");
    assert.equal(result.deleted, 1);
    assert.deepEqual(
      jobs.map((job) => job.id),
      ["live-1"],
    );
    assert.deepEqual(sb.deletedStatuses, ["pending_review"]);
  });
});

describe("admin desk bulk buttons", () => {
  it("adds confirmed publish-all and delete-all on the To confirm list", () => {
    const desk = readFileSync(new URL("../components/AdminDashboard.tsx", import.meta.url), "utf8");
    assert.match(desk, /Publish all/);
    assert.match(desk, /Delete all/);
    assert.match(desk, /confirm\(`Publish all \$\{count\} waiting roles to the board\?`\)/);
    assert.match(desk, /confirm\(`Delete all \$\{count\} waiting roles permanently\?`\)/);
    assert.match(desk, /\/api\/admin\/jobs\/pending/);
    assert.match(desk, /title="Publish"/);
    assert.match(desk, /title="Delete"/);
    const gate = readFileSync(new URL("./sourcing/pipeline/discoveryPublishGate.ts", import.meta.url), "utf8");
    assert.match(gate, /waitingOnClearedHybridMarket/);
  });
});
