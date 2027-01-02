import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { SOURCING_SEED_BOARDS, ensureSeedSlice } from "../seedBoards";
import {
  SEED_LOOKUP_CHUNK,
  SEED_WRITES_PER_SLICE,
  seedBoardUrl,
  seedWriteAllowed,
  selectSeedSliceWork,
  type StoredSeedSource,
} from "./seedSlice";

const root = path.join(process.cwd(), "lib/sourcing");

function stored(board: (typeof SOURCING_SEED_BOARDS)[number], patch: Partial<StoredSeedSource> = {}): StoredSeedSource {
  return {
    atsIdentifier: board.atsIdentifier,
    normalizedUrl: seedBoardUrl(board.baseUrl),
    enabled: true,
    validationState: "allowed",
    sourceType: board.sourceType,
    companyId: `co-${board.atsIdentifier}`,
    ...patch,
  };
}

test("one slice writes at most a few boards and later slices still cover the whole seed", () => {
  const identifiers = SOURCING_SEED_BOARDS.map((board) => board.atsIdentifier);
  assert.equal(new Set(identifiers).size, identifiers.length);
  assert.ok(SEED_WRITES_PER_SLICE < 20);
  assert.equal(SEED_WRITES_PER_SLICE, 8);

  const existing: StoredSeedSource[] = [];
  const written: string[] = [];
  const slicePasses = Math.ceil(SOURCING_SEED_BOARDS.length / SEED_WRITES_PER_SLICE) + 1;
  for (let guard = 0; guard < slicePasses; guard += 1) {
    const page = selectSeedSliceWork(SOURCING_SEED_BOARDS, existing, 100);
    assert.ok(page.work.length <= SEED_WRITES_PER_SLICE);
    if (page.work.length === 0) {
      assert.equal(page.remaining, 0);
      break;
    }
    for (const board of page.work) {
      written.push(`${board.sourceType}:${board.atsIdentifier}`);
      existing.push(stored(board));
    }
  }
  assert.equal(written.length, SOURCING_SEED_BOARDS.length);
  for (const board of SOURCING_SEED_BOARDS.filter((item) => item.sourceType === "greenhouse")) {
    assert.ok(written.includes(`greenhouse:${board.atsIdentifier}`));
  }
});

test("Altana seed points at the live Ashby board", () => {
  const altana = SOURCING_SEED_BOARDS.find((board) => board.displayName === "Altana");
  assert.ok(altana);
  assert.equal(altana?.sourceType, "ashby");
  assert.equal(altana?.atsIdentifier, "altana");
  assert.equal(altana?.baseUrl, "https://jobs.ashbyhq.com/altana");
  assert.equal(
    SOURCING_SEED_BOARDS.some((board) => board.atsIdentifier === "altanaai"),
    false,
  );
});

test("an enabled Ashby seed twin is kept and the disabled case twin is not treated as missing", () => {
  const carian = SOURCING_SEED_BOARDS.find((board) => board.atsIdentifier === "carian");
  assert.ok(carian);
  const page = selectSeedSliceWork(
    [carian!],
    [
      stored(carian!, { atsIdentifier: "CARIAN", normalizedUrl: "https://jobs.ashbyhq.com/CARIAN", enabled: false }),
      stored(carian!),
    ],
    8,
  );
  assert.equal(page.work.length, 0);
});

test("a stored enabled board is not written again, and a disabled one is", () => {
  const [first, second, third] = SOURCING_SEED_BOARDS;
  const page = selectSeedSliceWork([first, second, third], [stored(first)], 8);
  assert.deepEqual(
    page.work.map((board) => board.atsIdentifier),
    [second.atsIdentifier, third.atsIdentifier],
  );
  assert.equal(page.remaining, 0);

  const disabled = selectSeedSliceWork([first], [stored(first, { enabled: false })], 8);
  assert.equal(disabled.work.length, 1);
  const dead = selectSeedSliceWork([first], [stored(first, { enabled: false, confirmedDead: true })], 8);
  assert.equal(dead.work.length, 0);
  const otherUrl = selectSeedSliceWork(
    [first],
    [stored(first, { atsIdentifier: "old-token", normalizedUrl: seedBoardUrl(first.baseUrl) })],
    8,
  );
  assert.equal(otherUrl.work.length, 1);
});

test("seed writes stay inside the slice budget", () => {
  const now = Date.parse("2026-12-13T01:30:00.000Z");
  assert.equal(seedWriteAllowed(now + 45_000, now), true);
  assert.equal(seedWriteAllowed(now + 10_000, now), false);
  assert.equal(seedWriteAllowed(null, now), true);
});

type Query = {
  table: string;
  action: string;
  filters: Array<{ op: string; col: string; val: unknown }>;
};

