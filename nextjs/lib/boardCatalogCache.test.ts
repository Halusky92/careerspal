import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import type { Job } from "../types";
import { publicBoardHeaderStats } from "./boardStrip";
import {
  bindBoardCatalogForTests,
  boardSnapshotPayloadReads,
  clearBoardCatalogMemoryForTests,
  getBoardCatalog,
  loadCachedBoardCatalog,
  loadLastGoodBoardCatalog,
  resetBoardCatalogForTests,
} from "./publicBoardCatalog";

const PUBLIC_CATALOG_READERS = [
  "../app/jobs/[slug]/page.tsx",
  "../app/onboard/[step]/page.tsx",
  "../components/RemoteRoleScreen.tsx",
  "../app/api/jobs/route.ts",
  "../app/api/jobs/search/route.ts",
  "../app/api/jobs/cards/route.ts",
  "../app/api/jobs/suggestions/route.ts",
  "../app/api/jobs/description-matches/route.ts",
  "../app/api/jobs/board-delta/route.ts",
  "../app/api/jobs/[id]/related/route.ts",
  "../app/api/categories/[slug]/jobs/route.ts",
  "../app/api/compass/route.ts",
  "./publicJobBoard.ts",
  "./companiesBoard.ts",
];

function card(id: string, title: string): Job {
  return {
    id,
    title,
    company: "Northwind",
    logo: "",
    location: "Remote",
    type: "Full-time",
    salary: "$120,000 – $150,000",
    postedAt: "2 days ago",
    category: "Operations",
    description: "",
    tags: [],
    remotePolicy: "Remote",
    applyUrl: "",
    timestamp: Date.parse("2026-12-28T10:00:00.000Z"),
    publishedAt: "2026-12-28T10:00:00.000Z",
    status: "published",
    offersGoogleJobPosting: true,
    unitedStatesMarket: true,
  };
}

function fakeBoardAdmin(cards: Job[], updatedAt: string) {
  const selects: string[] = [];
  const snapshot = {
    payload: cards,
    built_at: new Date().toISOString(),
    source_updated_at: updatedAt,
    lease_until: null as string | null,
  };
  const client = {
    from(table: string) {
      let selected = "";
      const resultFor = () => {
        if (table === "jobs") return { data: [{ updated_at: updatedAt }], error: null };
        if (table === "board_index_snapshot") {
          const data = selected.includes("payload")
            ? snapshot
            : {
                built_at: snapshot.built_at,
                source_updated_at: snapshot.source_updated_at,
                lease_until: snapshot.lease_until,
              };
          return { data, error: null };
        }
        return { data: null, error: null };
      };
      const query: {
        select: (columns: string) => typeof query;
        eq: () => typeof query;
        order: () => typeof query;
        limit: () => typeof query;
        update: () => typeof query;
        maybeSingle: () => Promise<{ data: unknown; error: null }>;
        then: Promise<{ data: unknown; error: null }>["then"];
      } = {
        select(columns: string) {
          selected = columns;
          selects.push(`${table}:${columns}`);
          return query;
        },
        eq() {
          return query;
        },
        order() {
          return query;
        },
        limit() {
          return query;
        },
        update() {
          return query;
        },
        async maybeSingle() {
          return resultFor();
        },
        then(resolve, reject) {
          return Promise.resolve(resultFor()).then(resolve, reject);
        },
      };
      return query;
    },
  };
  return {
    client,
    payloadSelects: () => selects.filter((entry) => entry.includes("payload")).length,
  };
}

function sharedCatalogCache() {
  let cards: Job[] | null = null;
  return async (read: () => Promise<Job[]>) => {
    if (cards && cards.length > 0) return cards;
    cards = await read();
    return cards;
  };
}

test.afterEach(() => {
  resetBoardCatalogForTests();
});

