import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import type { Job } from "../types";
import { EMPTY_BOARD_FILTERS } from "./boardListQuery";
import {
  BOARD_FIRST_PAINT,
  BOARD_INDEX_FULL_CARD_MAX,
  boardDeltaCacheControl,
  boardDeltaJobs,
  boardIndexMode,
  cardsForViewer,
  filterPublicBoard,
  publicBoardModel,
  visibleDescriptionIds,
} from "./boardFilterIndex";

const now = Date.parse("2026-12-08T18:00:00Z");

function role(partial: Partial<Job> & { id: string }): Job {
  return {
    id: partial.id,
    title: partial.title || "Business Operations Manager",
    company: partial.company || "Northwind",
    location: partial.location || "Remote",
    type: partial.type || "Full-time",
    salary: partial.salary || "$90k",
    postedAt: "1w ago",
    category: partial.category || "Operations",
    description: partial.description || "A long posting body that must stay off the public board.",
    tags: partial.tags || [],
    tools: partial.tools || ["Notion"],
    remotePolicy: partial.remotePolicy || "Remote",
    logo: partial.logo || "https://cdn.example/logo.png",
    applyUrl: partial.applyUrl || "https://example.com/apply",
    timestamp: partial.timestamp ?? now - 20 * 24 * 60 * 60 * 1000,
    publishedAt: partial.publishedAt,
    origin: partial.origin,
    preview: partial.preview || ["Own the weekly operations review"],
    companyDescription: partial.companyDescription || "A company blurb that is not needed on the card.",
    matchScore: partial.matchScore ?? 10,
  };
}

test("public board keeps the first screen and a filter index of the whole guest catalog", () => {
  const jobs = Array.from({ length: 60 }, (_, index) =>
    role({
      id: `job-${index}`,
      timestamp: now - (index + 3) * 24 * 60 * 60 * 1000,
      category: index === 55 ? "RevOps" : "Operations",
      title: index === 55 ? "RevOps Manager" : "Business Operations Manager",
      location: index === 55 ? "Berlin, Germany" : "Remote",
      remotePolicy: index === 55 ? "Hybrid" : "Remote",
      salary: index === 55 ? "$180k-$200k" : "$90k",
    }),
  );
  const early = role({
    id: "early-role",
    title: "Product Operations Manager",
    origin: "ashby",
    publishedAt: new Date(now - 60 * 60 * 1000).toISOString(),
    timestamp: now - 60 * 60 * 1000,
  });
  const employer = role({
    id: "employer-role",
    title: "Business Operations Manager",
    origin: "employer",
    publishedAt: new Date(now - 60 * 60 * 1000).toISOString(),
    timestamp: now - 60 * 60 * 1000,
  });
  const model = publicBoardModel([...jobs, early, employer], now);
  const packed = JSON.stringify(model);

  assert.equal(model.cards.length, BOARD_FIRST_PAINT);
  assert.equal(model.index.length, 61);
  assert.equal(model.cards.some((job) => job.id === "job-55"), false);
  assert.equal(model.index.some((job) => job.id === "job-55"), true);
  assert.equal(model.index.some((job) => job.id === "early-role"), false);
  assert.equal(model.index.some((job) => job.id === "employer-role"), true);
  assert.equal(packed.includes("early-role"), false);
  assert.equal(packed.includes("A long posting body"), false);
  assert.equal(packed.includes("A company blurb"), false);
  assert.equal(model.cards[0]?.preview?.[0], "Own the weekly operations review");
  assert.equal("preview" in model.index[0], false);

  const filters = { ...EMPTY_BOARD_FILTERS, category: "revops" };
  const matched = filterPublicBoard(model.index, filters, now).map((job) => job.id);
  assert.deepEqual(matched, ["job-55"]);
  assert.deepEqual(
    filterPublicBoard(model.index, { ...EMPTY_BOARD_FILTERS, salaryMin: 150000 }, now).map((job) => job.id),
    ["job-55"],
  );
  assert.deepEqual(
    filterPublicBoard(model.index, { ...EMPTY_BOARD_FILTERS, location: "Berlin" }, now).map((job) => job.id),
    ["job-55"],
  );
  assert.ok(
    filterPublicBoard(model.index, { ...EMPTY_BOARD_FILTERS, workMode: "Hybrid" }, now).some((job) => job.id === "job-55"),
  );
});

