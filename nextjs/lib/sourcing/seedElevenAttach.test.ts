import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  IDENTIFIED_PROBLEM_BOARDS,
  attachIdentifiedProblemBoards,
  identifiedBoardAttachBlocked,
  planIdentifiedBoardAttaches,
} from "./identifiedBoardAttach";

const companies = [
  { id: "co-array", name: "Array", slug: "array" },
  { id: "co-betterup", name: "BetterUp", slug: "betterup" },
  { id: "co-chipping", name: "Express Chipping Inc", slug: "chipping-concrete" },
  { id: "co-monday", name: "Monday.com", slug: "monday-com" },
  { id: "co-notion", name: "Notion", slug: "notion" },
  { id: "co-outreach", name: "Outreach", slug: "outreach" },
  { id: "co-pomelo", name: "Pomelo Care", slug: "pomelo-care" },
  { id: "co-stripe", name: "Stripe", slug: "stripe" },
  { id: "co-temporal", name: "Temporal Technologies", slug: "temporal" },
  { id: "co-vesta", name: "Vesta Innovations Inc.", slug: "vesta" },
  { id: "co-webflow", name: "Webflow", slug: "webflow" },
  { id: "co-remotecom", name: "Remotecom", slug: "remotecom" },
  { id: "co-notionwave", name: "NotionWave", slug: "notionwave" },
  { id: "co-rithum-li", name: "Rithum LinkedIn Board", slug: "rithum-linkedin-board" },
];

const sources = [
  { id: "src-array", display_name: "Array", ats_identifier: "array", company_id: null, enabled: true },
  { id: "src-betterup", display_name: "betterup", ats_identifier: "betterup", company_id: null, enabled: true },
  { id: "src-chipping", display_name: "chipping-concrete", ats_identifier: "chipping-concrete", company_id: null, enabled: true },
  { id: "src-monday", display_name: "monday.com", ats_identifier: "monday.com", company_id: null, enabled: true },
  { id: "src-notion", display_name: null, ats_identifier: "notion", company_id: null, enabled: true },
  { id: "src-outreach", display_name: "Outreach", ats_identifier: "outreach", company_id: null, enabled: true },
  { id: "src-pomelo", display_name: "pomelo-care", ats_identifier: "pomelo-care", company_id: null, enabled: true },
  { id: "src-stripe", display_name: null, ats_identifier: "stripe", company_id: null, enabled: true },
  { id: "src-temporal", display_name: "Temporal", ats_identifier: "temporal", company_id: null, enabled: true },
  { id: "src-vesta", display_name: "vesta", ats_identifier: "vesta", company_id: null, enabled: true },
  { id: "src-webflow", display_name: "webflow", ats_identifier: null, company_id: null, enabled: true },
  { id: "src-remotecom", display_name: null, ats_identifier: "remotecom", company_id: null, enabled: false },
  { id: "src-benchling", display_name: "Benchling", ats_identifier: "benchling", company_id: null, enabled: false },
];

type Query = {
  table: string;
  action: string;
  payload?: unknown;
  filters: Array<{ op: string; col: string; val: unknown }>;
};

function mockClient(answer: (query: Query, calls: Query[]) => { data: unknown; error: unknown }) {
  const calls: Query[] = [];
  function from(table: string) {
    const query: Query = { table, action: "select", filters: [] };
    const chain: Record<string, unknown> = {
      select() {
        return chain;
      },
      eq(col: string, val: unknown) {
        query.filters.push({ op: "eq", col, val });
        return chain;
      },
      is(col: string, val: unknown) {
        query.filters.push({ op: "is", col, val });
        return chain;
      },
      in(col: string, val: unknown) {
        query.filters.push({ op: "in", col, val });
        return chain;
      },
      update(payload: unknown) {
        query.action = "update";
        query.payload = payload;
        return chain;
      },
      insert() {
        query.action = "insert";
        return chain;
      },
      maybeSingle() {
        calls.push({ ...query, filters: [...query.filters] });
        return Promise.resolve(answer(query, calls));
      },
      then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
        calls.push({ ...query, filters: [...query.filters] });
        return Promise.resolve(answer(query, calls)).then(resolve, reject);
      },
    };
    return chain;
  }
  return { from, calls };
}

function liveAnswer(query: Query) {
  if (query.table === "sourcing_sources" && query.action === "select") {
    const inFilter = query.filters.find((filter) => filter.op === "in" && filter.col === "ats_identifier");
    if (inFilter) {
      const ids = new Set((inFilter.val as string[]) || []);
      return { data: sources.filter((row) => row.ats_identifier && ids.has(row.ats_identifier)), error: null };
    }
    return {
      data: sources.filter((row) => row.ats_identifier == null && row.display_name === "webflow"),
      error: null,
    };
  }
  if (query.table === "companies" && query.action === "select") {
    const name = query.filters.find((filter) => filter.col === "name")?.val;
    const slug = query.filters.find((filter) => filter.col === "slug")?.val;
    const id = query.filters.find((filter) => filter.col === "id")?.val;
    const row =
      companies.find((company) => (name ? company.name === name : false)) ||
      companies.find((company) => (slug ? company.slug === slug : false)) ||
      companies.find((company) => (id ? company.id === id : false)) ||
      null;
    return { data: row, error: null };
  }
  return { data: null, error: null };
}