test("public catalog readers use the cached board and leave job pages force-dynamic", () => {
  for (const file of PUBLIC_CATALOG_READERS) {
    const source = fs.readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(source, /loadCachedBoardCatalog/, file);
    assert.equal(source.includes("getBoardCatalog"), false, file);
  }
  const jobPage = fs.readFileSync(new URL("../app/jobs/[slug]/page.tsx", import.meta.url), "utf8");
  const companyPage = fs.readFileSync(new URL("../app/companies/[slug]/page.tsx", import.meta.url), "utf8");
  const remoteHub = fs.readFileSync(new URL("../app/remote-operations-jobs/page.tsx", import.meta.url), "utf8");
  assert.match(jobPage, /export const dynamic = "force-dynamic"/);
  assert.match(companyPage, /export const dynamic = "force-dynamic"/);
  assert.match(remoteHub, /export const dynamic = "force-dynamic"/);
  const catalog = fs.readFileSync(new URL("./publicBoardCatalog.ts", import.meta.url), "utf8");
  assert.match(catalog, /unstable_cache\(/);
  assert.match(catalog, /\["public-board-catalog-v2"\]/);
  assert.match(catalog, /tags: \[PUBLIC_BOARD_CATALOG_TAG\]/);
  assert.match(catalog, /readCachedBoardCatalog\(String\(generation \|\| 0\)\)/);
  assert.match(catalog, /readSnapshot\(sb, true\)/);
});

test("a cold live catalog read still selects the snapshot payload", async () => {
  const cards = [card("a", "Revenue Operations Manager"), card("b", "Business Operations Lead")];
  const fake = fakeBoardAdmin(cards, "2026-12-30T09:00:00.000Z");
  bindBoardCatalogForTests(fake.client as never);
  const live = await getBoardCatalog();
  assert.deepEqual(
    live.map((job) => job.id),
    ["a", "b"],
  );
  assert.equal(boardSnapshotPayloadReads(), 1);
  assert.equal(fake.payloadSelects(), 1);
});

test("cached catalog reads keep the same cards and counts without re-reading the payload", async () => {
  const cards = [card("a", "Revenue Operations Manager"), card("b", "Business Operations Lead")];
  const fake = fakeBoardAdmin(cards, "2026-12-30T09:00:00.000Z");
  bindBoardCatalogForTests(fake.client as never, sharedCatalogCache());

  const first = await loadCachedBoardCatalog();
  const firstReads = boardSnapshotPayloadReads();
  clearBoardCatalogMemoryForTests();
  const second = await loadCachedBoardCatalog();
  const third = await loadCachedBoardCatalog();

  assert.deepEqual(
    first.map((job) => job.id),
    ["a", "b"],
  );
  assert.deepEqual(
    second.map((job) => job.id),
    first.map((job) => job.id),
  );
  assert.deepEqual(
    third.map((job) => job.title),
    first.map((job) => job.title),
  );
  assert.equal(publicBoardHeaderStats(first).active, 2);
  assert.equal(publicBoardHeaderStats(second).active, publicBoardHeaderStats(first).active);
  assert.equal(firstReads, 1);
  assert.equal(boardSnapshotPayloadReads(), 1);
  assert.equal(fake.payloadSelects(), 1);
});

test("repeated cold live reads re-select the snapshot payload", async () => {
  const cards = [card("a", "Revenue Operations Manager")];
  const fake = fakeBoardAdmin(cards, "2026-12-30T09:00:00.000Z");
  bindBoardCatalogForTests(fake.client as never);
  const rounds = 8;
  for (let i = 0; i < rounds; i += 1) {
    clearBoardCatalogMemoryForTests();
    const live = await getBoardCatalog();
    assert.equal(live[0]?.id, "a");
  }
  assert.equal(boardSnapshotPayloadReads(), rounds);
});

test("repeated cold cached reads select the snapshot payload once", async () => {
  const cards = [card("a", "Revenue Operations Manager"), card("b", "Business Operations Lead")];
  const fake = fakeBoardAdmin(cards, "2026-12-30T09:00:00.000Z");
  bindBoardCatalogForTests(fake.client as never, sharedCatalogCache());
  const rounds = 8;
  for (let i = 0; i < rounds; i += 1) {
    clearBoardCatalogMemoryForTests();
    const cached = await loadCachedBoardCatalog();
    assert.deepEqual(
      cached.map((job) => job.id),
      ["a", "b"],
    );
  }
  assert.equal(boardSnapshotPayloadReads(), 1);
});

test("a later snapshot generation is not served from the previous isolate cards", async () => {
  const firstCards = [card("a", "Revenue Operations Manager")];
  const nextCards = [card("a", "Revenue Operations Manager"), card("b", "Business Operations Lead")];
  const firstFake = fakeBoardAdmin(firstCards, "2026-12-30T09:00:00.000Z");
  bindBoardCatalogForTests(firstFake.client as never, sharedCatalogCache());
  const first = await loadCachedBoardCatalog();
  assert.equal(publicBoardHeaderStats(first).active, 1);

  const nextFake = fakeBoardAdmin(nextCards, "2026-12-30T10:00:00.000Z");
  bindBoardCatalogForTests(nextFake.client as never, null);
  const moved = await loadCachedBoardCatalog();
  assert.equal(publicBoardHeaderStats(moved).active, 2);
});

test("last-good catalog uses memory and does not re-read the payload", async () => {
  const cards = [card("a", "Revenue Operations Manager")];
  const fake = fakeBoardAdmin(cards, "2026-12-30T09:00:00.000Z");
  bindBoardCatalogForTests(fake.client as never, sharedCatalogCache());
  await loadCachedBoardCatalog();
  const reads = boardSnapshotPayloadReads();
  const kept = await loadLastGoodBoardCatalog();
  assert.equal(kept[0]?.id, "a");
  assert.equal(boardSnapshotPayloadReads(), reads);
});
