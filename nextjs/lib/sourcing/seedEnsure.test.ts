import assert from "node:assert/strict";
import test from "node:test";
import { SOURCING_SEED_BOARDS, attachExistingCompaniesToUnlinkedSources, ensureSeedSourcingBoards, seedCompanySlug } from "./seedBoards";
import { seedBoardUrl } from "./pipeline/seedSlice";

const CHECKR = SOURCING_SEED_BOARDS[0];
const ENGINE = SOURCING_SEED_BOARDS.find((board) => board.atsIdentifier === "engine");

const CLOUDFLARE_522 = {
  type: "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-522/",
  title: "Error 522: Connection timed out",
  status: 522,
  detail: "The origin web server did not respond to Cloudflare.",
};

type Query = {
  table: string;
  action: string;
  filters: Array<{ op: string; col: string; val: unknown }>;
};

type Answer = { data: unknown; error: unknown; status?: number; statusText?: string };

function storedCheckr() {
  return {
    id: "src-checkr",
    enabled: true,
    validation_state: "allowed",
    source_type: "greenhouse",
    ats_identifier: "checkr",
    company_id: "co-checkr",
    display_name: "Checkr",
    normalized_url: seedBoardUrl(CHECKR.baseUrl),
  };
}

function mockClient(answer: (query: Query, calls: Query[]) => Answer) {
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
      ilike(col: string, val: unknown) {
        query.filters.push({ op: "ilike", col, val });
        return chain;
      },
      neq(col: string, val: unknown) {
        query.filters.push({ op: "neq", col, val });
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
      order() {
        return chain;
      },
      limit() {
        return chain;
      },
      upsert() {
        query.action = "upsert";
        return chain;
      },
      insert() {
        query.action = "insert";
        return chain;
      },
      update() {
        query.action = "update";
        return chain;
      },
      maybeSingle() {
        query.action = query.action === "select" ? "maybeSingle" : query.action;
        return Promise.resolve(answer(query, calls));
      },
      single() {
        return Promise.resolve(answer(query, calls));
      },
      then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
        const result = answer(query, calls);
        const data =
          query.table === "sourcing_sources" && result.data && !Array.isArray(result.data) && !result.error
            ? [result.data]
            : result.data;
        return Promise.resolve({ ...result, data }).then(resolve, reject);
      },
    };
    return chain;
  }
  return { from, calls };
}

test("a Cloudflare 522 source read is not treated as a missing Checkr board", async () => {
  const client = mockClient((query, calls) => {
    calls.push(query);
    return { data: null, error: CLOUDFLARE_522, status: 522, statusText: "Connection timed out" };
  });
  await assert.rejects(
    () => ensureSeedSourcingBoards(client as never, { identifiers: ["checkr"], retryDelayMs: 0 }),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /Unable to read Checkr source/);
      assert.match(error.message, /Error 522: Connection timed out/);
      assert.doesNotMatch(error.message, /Unable to insert Checkr: unknown/);
      return true;
    },
  );
  assert.equal(client.calls.filter((call) => call.action === "insert").length, 0);
});

test("a stored Checkr board is left unchanged after a transient source-read timeout", async () => {
  let sourceReads = 0;
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) {
      sourceReads += 1;
      if (sourceReads === 1) {
        return { data: null, error: CLOUDFLARE_522, status: 522, statusText: "Connection timed out" };
      }
      return { data: storedCheckr(), error: null, status: 200 };
    }
    if (query.table === "companies" && query.action === "maybeSingle") {
      return { data: { id: "co-checkr", name: "Checkr", website: "https://www.checkr.com", logo_url: "logo" }, error: null };
    }
    return { data: { id: "unexpected" }, error: null };
  });
  const result = await ensureSeedSourcingBoards(client as never, { identifiers: ["checkr"], retryDelayMs: 0 });
  assert.deepEqual(result, [{ name: "Checkr", action: "unchanged", id: "src-checkr" }]);
  assert.equal(client.calls.filter((call) => call.action === "insert").length, 0);
});