test("the narrow path plans only the 11 identified boards", () => {
  const plans = planIdentifiedBoardAttaches(sources, companies);
  assert.equal(IDENTIFIED_PROBLEM_BOARDS.length, 11);
  assert.equal(plans.length, 11);
  assert.equal(identifiedBoardAttachBlocked(plans).length, 0);
  assert.deepEqual(
    plans.map((plan) => [plan.board, plan.currentCompanyId, plan.attachCompanyName, plan.fieldsThatWouldChange, plan.enabled]),
    [
      ["array", null, "Array", ["sourcing_sources.company_id"], true],
      ["betterup", null, "BetterUp", ["sourcing_sources.company_id"], true],
      ["chipping-concrete", null, "Express Chipping Inc", ["sourcing_sources.company_id"], true],
      ["monday.com", null, "Monday.com", ["sourcing_sources.company_id"], true],
      ["notion", null, "Notion", ["sourcing_sources.company_id"], true],
      ["outreach", null, "Outreach", ["sourcing_sources.company_id"], true],
      ["pomelo-care", null, "Pomelo Care", ["sourcing_sources.company_id"], true],
      ["stripe", null, "Stripe", ["sourcing_sources.company_id"], true],
      ["temporal", null, "Temporal Technologies", ["sourcing_sources.company_id"], true],
      ["vesta", null, "Vesta Innovations Inc.", ["sourcing_sources.company_id"], true],
      ["webflow", null, "Webflow", ["sourcing_sources.company_id"], true],
    ],
  );
  assert.equal(plans.some((plan) => plan.board === "remotecom"), false);
  assert.equal(plans.find((plan) => plan.board === "notion")?.attachCompanyId, "co-notion");
  assert.equal(plans.find((plan) => plan.board === "monday.com")?.attachCompanyName, "Monday.com");
  assert.equal(plans.find((plan) => plan.board === "temporal")?.attachCompanyName, "Temporal Technologies");
});

test("a missing company match is blocked and does not plan an insert", () => {
  const plans = planIdentifiedBoardAttaches(
    sources,
    companies.filter((company) => company.slug !== "monday-com"),
  );
  const monday = plans.find((plan) => plan.board === "monday.com");
  assert.equal(monday?.wouldInsertCompany, true);
  assert.equal(monday?.attachCompanyId, null);
  assert.match(monday?.blockedReason || "", /insert is not allowed/);
  assert.equal(identifiedBoardAttachBlocked(plans).length, 1);
});

test("dry-run attach writes nothing", async () => {
  const client = mockClient((query) => liveAnswer(query));
  const result = await attachIdentifiedProblemBoards(client as never);
  assert.equal(result.dryRun, true);
  assert.equal(result.attached, 0);
  assert.equal(client.calls.filter((call) => call.action === "update" || call.action === "insert").length, 0);
  assert.equal(result.plans.length, 11);
});

test("apply updates only company_id on the 11 boards", async () => {
  const client = mockClient((query) => liveAnswer(query));
  const result = await attachIdentifiedProblemBoards(client as never, { dryRun: false });
  const updates = client.calls.filter((call) => call.action === "update");
  assert.equal(result.dryRun, false);
  assert.equal(result.attached, 11);
  assert.equal(updates.length, 11);
  assert.equal(client.calls.filter((call) => call.action === "insert").length, 0);
  for (const update of updates) {
    assert.deepEqual(update.payload, { company_id: (update.payload as { company_id: string }).company_id });
    assert.equal(Object.keys(update.payload as object).join(","), "company_id");
    assert.equal(update.filters.some((filter) => filter.col === "id" && String(filter.val).startsWith("src-remote")), false);
  }
});

test("the nightly pipeline and seed ingest do not call the 11-board attach path", () => {
  const pipeline = readFileSync(path.join(process.cwd(), "lib/sourcing/runGreenhousePipeline.ts"), "utf8");
  const seed = readFileSync(path.join(process.cwd(), "lib/sourcing/seedBoards.ts"), "utf8");
  const ingest = readFileSync(path.join(process.cwd(), "../.github/workflows/careerspal-seed-ingest.yml"), "utf8");
  assert.doesNotMatch(pipeline, /attachIdentifiedProblemBoards|identifiedBoardAttach/);
  assert.doesNotMatch(seed, /attachIdentifiedProblemBoards|identifiedBoardAttach/);
  assert.doesNotMatch(ingest, /attach-identified-boards|attachIdentifiedProblemBoards/);
});
