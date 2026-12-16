import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import type { Job } from "../types";
import { listingsForViewer } from "./listingWindow";
import { EMPTY_BOARD_FILTERS, boardFacets, filterAndSortBoard } from "./boardListQuery";
import {
  EXPERIENCE_LABEL,
  EXPERIENCE_LEVELS,
  experienceLevelOf,
  inferExperienceLevel,
} from "./experienceLevel";

const now = Date.parse("2026-12-13T12:00:00Z");

function role(partial: Partial<Job> & { id: string }): Job {
  return {
    id: partial.id,
    title: partial.title || "Revenue Operations Manager",
    company: partial.company || "Northwind",
    location: partial.location || "Remote",
    type: partial.type || "Full-time",
    salary: partial.salary || "$120k",
    postedAt: "",
    category: partial.category || "Operations",
    description: "",
    tags: [],
    tools: [],
    remotePolicy: partial.remotePolicy || "Remote",
    logo: "",
    applyUrl: "https://example.com/jobs/ops",
    timestamp: partial.timestamp ?? now - 10 * 24 * 60 * 60 * 1000,
    publishedAt: partial.publishedAt,
    origin: partial.origin,
    status: "published",
  };
}

test("each title lands in one experience level", () => {
  const cases: Array<[string, string]> = [
    ["Director of Revenue Operations", "director"],
    ["Senior Director, Revenue Operations", "director"],
    ["Associate Director, Strategy & Operations", "director"],
    ["Director, Revenue Operations (Mid-Market)", "director"],
    ["Director Partner Programs & Operations Manager", "director"],
    ["Revenue Operations Manager", "manager"],
    ["Senior Manager, Sales Operations", "manager"],
    ["Lead Product Operations Manager", "manager"],
    ["Associate Manager, Sales Operations", "manager"],
    ["Staff Revenue Operations Manager", "manager"],
    ["Head of Revenue Operations", "lead"],
    ["Chief of Staff", "lead"],
    ["Chief of Staff to the CTO", "lead"],
    ["VP, Revenue Operations", "lead"],
    ["Vice President, Revenue Operations", "lead"],
    ["Principal Product Operations Analyst", "lead"],
    ["Research Strategy & Operations Lead", "lead"],
    ["Senior Revenue Operations Analyst", "senior"],
    ["Sr. Analyst, Product Operations", "senior"],
    ["Sr Marketing Ops Analyst", "senior"],
    ["Business Operations, Senior Associate", "senior"],
    ["Revenue Operations Associate", "unknown"],
    ["Marketing Operations Apprentice", "junior"],
    ["Junior Revenue Operations Analyst", "junior"],
    ["Revenue Operations Analyst", "mid"],
    ["Marketing Automation Specialist", "mid"],
    ["GTM Engineer, Revenue Operations", "mid"],
    ["Marketing Operations & Event Coordinator", "mid"],
    ["Mid-level Revenue Operations Analyst", "mid"],
    ["Internal Tools & Data Product Analyst", "mid"],
    ["Growth Strategy & Operations", "unknown"],
    ["Chief Operating Officer", "unknown"],
    ["Startup Products Strategy & Operations, Product Strategy Internal", "unknown"],
  ];
  for (const [title, level] of cases) {
    assert.equal(inferExperienceLevel(title), level, title);
  }
  assert.deepEqual([...EXPERIENCE_LEVELS], ["junior", "mid", "senior", "lead", "manager", "director"]);
  assert.equal(EXPERIENCE_LABEL.senior, "Senior level");
  assert.equal(EXPERIENCE_LABEL.mid, "Mid");
  assert.equal((EXPERIENCE_LEVELS as readonly string[]).includes("vp"), false);
  assert.equal((EXPERIENCE_LEVELS as readonly string[]).includes("cxo"), false);
  assert.equal(experienceLevelOf({ title: "Senior Director, GTM Strategy & Operations", tags: ["junior"], seniority: "junior" }), "director");
  assert.equal(inferExperienceLevel("Pricing Operations Lead"), "lead");
  assert.equal(inferExperienceLevel("RevOps Deal Desk Analyst"), "mid");
});

test("selecting a level lists only that level", () => {
  const jobs = [
    role({ id: "manager", title: "Revenue Operations Manager" }),
    role({ id: "mid", title: "Revenue Operations Analyst" }),
    role({ id: "open", title: "Growth Strategy & Operations" }),
    role({ id: "director", title: "Director of Revenue Operations" }),
    role({ id: "senior", title: "Senior Revenue Operations Analyst" }),
  ];
  assert.deepEqual(
    filterAndSortBoard(jobs, { ...EMPTY_BOARD_FILTERS, seniority: "manager" }, now).map((job) => job.id),
    ["manager"],
  );
  assert.deepEqual(
    filterAndSortBoard(jobs, { ...EMPTY_BOARD_FILTERS, seniority: "mid" }, now).map((job) => job.id),
    ["mid"],
  );
  const facets = boardFacets(jobs, EMPTY_BOARD_FILTERS, now);
  assert.equal(facets.seniority.manager, 1);
  assert.equal(facets.seniority.mid, 1);
  assert.equal(facets.seniority.director, 1);
  assert.equal(facets.seniority.senior, 1);
  assert.equal(facets.seniority.junior, 0);
  assert.equal(facets.seniority.lead, 0);
  const assigned = jobs.filter((job) => experienceLevelOf(job) !== "unknown");
  const total = EXPERIENCE_LEVELS.reduce((sum, level) => sum + facets.seniority[level], 0);
  assert.equal(total, assigned.length);
});

test("experience counts use live public roles, not the premium window", () => {
  const listed = Date.parse("2026-12-13T12:00:00+01:00");
  const hidden = role({
    id: "hidden",
    title: "Director of Revenue Operations",
    origin: "ashby",
    publishedAt: new Date(listed - 2 * 60 * 60 * 1000).toISOString(),
    timestamp: listed - 2 * 60 * 60 * 1000,
  });
  const open = role({
    id: "open",
    title: "Revenue Operations Manager",
    origin: "ashby",
    publishedAt: new Date(listed - 10 * 24 * 60 * 60 * 1000).toISOString(),
    timestamp: listed - 10 * 24 * 60 * 60 * 1000,
  });
  const visible = listingsForViewer([hidden, open], "guest", listed);
  assert.deepEqual(visible.map((job) => job.id), ["hidden", "open"]);
  const facets = boardFacets(visible, EMPTY_BOARD_FILTERS, listed);
  assert.equal(facets.seniority.director, 1);
  assert.equal(facets.seniority.manager, 1);
  const withHidden = boardFacets([hidden, open], EMPTY_BOARD_FILTERS, listed);
  assert.equal(withHidden.seniority.director, 1);
});

test("the experience menu keeps Junior, Senior level, and Lead, and hides an empty level", () => {
  const ui = fs.readFileSync(new URL("../components/CompactBoardFilters.tsx", import.meta.url), "utf8");
  assert.match(ui, /EXPERIENCE_LEVELS\.map/);
  assert.match(ui, /item\.id === value\.seniority \|\| \(seniorityCounts\[item\.id\] \|\| 0\) > 0/);
  assert.equal(ui.includes("!Object.values(seniorityCounts)"), false);
  assert.equal(ui.includes("VP"), false);
  assert.equal(ui.includes("CXO"), false);
});