test("an insert timeout recovers the board when the row is already stored", async () => {
  let inserted = false;
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) {
      return { data: inserted ? storedCheckr() : null, error: null };
    }
    if (query.table === "companies" && query.action === "maybeSingle") {
      return { data: { id: "co-checkr", name: "Checkr", website: "https://www.checkr.com", logo_url: "logo" }, error: null };
    }
    if (query.table === "sourcing_sources" && query.action === "insert") {
      inserted = true;
      return { data: null, error: CLOUDFLARE_522, status: 522, statusText: "Connection timed out" };
    }
    return { data: { id: "unexpected" }, error: null };
  });
  const result = await ensureSeedSourcingBoards(client as never, { identifiers: ["checkr"], retryDelayMs: 0 });
  assert.equal(result[0]?.id, "src-checkr");
  assert.equal(result[0]?.action, "unchanged");
});

test("a targeted seed ensure writes only the requested boards", async () => {
  assert.ok(ENGINE);
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) {
      const identifier = query.filters.find((filter) => filter.col === "ats_identifier")?.val;
      if (identifier === "engine") {
        return {
          data: {
            id: "src-engine",
            enabled: true,
            validation_state: "allowed",
            source_type: "greenhouse",
            ats_identifier: "engine",
            company_id: "co-engine",
            display_name: "Engine",
          },
          error: null,
        };
      }
      return { data: null, error: null };
    }
    if (query.table === "companies") {
      return { data: { id: "co-engine", name: "Engine", website: "https://engine.com", logo_url: "logo" }, error: null };
    }
    return { data: { id: "src-new" }, error: null };
  });
  const result = await ensureSeedSourcingBoards(client as never, {
    identifiers: ["engine", "liaisoninternational", "comfrt", "idt", "rithum", "cfsenergy", "taskrabbit"],
    retryDelayMs: 0,
  });
  assert.equal(result.length, 7);
  assert.equal(result[0]?.name, "Engine");
  assert.ok(client.calls.every((call) => call.filters.every((filter) => filter.val !== "checkr")));
});

const MONDAY = SOURCING_SEED_BOARDS.find((board) => board.atsIdentifier === "monday.com");
const TEMPORAL = SOURCING_SEED_BOARDS.find((board) => board.atsIdentifier === "temporal");
const LIAISON = SOURCING_SEED_BOARDS.find((board) => board.atsIdentifier === "liaisoninternational");
const RITHUM = SOURCING_SEED_BOARDS.find((board) => board.atsIdentifier === "rithum");
const IDT = SOURCING_SEED_BOARDS.find((board) => board.atsIdentifier === "idt");

function companyFilter(query: Query, col: string) {
  return query.filters.find((filter) => filter.col === col)?.val;
}

test("monday.com attaches the existing Monday.com row by slug and does not rename it", async () => {
  assert.ok(MONDAY);
  const writes: Array<{ table: string; action: string; payload?: unknown }> = [];
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) {
      return {
        data: {
          id: "src-monday",
          enabled: true,
          validation_state: "allowed",
          source_type: "ashby",
          ats_identifier: "monday.com",
          company_id: null,
          display_name: "monday.com",
        },
        error: null,
      };
    }
    if (query.table === "companies" && query.action === "maybeSingle") {
      if (companyFilter(query, "name") === "monday.com") return { data: null, error: null };
      if (companyFilter(query, "slug") === "monday-com") {
        return { data: { id: "co-monday", name: "Monday.com", slug: "monday-com", website: "https://monday.com", logo_url: "logo" }, error: null };
      }
      return { data: null, error: null };
    }
    if (query.action === "upsert" || query.action === "insert" || (query.table === "companies" && query.action === "update")) {
      writes.push({ table: query.table, action: query.action });
      return { data: { id: "created" }, error: null };
    }
    if (query.table === "sourcing_sources" && query.action === "update") {
      writes.push({ table: query.table, action: query.action });
      return { data: null, error: null };
    }
    return { data: { id: "unexpected" }, error: null };
  });
  const result = await ensureSeedSourcingBoards(client as never, { identifiers: ["monday.com"], retryDelayMs: 0 });
  assert.equal(result[0]?.action, "updated");
  assert.equal(writes.filter((write) => write.table === "companies").length, 0);
  assert.equal(client.calls.filter((call) => call.action === "upsert").length, 0);
  const sourceUpdate = client.calls.find((call) => call.table === "sourcing_sources" && call.action === "update");
  assert.ok(sourceUpdate);
});

