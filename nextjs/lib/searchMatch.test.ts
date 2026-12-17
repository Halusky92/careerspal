import assert from "node:assert/strict";
import test from "node:test";
import type { Job } from "../types";
import {
  EMPTY_BOARD_FILTERS,
  boardFilterKey,
  boardQueryString,
  filterAndSortBoard,
  filtersFromSearchParams,
  matchPublicBoard,
  pageBoard,
} from "./boardListQuery";
import { compassBoardFilters, compassJobsHref, compassMatchJobs, compassMoreLabel, parseCompassAnswers } from "./compass";
import { geographyLabel } from "./workMode";

const now = Date.parse("2026-12-16T12:00:00Z");

function role(partial: Partial<Job> & { id: string; title: string }): Job {
  return {
    company: partial.company || "Northwind",
    location: partial.location || "Remote • United States",
    type: "Full-time",
    salary: partial.salary || "$130,000 – $150,000",
    postedAt: "",
    category: partial.category || "Operations",
    description: partial.description || "Own the weekly operations review.",
    tags: partial.tags || [],
    tools: [],
    remotePolicy: partial.remotePolicy ?? "Remote",
    logo: "",
    applyUrl: partial.applyUrl || `https://example.com/jobs/${partial.id}`,
    origin: "greenhouse",
    publishedAt: "2026-12-01T00:00:00.000Z",
    timestamp: partial.timestamp ?? now - 2 * 24 * 60 * 60 * 1000,
    status: partial.status || "published",
    ...partial,
  };
}

const juniorRemote = role({
  id: "junior-remote",
  title: "Junior Revenue Operations Analyst",
  salary: "$125,000",
  location: "Remote • United States",
  remotePolicy: "Remote",
});
const juniorHybrid = role({
  id: "junior-hybrid",
  title: "Junior Operations Analyst",
  salary: "$120,000 – $132,000",
  location: "Hybrid • Austin, United States",
  remotePolicy: "Hybrid",
});
const director = role({
  id: "director",
  title: "Senior Director, GTM Strategy & Operations",
  salary: "$264,000",
  tags: ["junior"],
});
const senior = role({
  id: "senior",
  title: "Senior Revenue Operations Manager",
  salary: "$150,000",
});
const lowAssociate = role({
  id: "associate-low",
  title: "Revenue Operations Associate",
  salary: "$84,000 – $126,000",
});
const analyst = role({
  id: "analyst",
  title: "RevOps Deal Desk Analyst",
  salary: "$110,000 – $140,000",
});
const lead = role({
  id: "lead",
  title: "Pricing Operations Lead",
  salary: "$160,000",
});

const pool = [director, lead, analyst, lowAssociate, senior, juniorHybrid, juniorRemote];

const answers = {
  work: ["remote", "hybrid"] as const,
  seniority: "junior" as const,
  salaryMin: 120000 as const,
  locations: [],
  roles: ["operations", "revops"] as const,
  looking: null,
  applied: null,
  blockers: ["pay"] as const,
};

test("minimum salary and seniority use one filter on the preview and the board", () => {
  const filters = compassBoardFilters(answers);
  assert.equal(filters.salaryMode, "floor");
  assert.equal(filters.salaryMin, 120000);
  assert.equal(filters.seniority, "junior");
  const board = matchPublicBoard(pool, filters, now).map((job) => job.id);
  const preview = compassMatchJobs(pool, answers, now).map((job) => job.id);
  assert.deepEqual(preview, board);
  assert.deepEqual(board.sort(), ["junior-hybrid", "junior-remote"]);
});

test("a lower bound under the minimum is out, and range-reaches is a separate mode", () => {
  const floor = { ...EMPTY_BOARD_FILTERS, salaryMin: 120000, salaryMode: "floor" as const };
  const reaches = { ...EMPTY_BOARD_FILTERS, salaryMin: 120000, salaryMode: "reaches" as const };
  const rows = [lowAssociate, analyst, role({ id: "under", title: "Revenue Operations Analyst", salary: "$119,999" }), role({ id: "exact", title: "Revenue Operations Analyst", salary: "$120,000" }), role({ id: "blank", title: "Revenue Operations Analyst", salary: "" })];
  assert.deepEqual(matchPublicBoard(rows, floor, now).map((job) => job.id), ["exact"]);
  assert.deepEqual(matchPublicBoard(rows, reaches, now).map((job) => job.id).sort(), ["analyst", "associate-low", "exact"].sort());
});

test("remote only, hybrid cities, and a US-only remote stay exact", () => {
  const remoteOnly = matchPublicBoard(pool, { ...EMPTY_BOARD_FILTERS, workMode: "Remote" }, now).map((job) => job.id);
  assert.equal(remoteOnly.includes("junior-hybrid"), false);
  assert.equal(remoteOnly.includes("junior-remote"), true);
  const cities = matchPublicBoard(
    [
      juniorHybrid,
      role({ id: "nyc", title: "Operations Analyst", location: "New York, United States", remotePolicy: "Hybrid", salary: "$140,000" }),
    ],
    { ...EMPTY_BOARD_FILTERS, location: "San Francisco || New York", workMode: "Hybrid" },
    now,
  ).map((job) => job.id);
  assert.deepEqual(cities, ["nyc"]);
  const usOnly = role({
    id: "us-only",
    title: "Revenue Operations Analyst",
    location: "Remote",
    remotePolicy: "Remote",
    description: "United States only. Own the weekly revenue operations review.",
    salary: "$140,000",
  });
  assert.equal(geographyLabel(usOnly), "United States");
  assert.equal(geographyLabel({ location: "Worldwide", remotePolicy: "Remote", description: "United States only." }), "United States");
  assert.deepEqual(
    matchPublicBoard([usOnly], { ...EMPTY_BOARD_FILTERS, location: "Slovakia", workMode: "Remote" }, now).map((job) => job.id),
    [],
  );
});