function mockClient(known: Map<string, (typeof SOURCING_SEED_BOARDS)[number]>) {
  const calls: Query[] = [];
  function answer(query: Query) {
    calls.push(query);
    const unlinkedFilter = query.filters.find((filter) => filter.op === "is" && filter.col === "company_id");
    if (query.table === "sourcing_sources" && unlinkedFilter) return { data: [], error: null };
    const identifierFilter = query.filters.find((filter) => filter.op === "in" && filter.col === "ats_identifier");
    if (query.table === "sourcing_sources" && identifierFilter) {
      const ids = identifierFilter.val as string[];
      const data = ids.filter((id) => known.has(id)).map((id) => {
        const board = known.get(id)!;
        return {
          id: `src-${id}`,
          enabled: true,
          validation_state: "allowed",
          source_type: board.sourceType,
          ats_identifier: id,
          company_id: `co-${id}`,
          normalized_url: seedBoardUrl(board.baseUrl),
        };
      });
      return { data, error: null };
    }
    const urlFilter = query.filters.find((filter) => filter.op === "in" && filter.col === "normalized_url");
    if (query.table === "sourcing_sources" && urlFilter) return { data: [], error: null };
    if (query.action === "maybeSingle") return { data: null, error: null };
    if (query.table === "sourcing_sources" && (query.filters.some((filter) => filter.op === "ilike") || query.filters.some((filter) => filter.op === "eq" && filter.col === "ats_identifier"))) {
      return { data: [], error: null };
    }
    if (query.action === "update") return { error: null };
    if (query.table === "companies") return { data: { id: `co-${calls.length}` }, error: null };
    return { data: { id: `src-${calls.length}` }, error: null };
  }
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
        query.action = "maybeSingle";
        return Promise.resolve(answer(query));
      },
      single() {
        return Promise.resolve(answer(query));
      },
      then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
        return Promise.resolve(answer(query)).then(resolve, reject);
      },
    };
    return chain;
  }
  return { from, calls };
}

test("a full seed that is already stored is a few bulk reads and no per-board walk", async () => {
  const known = new Map(SOURCING_SEED_BOARDS.map((board) => [board.atsIdentifier, board]));
  const client = mockClient(known);
  const result = await ensureSeedSlice(client as never, { deadline: Date.now() + 45_000 });
  const bulkReads = client.calls.filter((call) => call.filters.some((filter) => filter.op === "in"));
  assert.equal(result.inserted, 0);
  assert.equal(result.updated, 0);
  assert.equal(result.remaining, 0);
  assert.equal(result.lookups, Math.ceil(SOURCING_SEED_BOARDS.length / SEED_LOOKUP_CHUNK));
  assert.equal(bulkReads.length, result.lookups);
  assert.equal(client.calls.length, result.lookups + 1);
  assert.ok(result.lookups < 10);
  assert.ok(client.calls.every((call) => call.table === "sourcing_sources"));
  assert.equal(client.calls.filter((call) => call.filters.some((filter) => filter.op === "is" && filter.col === "company_id")).length, 1);
});

test("a slice inserts at most the write cap when the seed is missing, even if asked for every board", async () => {
  const client = mockClient(new Map());
  const result = await ensureSeedSlice(client as never, { limit: SOURCING_SEED_BOARDS.length, deadline: Date.now() + 45_000 });
  const inserts = client.calls.filter((call) => call.action === "insert");
  assert.equal(inserts.length, SEED_WRITES_PER_SLICE);
  assert.equal(result.inserted, SEED_WRITES_PER_SLICE);
  assert.equal(result.remaining, SOURCING_SEED_BOARDS.length - SEED_WRITES_PER_SLICE);
  assert.ok(client.calls.length < SOURCING_SEED_BOARDS.length);
});

test("a tight deadline does not start seed writes", async () => {
  const client = mockClient(new Map());
  const result = await ensureSeedSlice(client as never, { deadline: Date.now() });
  assert.equal(result.inserted, 0);
  assert.equal(result.remaining, SOURCING_SEED_BOARDS.length);
  assert.equal(client.calls.filter((call) => call.action === "insert").length, 0);
  assert.ok(client.calls.every((call) => call.filters.some((filter) => filter.op === "in")));
});

test("the refresh pipeline does not call the full seed walk and the route stays at 60s", () => {
  const pipeline = fs.readFileSync(path.join(root, "runGreenhousePipeline.ts"), "utf8");
  const route = fs.readFileSync(path.join(process.cwd(), "app/api/cron/sourcing/pipeline/greenhouse/route.ts"), "utf8");
  assert.match(pipeline, /ensureSeedSlice/);
  assert.doesNotMatch(pipeline, /ensureSeedSourcingBoards/);
  assert.match(pipeline, /seedSlice\.remaining === 0/);
  assert.match(route, /maxDuration = 60/);
  assert.match(route, /timeBudgetMs: 45_000/);
});