test("Temporal attaches Temporal Technologies by slug and does not insert a second company", async () => {
  assert.ok(TEMPORAL);
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) {
      return {
        data: {
          id: "src-temporal",
          enabled: true,
          validation_state: "allowed",
          source_type: "ashby",
          ats_identifier: "temporal",
          company_id: null,
          display_name: "Temporal",
        },
        error: null,
      };
    }
    if (query.table === "companies" && query.action === "maybeSingle") {
      if (companyFilter(query, "name") === "Temporal" || companyFilter(query, "name") === "temporal") return { data: null, error: null };
      if (companyFilter(query, "slug") === "temporal") {
        return {
          data: { id: "co-temporal", name: "Temporal Technologies", slug: "temporal", website: "https://temporal.io", logo_url: "logo" },
          error: null,
        };
      }
      return { data: null, error: null };
    }
    if (query.table === "companies" && (query.action === "upsert" || query.action === "update")) {
      return { data: { id: "created-temporal" }, error: null };
    }
    if (query.table === "sourcing_sources" && query.action === "update") return { data: null, error: null };
    return { data: { id: "unexpected" }, error: null };
  });
  const result = await ensureSeedSourcingBoards(client as never, { identifiers: ["temporal"], retryDelayMs: 0 });
  assert.equal(result[0]?.id, "src-temporal");
  assert.equal(client.calls.filter((call) => call.action === "upsert").length, 0);
  assert.equal(client.calls.filter((call) => call.table === "companies" && call.action === "update").length, 0);
});

test("an occupied slug is attached and a new company is not inserted", async () => {
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) {
      return {
        data: {
          id: "src-monday",
          enabled: true,
          validation_state: "allowed",
          source_type: "ashby",
          ats_identifier: "monday.com",
          company_id: null,
          display_name: "monday.com",
        },
        error: null,
      };
    }
    if (query.table === "companies" && query.action === "maybeSingle") {
      if (companyFilter(query, "slug") === "monday-com") {
        return { data: { id: "co-monday", name: "Monday.com", slug: "monday-com", website: "https://monday.com", logo_url: "logo" }, error: null };
      }
      return { data: null, error: null };
    }
    if (query.action === "upsert") {
      return {
        data: null,
        error: { message: 'duplicate key value violates unique constraint "companies_slug_key"', details: "Key (slug)=(monday-com) already exists." },
        status: 409,
      };
    }
    if (query.table === "sourcing_sources" && query.action === "update") return { data: null, error: null };
    return { data: { id: "unexpected" }, error: null };
  });
  await ensureSeedSourcingBoards(client as never, { identifiers: ["monday.com"], retryDelayMs: 0 });
  assert.equal(client.calls.filter((call) => call.action === "upsert").length, 0);
});

test("seed does not re-enable a board whose latest run confirmed a dead ATS", async () => {
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) {
      return {
        data: {
          id: "src-dead",
          enabled: false,
          validation_state: "allowed",
          source_type: "greenhouse",
          ats_identifier: "checkr",
          company_id: "co-checkr",
          display_name: "Checkr",
        },
        error: null,
      };
    }
    if (query.table === "sourcing_source_runs" && query.action === "maybeSingle") {
      return { data: { status: "failed", error_summary: "Greenhouse list failed (404)" }, error: null };
    }
    if (query.table === "companies" && query.action === "maybeSingle") {
      return { data: { id: "co-checkr", name: "Checkr", website: "https://www.checkr.com", logo_url: "logo" }, error: null };
    }
    return { data: { id: "unexpected" }, error: null };
  });
  const result = await ensureSeedSourcingBoards(client as never, { identifiers: ["checkr"], retryDelayMs: 0 });
  assert.deepEqual(result, [{ name: "Checkr", action: "unchanged", id: "src-dead" }]);
  assert.equal(client.calls.filter((call) => call.action === "update").length, 0);
});

