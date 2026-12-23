import assert from "node:assert/strict";
import test from "node:test";
import { SOURCING_SEED_BOARDS, ensureSeedSourcingBoards } from "./seedBoards";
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
      neq(col: string, val: unknown) {
        query.filters.push({ op: "neq", col, val });
        return chain;
      },
      in(col: string, val: unknown) {
        query.filters.push({ op: "in", col, val });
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
        return Promise.resolve(answer(query, calls)).then(resolve, reject);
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
    if (query.table === "sourcing_sources" && query.action === "maybeSingle") {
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
    if (query.table === "sourcing_sources" && query.action === "maybeSingle") {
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
    if (query.table === "sourcing_sources" && query.action === "maybeSingle") {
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