test("encoded and repeated keys round-trip to the same filters", () => {
  const encoded = filtersFromSearchParams(new URLSearchParams("category=operations%2Crevops&workMode=Remote%2CHybrid&salaryMin=120000&seniority=junior&salaryMode=floor"));
  const repeated = filtersFromSearchParams(new URLSearchParams("category=operations&category=revops&workMode=Remote&workMode=Hybrid&salaryMin=120000&seniority=junior&salaryMode=floor"));
  assert.equal(boardFilterKey(encoded), boardFilterKey(repeated));
  const again = filtersFromSearchParams(new URLSearchParams(boardQueryString(encoded)));
  assert.equal(again.salaryMin, 120000);
  assert.equal(again.salaryMode, "floor");
  assert.equal(again.seniority, "junior");
  assert.equal(again.workMode, "Remote,Hybrid");
  const cleared = filtersFromSearchParams(new URLSearchParams("seniority=junior"));
  assert.equal(cleared.salaryMin, 0);
  assert.equal(cleared.seniority, "junior");
  const href = compassJobsHref(answers);
  assert.match(href, /salaryMode=floor/);
  assert.match(href, /seniority=junior/);
  assert.equal(href.includes("locations="), false);
});

test("card counts follow the filtered set and marketing answers do not change ids", () => {
  const filters = compassBoardFilters(answers);
  assert.equal(filterAndSortBoard([], filters, now).length, 0);
  assert.equal(compassMoreLabel(0, 0), null);
  assert.equal(compassMoreLabel(1, 1), null);
  assert.equal(compassMoreLabel(2, 2), null);
  assert.equal(compassMoreLabel(8, 5), "+ 3 more");
  const withPay = compassMatchJobs(pool, answers, now).map((job) => job.id);
  const withPlace = compassMatchJobs(pool, { ...answers, blockers: ["place", "fresh"] }, now).map((job) => job.id);
  assert.deepEqual(withPay, withPlace);
});

test("closed, expired, and duplicate roles are not counted twice", () => {
  const live = role({ id: "live", title: "Junior Revenue Operations Analyst", salary: "$130,000", applyUrl: "https://jobs.example/revops" });
  const copy = role({ id: "copy", title: "Junior Revenue Operations Analyst", salary: "$130,000", applyUrl: "https://jobs.example/revops?utm_source=board" });
  const closed = role({ id: "closed", title: "Junior Revenue Operations Analyst", salary: "$130,000", status: "closed" });
  const expired = role({
    id: "expired",
    title: "Junior Revenue Operations Analyst",
    salary: "$130,000",
    origin: "employer",
    timestamp: now - 40 * 24 * 60 * 60 * 1000,
    publishedAt: "2026-10-01T00:00:00.000Z",
  });
  const ids = matchPublicBoard([closed, live, copy, expired], { ...EMPTY_BOARD_FILTERS, seniority: "junior", salaryMin: 120000, salaryMode: "floor" }, now).map((job) => job.id);
  assert.deepEqual(ids, ["live"]);
});

test("a filtered role on a later unfiltered page is returned before paging", () => {
  const jobs = Array.from({ length: 55 }, (_, index) =>
    role({
      id: `fill-${index}`,
      title: "Revenue Operations Manager",
      salary: "$90,000",
      timestamp: now - index * 1000,
    }),
  );
  const hidden = role({
    id: "late-junior",
    title: "Junior Revenue Operations Analyst",
    salary: "$125,000",
    timestamp: now - 90 * 24 * 60 * 60 * 1000,
  });
  const unfiltered = matchPublicBoard([...jobs, hidden], EMPTY_BOARD_FILTERS, now);
  assert.equal(pageBoard(unfiltered, 0).jobs.some((job) => job.id === "late-junior"), false);
  const filtered = matchPublicBoard([...jobs, hidden], { ...EMPTY_BOARD_FILTERS, seniority: "junior", salaryMin: 120000, salaryMode: "floor" }, now);
  assert.deepEqual(pageBoard(filtered, 0).jobs.map((job) => job.id), ["late-junior"]);
});

test("junior and senior queries do not share results", () => {
  const junior = filterAndSortBoard(pool, { ...EMPTY_BOARD_FILTERS, seniority: "junior" }, now).map((job) => job.id);
  const seniorIds = filterAndSortBoard(pool, { ...EMPTY_BOARD_FILTERS, seniority: "senior" }, now).map((job) => job.id);
  assert.equal(junior.includes("director"), false);
  assert.equal(junior.includes("lead"), false);
  assert.equal(seniorIds.includes("junior-remote"), false);
  assert.deepEqual(junior, filterAndSortBoard(pool, { ...EMPTY_BOARD_FILTERS, seniority: "junior" }, now).map((job) => job.id));
});

test("saved search without a mode keeps the older ceiling check", () => {
  const legacy = parseCompassAnswers(null);
  assert.equal(compassBoardFilters(legacy).salaryMin, 0);
  const parsed = filtersFromSearchParams(new URLSearchParams("salaryMin=120000&salaryMode=reaches"));
  assert.equal(parsed.salaryMode, "reaches");
  assert.equal(filterAndSortBoard([lowAssociate], parsed, now).length, 1);
});