test("Liaison keeps the linked Liaison International company and does not create Liaison", async () => {
  assert.ok(LIAISON);
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) {
      return {
        data: {
          id: "src-liaison",
          enabled: false,
          validation_state: "allowed",
          source_type: "greenhouse",
          ats_identifier: "liaisoninternational",
          company_id: "co-liaison-international",
          display_name: "Liaison International",
        },
        error: null,
      };
    }
    if (query.table === "companies" && query.action === "maybeSingle") {
      if (companyFilter(query, "id") === "co-liaison-international") {
        return {
          data: { id: "co-liaison-international", name: "Liaison International", slug: "liaison-international", website: "https://www.liaisonedu.com", logo_url: "logo" },
          error: null,
        };
      }
      return { data: null, error: null };
    }
    if (query.table === "companies" && (query.action === "upsert" || query.action === "update")) {
      return { data: { id: "created-liaison" }, error: null };
    }
    if (query.table === "sourcing_sources" && query.action === "update") return { data: null, error: null };
    return { data: { id: "unexpected" }, error: null };
  });
  const result = await ensureSeedSourcingBoards(client as never, { identifiers: ["liaisoninternational"], retryDelayMs: 0 });
  assert.equal(result[0]?.action, "updated");
  assert.equal(client.calls.filter((call) => call.action === "upsert").length, 0);
  assert.equal(
    client.calls.filter((call) => call.table === "companies" && call.filters.some((filter) => filter.col === "name" && filter.val === "Liaison")).length,
    0,
  );
});

test("Rithum does not attach to Rithum LinkedIn Board", async () => {
  assert.ok(RITHUM);
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) return { data: null, error: null };
    if (query.table === "companies" && query.action === "maybeSingle") {
      if (companyFilter(query, "name") === "Rithum LinkedIn Board" || companyFilter(query, "slug") === "rithum-linkedin-board") {
        return { data: { id: "co-rithum-li", name: "Rithum LinkedIn Board", slug: "rithum-linkedin-board" }, error: null };
      }
      return { data: null, error: null };
    }
    if (query.table === "companies" && query.action === "upsert") {
      return { data: { id: "co-rithum" }, error: null };
    }
    if (query.table === "sourcing_sources" && query.action === "insert") {
      return { data: { id: "src-rithum" }, error: null };
    }
    return { data: { id: "unexpected" }, error: null };
  });
  const result = await ensureSeedSourcingBoards(client as never, { identifiers: ["rithum"], retryDelayMs: 0 });
  assert.equal(result[0]?.action, "inserted");
  const upsert = client.calls.find((call) => call.action === "upsert");
  assert.ok(upsert);
  assert.equal(client.calls.filter((call) => call.filters.some((filter) => filter.val === "co-rithum-li")).length, 0);
});

test("IDT inserts a new company when neither the name nor the slug is taken", async () => {
  assert.ok(IDT);
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) return { data: null, error: null };
    if (query.table === "companies" && query.action === "maybeSingle") return { data: null, error: null };
    if (query.table === "companies" && query.action === "upsert") return { data: { id: "co-idt" }, error: null };
    if (query.table === "sourcing_sources" && query.action === "insert") return { data: { id: "src-idt" }, error: null };
    return { data: { id: "unexpected" }, error: null };
  });
  const result = await ensureSeedSourcingBoards(client as never, { identifiers: ["idt"], retryDelayMs: 0 });
  assert.equal(result[0]?.action, "inserted");
  assert.equal(client.calls.filter((call) => call.action === "upsert").length, 1);
});