test("premium delta is private and only the paid tier receives early roles", () => {
  const early = role({
    id: "early-role",
    title: "Product Operations Manager",
    origin: "ashby",
    publishedAt: new Date(now - 60 * 60 * 1000).toISOString(),
  });
  const older = role({ id: "public-role", timestamp: now - 10 * 24 * 60 * 60 * 1000 });
  const catalog = [early, older];
  assert.deepEqual(boardDeltaJobs(catalog, "guest", now).map((job) => job.id), []);
  assert.deepEqual(boardDeltaJobs(catalog, "registered", now).map((job) => job.id), []);
  assert.deepEqual(boardDeltaJobs(catalog, "paid", now).map((job) => job.id), ["early-role"]);
  assert.equal(boardDeltaCacheControl(), "private, no-store");
  assert.deepEqual(visibleDescriptionIds(catalog, ["early-role", "public-role"], "guest", now), ["public-role"]);
  assert.deepEqual(visibleDescriptionIds(catalog, ["early-role", "public-role"], "paid", now), ["early-role", "public-role"]);
  assert.deepEqual(cardsForViewer(catalog, ["early-role", "public-role"], "guest", now).map((job) => job.id), ["public-role"]);
  assert.deepEqual(cardsForViewer(catalog, ["early-role", "public-role"], "paid", now).map((job) => job.id), ["early-role", "public-role"]);
  assert.equal(cardsForViewer(catalog, ["early-role"], "paid", now).some((job) => "applyUrl" in job), false);
  assert.equal(boardDeltaJobs(catalog, "paid", now).some((job) => "applyUrl" in job), false);
});

test("a 10 000 role index stays compact and still filters past the first screen", () => {
  const jobs = Array.from({ length: 10_000 }, (_, index) =>
    role({
      id: `job-${index}`,
      timestamp: now - (index + 3) * 60 * 60 * 1000,
      category: index === 9_000 ? "RevOps" : "Operations",
      title: index === 9_000 ? "RevOps Manager" : "Business Operations Manager",
      preview: ["x".repeat(180)],
      description: "y".repeat(400),
    }),
  );
  assert.equal(boardIndexMode(jobs.length), "filter");
  assert.ok(jobs.length > BOARD_INDEX_FULL_CARD_MAX);
  const model = publicBoardModel(jobs, now);
  assert.equal(model.indexMode, "filter");
  assert.equal(model.cards.length, BOARD_FIRST_PAINT);
  assert.equal("logo" in model.index[0], false);
  assert.equal(model.cards[0]?.logo, "https://cdn.example/logo.png");
  const started = Date.now();
  const matched = filterPublicBoard(model.index, { ...EMPTY_BOARD_FILTERS, category: "revops" }, now);
  const elapsed = Date.now() - started;
  assert.deepEqual(matched.map((job) => job.id), ["job-9000"]);
  assert.ok(elapsed < 250, `filter took ${elapsed}ms`);
  const indexBytes = Buffer.byteLength(JSON.stringify(model.index));
  const cardBytes = Buffer.byteLength(JSON.stringify(jobs.map((job) => ({ ...job, description: "y".repeat(400) }))));
  assert.ok(indexBytes * 3 < cardBytes, `index ${indexBytes} card payload ${cardBytes}`);
  console.log(`filter_10k_ms ${elapsed} index_bytes ${indexBytes} full_card_bytes ${cardBytes}`);
});

test("public board cards and the filter index drop the Apply URL", () => {
  const jobs = [
    role({ id: "public-role", timestamp: now - 10 * 24 * 60 * 60 * 1000 }),
    role({ id: "second-role", timestamp: now - 11 * 24 * 60 * 60 * 1000 }),
  ];
  const model = publicBoardModel(jobs, now);
  const packed = JSON.stringify(model);
  assert.equal(packed.includes("https://example.com/apply"), false);
  assert.equal(model.cards.some((job) => "applyUrl" in job), false);
  assert.equal(model.index.some((job) => "applyUrl" in job), false);
});

test("the public jobs page does not read the session", () => {
  const app = path.join(process.cwd(), "app");
  const page = fs.readFileSync(path.join(app, "jobs", "(board)", "page.tsx"), "utf8");
  const client = fs.readFileSync(path.join(app, "jobs", "JobsClient.tsx"), "utf8");
  const delta = fs.readFileSync(path.join(app, "api", "jobs", "board-delta", "route.ts"), "utf8");
  assert.equal(page.includes("viewerTier"), false);
  assert.equal(page.includes("cookies("), false);
  assert.equal(page.includes("force-dynamic"), false);
  assert.match(page, /EMPTY_BOARD_FILTERS/);
  assert.equal(page.includes("filtersFromSearchParams"), false);
  assert.match(page, /boardQueryIndexing/);
  assert.match(page, /export const revalidate = 300/);
  assert.match(page, /publicBoardModel/);
  assert.equal(client.includes("ensureCatalog"), false);
  assert.equal(client.includes("/api/jobs?"), false);
  assert.match(client, /\/api\/jobs\/board-delta/);
  assert.match(delta, /boardDeltaCacheControl\(\)/);
  assert.match(delta, /boardDeltaJobs/);
});