test("company slugs follow the database slugify rule", () => {
  assert.equal(seedCompanySlug("monday.com"), "monday-com");
  assert.equal(seedCompanySlug("Monday.com"), "monday-com");
  assert.equal(seedCompanySlug("Temporal"), "temporal");
  assert.equal(seedCompanySlug("betterup"), "betterup");
  assert.equal(seedCompanySlug("Pomelo Care"), "pomelo-care");
  assert.equal(seedCompanySlug("chipping-concrete"), "chipping-concrete");
  assert.equal(seedCompanySlug("Rithum LinkedIn Board"), "rithum-linkedin-board");
});

test("unlinked sources attach existing companies by name or slug and never insert", async () => {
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
    { id: "co-rithum-li", name: "Rithum LinkedIn Board", slug: "rithum-linkedin-board" },
    { id: "co-notionwave", name: "NotionWave", slug: "notionwave" },
  ];
  const sources = [
    { id: "src-array", display_name: "Array", ats_identifier: "array", company_id: null },
    { id: "src-betterup", display_name: "betterup", ats_identifier: "betterup", company_id: null },
    { id: "src-chipping", display_name: "chipping-concrete", ats_identifier: "chipping-concrete", company_id: null },
    { id: "src-monday", display_name: "monday.com", ats_identifier: "monday.com", company_id: null },
    { id: "src-notion", display_name: null, ats_identifier: "notion", company_id: null },
    { id: "src-outreach", display_name: "Outreach", ats_identifier: "outreach", company_id: null },
    { id: "src-pomelo", display_name: "pomelo-care", ats_identifier: "pomelo-care", company_id: null },
    { id: "src-stripe", display_name: null, ats_identifier: "stripe", company_id: null },
    { id: "src-temporal", display_name: "Temporal", ats_identifier: "temporal", company_id: null },
    { id: "src-vesta", display_name: "vesta", ats_identifier: "vesta", company_id: null },
    { id: "src-webflow", display_name: "webflow", ats_identifier: null, company_id: null },
    { id: "src-remotecom", display_name: null, ats_identifier: "remotecom", company_id: null },
    { id: "src-orphan", display_name: "Benchling", ats_identifier: "benchling", company_id: null },
  ];
  const attached = new Map<string, string>();
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && query.filters.some((filter) => filter.op === "is" && filter.col === "company_id" && filter.val === null) && query.action !== "update") {
      return { data: sources, error: null };
    }
    if (query.table === "companies" && query.action === "maybeSingle") {
      const name = companyFilter(query, "name");
      const slug = companyFilter(query, "slug");
      const match = companies.find((company) => (name && company.name === name) || (slug && company.slug === slug));
      return { data: match || null, error: null };
    }
    if (query.table === "sourcing_sources" && query.action === "update") {
      const id = String(companyFilter(query, "id") || "");
      attached.set(id, "updated");
      return { data: null, error: null };
    }
    if (query.table === "companies" && (query.action === "upsert" || query.action === "insert" || query.action === "update")) {
      return { data: { id: "created" }, error: null };
    }
    return { data: { id: "unexpected" }, error: null };
  });
  const result = await attachExistingCompaniesToUnlinkedSources(client as never, { retryDelayMs: 0 });
  assert.equal(result.attached, 12);
  assert.equal(attached.has("src-orphan"), false);
  assert.equal(client.calls.filter((call) => call.action === "upsert" || call.action === "insert").length, 0);
  assert.equal(client.calls.filter((call) => call.table === "companies" && call.action === "update").length, 0);
  assert.equal(attached.has("src-monday"), true);
  assert.equal(attached.has("src-chipping"), true);
  assert.equal(attached.has("src-stripe"), true);
  assert.equal(attached.has("src-notion"), true);
});

test("an exact company name wins and slug lookup is skipped", async () => {
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) {
      return { data: { ...storedCheckr(), company_id: null }, error: null };
    }
    if (query.table === "companies" && query.action === "maybeSingle") {
      if (companyFilter(query, "name") === "Checkr") {
        return { data: { id: "co-checkr", name: "Checkr", slug: "checkr", website: "https://www.checkr.com", logo_url: "logo" }, error: null };
      }
      return { data: { id: "co-other", name: "Other Checkr", slug: "checkr" }, error: null };
    }
    if (query.table === "sourcing_sources" && query.action === "update") return { data: null, error: null };
    return { data: { id: "unexpected" }, error: null };
  });
  const result = await ensureSeedSourcingBoards(client as never, { identifiers: ["checkr"], retryDelayMs: 0 });
  assert.equal(result[0]?.action, "updated");
  assert.equal(
    client.calls.filter((call) => call.table === "companies" && call.filters.some((filter) => filter.col === "slug")).length,
    0,
  );
});

test("Ashby seed reuses the enabled carian row and does not insert or enable CARIAN", async () => {
  const writes: Array<{ action: string; id?: unknown }> = [];
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) {
      return {
        data: [
          {
            id: "src-carian-enabled",
            enabled: true,
            validation_state: "allowed",
            source_type: "ashby",
            ats_identifier: "carian",
            company_id: "co-carian",
            display_name: "CARIAN",
            normalized_url: "https://jobs.ashbyhq.com/carian",
          },
          {
            id: "src-carian-disabled",
            enabled: false,
            validation_state: "allowed",
            source_type: "ashby",
            ats_identifier: "CARIAN",
            company_id: "co-carian",
            display_name: "CARIAN",
            normalized_url: "https://jobs.ashbyhq.com/CARIAN",
          },
        ],
        error: null,
      };
    }
    if (query.table === "companies" && query.action === "maybeSingle") {
      return { data: { id: "co-carian", name: "CARIAN", website: null, logo_url: "logo" }, error: null };
    }
    if (query.action === "insert" || query.action === "update") {
      writes.push({ action: query.action, id: query.filters.find((filter) => filter.col === "id")?.val });
      return { data: { id: "unexpected" }, error: null };
    }
    return { data: { id: "unexpected" }, error: null };
  });
  const result = await ensureSeedSourcingBoards(client as never, { identifiers: ["carian"], retryDelayMs: 0 });
  assert.deepEqual(result, [{ name: "CARIAN", action: "unchanged", id: "src-carian-enabled" }]);
  assert.equal(writes.length, 0);
  assert.equal(client.calls.filter((call) => call.action === "insert").length, 0);
});

test("SmartRecruiters seed reuses enabled assent and does not insert Assent", async () => {
  const client = mockClient((query, calls) => {
    calls.push(query);
    if (query.table === "sourcing_sources" && (query.action === "maybeSingle" || query.action === "select")) {
      return {
        data: [
          {
            id: "src-assent-enabled",
            enabled: true,
            validation_state: "allowed",
            source_type: "smartrecruiters",
            ats_identifier: "assent",
            company_id: "co-assent",
            display_name: "Assent",
            normalized_url: "https://jobs.smartrecruiters.com/assent",
          },
          {
            id: "src-assent-disabled",
            enabled: false,
            validation_state: "allowed",
            source_type: "smartrecruiters",
            ats_identifier: "Assent",
            company_id: "co-assent",
            display_name: "Assent",
            normalized_url: "https://jobs.smartrecruiters.com/Assent",
          },
        ],
        error: null,
      };
    }
    if (query.table === "companies" && query.action === "maybeSingle") {
      return { data: { id: "co-assent", name: "Assent", website: null, logo_url: "logo" }, error: null };
    }
    return { data: { id: "unexpected" }, error: null };
  });
  const result = await ensureSeedSourcingBoards(client as never, { identifiers: ["assent"], retryDelayMs: 0 });
  assert.equal(result[0]?.id, "src-assent-enabled");
  assert.equal(result[0]?.action, "unchanged");
  assert.equal(client.calls.filter((call) => call.action === "insert" || call.action === "update").length, 0);
});
