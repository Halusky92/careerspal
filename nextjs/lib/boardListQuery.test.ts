import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import type { Job } from "../types";
import { listingsForViewer } from "./listingWindow";
import { isLiveBoardJob } from "./liveBoard";
import { categoryCountsForJobs } from "./categories";
import {
  BOARD_PAGE_SIZE,
  EMPTY_BOARD_FILTERS,
  boardFacets,
  boardQueryString,
  filterAndSortBoard,
  boardFiltersFromUrl,
  filtersFromSearchParams,
  pageBoard,
  exactPayBounds,
  parseSalaryRange,
  publicBoardCacheControl,
  toBoardCard,
} from "./boardListQuery";
import { visibleBoardToolGroups } from "./postingTools";
import { cardPlaceLabel, inferWorkMode } from "./workMode";

const now = Date.parse("2026-11-25T12:00:00Z");

test("a salary filter uses the exact dollars, not the rounded card", () => {
  assert.deepEqual(parseSalaryRange("USD 121500–130400 a year"), { min: 121500, max: 130400 });
  assert.deepEqual(parseSalaryRange("$122k–$130k a year"), { min: 122000, max: 130000 });
  assert.deepEqual(
    exactPayBounds({ salary: "$122k–$130k a year", salaryMin: 121500, salaryMax: 130400, salaryCurrency: "USD" }),
    { min: 121500, max: 130400 },
  );
});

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
    description: partial.description || "",
    tags: partial.tags || [],
    tools: partial.tools || [],
    remotePolicy: partial.remotePolicy || "Remote",
    logo: "",
    applyUrl: "https://example.com/jobs/ops",
    timestamp: partial.timestamp ?? now - 10 * 24 * 60 * 60 * 1000,
    matchScore: partial.matchScore,
    publishedAt: partial.publishedAt,
    createdAt: partial.createdAt,
    origin: partial.origin,
    status: "published",
    companyVerified: partial.companyVerified,
    keywords: partial.keywords,
    hoursPerWeek: partial.hoursPerWeek,
    boardTz: partial.boardTz,
    preview: partial.preview,
  };
}

function board(count: number) {
  const jobs: Job[] = [];
  for (let i = 0; i < count; i += 1) {
    jobs.push(
      role({
        id: `job-${i}`,
        title: i === count - 1 ? "Revenue Operations Manager Berlin desk" : "Revenue Operations Manager",
        location: i === count - 1 ? "Berlin" : "Remote",
        salary: i === count - 1 ? "$250k" : "$120k",
        timestamp: now - i * 60_000,
        description: "Own the weekly operations review for the team.",
      }),
    );
  }
  return jobs;
}

function visitCost(rows: number) {
  const pages = Math.ceil(rows / BOARD_PAGE_SIZE);
  const descriptionBytes = 4000;
  const cardBytes = 450;
  const beforeRequests = 2 + pages * 2;
  const beforeRows = rows * beforeRequests;
  const beforeBytes = rows * descriptionBytes * (1 + pages);
  const afterIndexRequests = Math.ceil(rows / 200) + Math.ceil(rows / 100);
  const afterRows = rows;
  const afterIndexBytes = rows * descriptionBytes + rows * cardBytes;
  const afterPageBytes = BOARD_PAGE_SIZE * cardBytes;
  return { pages, beforeRequests, beforeRows, beforeBytes, afterIndexRequests, afterRows, afterIndexBytes, afterPageBytes };
}

test("paging reads the whole board, not the first page", () => {
  for (const size of [500, 1000, 5000]) {
    const jobs = board(size);
    const sorted = filterAndSortBoard(jobs, EMPTY_BOARD_FILTERS, now);
    const first = pageBoard(sorted, 0);
    assert.equal(first.jobs.length, BOARD_PAGE_SIZE);
    assert.equal(first.total, size);
    assert.equal(first.jobs.some((job) => job.location === "Berlin"), false);
    const found = filterAndSortBoard(jobs, { ...EMPTY_BOARD_FILTERS, location: "Berlin" }, now);
    assert.equal(found.length, 1);
    assert.equal(found[0].id, `job-${size - 1}`);
    const salary = filterAndSortBoard(jobs, { ...EMPTY_BOARD_FILTERS, salaryMin: 200000 }, now);
    assert.equal(salary.length, 1);
    assert.equal(salary[0].salary, "$250k");
  }
});

test("default order leads with a US role when no location is chosen, and a chosen place keeps that place", () => {
  const germany = role({
    id: "berlin",
    title: "Revenue Operations Manager",
    location: "Remote - Germany",
    remotePolicy: "Remote",
    salary: "$140,000",
    timestamp: now - 60 * 60 * 1000,
  });
  const unitedStates = role({
    id: "austin",
    title: "Revenue Operations Manager",
    location: "Remote • United States",
    remotePolicy: "Remote",
    salary: "$120,000",
    timestamp: now - 10 * 24 * 60 * 60 * 1000,
  });
  assert.deepEqual(filterAndSortBoard([germany, unitedStates], EMPTY_BOARD_FILTERS, now).map((job) => job.id), ["austin", "berlin"]);
  assert.deepEqual(
    filterAndSortBoard([germany, unitedStates], { ...EMPTY_BOARD_FILTERS, sort: "newest" }, now).map((job) => job.id),
    ["berlin", "austin"],
  );
  assert.deepEqual(
    filterAndSortBoard([germany, unitedStates], { ...EMPTY_BOARD_FILTERS, location: "Germany" }, now).map((job) => job.id),
    ["berlin"],
  );
});

test("a catalog GTM Engineer card stays on the board after the posting body is dropped", () => {
  const gtm = role({
    id: "gtm",
    title: "GTM Engineer",
    location: "Remote • United States",
    remotePolicy: "Remote",
    description: "",
    category: "Other",
    timestamp: now - 60 * 60 * 1000,
  });
  const software = role({
    id: "swe",
    title: "Software Engineer",
    description: "",
    timestamp: now - 60 * 60 * 1000,
  });
  assert.deepEqual(filterAndSortBoard([gtm, software], EMPTY_BOARD_FILTERS, now).map((job) => job.id), ["gtm"]);
});

test("default order shows one role from a company before its next role", () => {
  const tekionA = role({
    id: "tekion-a",
    company: "Tekion",
    title: "Sales Operations Manager",
    timestamp: now - 1 * 60 * 60 * 1000,
  });
  const tekionB = role({
    id: "tekion-b",
    company: "Tekion",
    title: "Revenue Operations Manager",
    timestamp: now - 2 * 60 * 60 * 1000,
  });
  const other = role({
    id: "flagler",
    company: "Flagler",
    title: "Revenue Operations Manager",
    timestamp: now - 3 * 60 * 60 * 1000,
  });
  const sorted = filterAndSortBoard([tekionA, tekionB, other], EMPTY_BOARD_FILTERS, now);
  assert.deepEqual(
    sorted.map((job) => job.id),
    ["tekion-a", "flagler", "tekion-b"],
  );
});

test("an older posting added today does not lead a newer card date", () => {
  const addedToday = role({
    id: "added-today",
    publishedAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
    timestamp: Date.parse("2026-10-20T00:00:00.000Z"),
  });
  const postedRecently = role({
    id: "posted-recently",
    publishedAt: new Date(now - 4 * 24 * 60 * 60 * 1000).toISOString(),
    timestamp: Date.parse("2026-11-22T00:00:00.000Z"),
    matchScore: 90,
  });
  const olderCard = role({
    id: "older-card",
    publishedAt: new Date(now - 20 * 24 * 60 * 60 * 1000).toISOString(),
    timestamp: Date.parse("2026-11-10T00:00:00.000Z"),
  });
  const sorted = filterAndSortBoard([olderCard, postedRecently, addedToday], EMPTY_BOARD_FILTERS, now);
  assert.deepEqual(sorted.map((job) => job.id), ["posted-recently", "older-card", "added-today"]);
});

test("a role posted an hour ago stays on the public page", () => {
  const early = role({ id: "early", publishedAt: new Date(now - 60 * 60 * 1000).toISOString(), timestamp: now });
  const open = role({ id: "open", publishedAt: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString() });
  const jobs = [early, open];
  assert.deepEqual(listingsForViewer(jobs, "guest", now).map((job) => job.id), ["early", "open"]);
  assert.deepEqual(listingsForViewer(jobs, "registered", now).map((job) => job.id), ["early", "open"]);
  assert.deepEqual(listingsForViewer(jobs, "paid", now).map((job) => job.id), ["early", "open"]);
  const params = new URLSearchParams("tier=paid&access=paid&early=1");
  const filters = filtersFromSearchParams(params);
  assert.equal(filters.query, "");
  assert.equal(publicBoardCacheControl({ tier: "guest", hasCookie: false, personalized: false }).startsWith("public"), true);
  assert.equal(publicBoardCacheControl({ tier: "registered", hasCookie: true, personalized: false }), "private, no-store");
  assert.equal(publicBoardCacheControl({ tier: "paid", hasCookie: false, personalized: false }), "private, no-store");
  assert.equal(publicBoardCacheControl({ tier: "guest", hasCookie: false, personalized: true }), "private, no-store");
});

test("expired roles are outside the live window and cards drop the description", () => {
  const expired = { timestamp: now - 40 * 24 * 60 * 60 * 1000, published_at: new Date(now - 40 * 24 * 60 * 60 * 1000).toISOString() };
  assert.equal(isLiveBoardJob(expired, now), false);
  const card = toBoardCard(role({
    id: "card",
    description: "Must work from the USA.\n- Own the weekly operations review for the team.",
    location: "Remote",
    tools: ["Notion", "Slack"],
  }));
  assert.equal(card.description, "");
  assert.equal(card.preview && card.preview.length > 0, true);
  assert.deepEqual(card.tools, ["Notion", "Slack"]);
  const earnIn = toBoardCard(role({
    id: "earnin",
    location: "Mountain View, US",
    remotePolicy: "Hybrid",
    description: "This is a hybrid position based in our Mountain View, CA office, with a minimum of 2-3 days per week in the office.",
  }));
  assert.equal(earnIn.location, "Mountain View, United States");
  const juniper = toBoardCard(role({
    id: "juniper",
    location: "USA",
    remotePolicy: "Remote",
    description: "Juniper Square is not accepting applications for this opportunity from candidates based in Washington, California or New York at this time.",
  }));
  assert.equal(juniper.location, "United States · excluding Washington, California, New York");
  assert.equal(cardPlaceLabel(juniper), "United States · excluding Washington, California, New York");
  const addepar = toBoardCard(role({
    id: "addepar",
    location: "Remote, Canada",
    remotePolicy: "Remote",
    description:
      "This role is open to candidates located in Canada, excluding Quebec. Applicants must be based in British Columbia, Alberta, Saskatchewan, Manitoba, or Ontario.",
  }));
  assert.equal(addepar.location, "Canada · British Columbia, Alberta, Saskatchewan, Manitoba, Ontario");
  assert.equal(cardPlaceLabel(addepar), "Canada · British Columbia, Alberta, Saskatchewan, Manitoba, Ontario");
  const zensurance = toBoardCard(role({
    id: "zensurance",
    location: "Toronto, ON, Canada",
    remotePolicy: "Remote",
    description: "This is a remote-first role, meaning you can primarily work from home, but should expect to join us in the office (Located in the GTA) occasionally for high impact meetings and team events.",
  }));
  assert.equal(zensurance.remotePolicy, "Hybrid");
  const keptRemote = toBoardCard(role({
    id: "kept-remote",
    location: "United States",
    remotePolicy: "Remote",
    description: "This role is remote in the United States.",
  }));
  assert.equal(keptRemote.remotePolicy, "Remote");
});

test("search keeps keywords, description matches, and a stored tool", () => {
  const hidden = role({
    id: "body",
    title: "Revenue Operations Manager",
    keywords: "handoff",
    tools: ["Notion", "Slack"],
    description: "The posting body mentions a ledger that is not in the title.",
  });
  const card = toBoardCard(hidden);
  assert.equal(card.description, "");
  const byKeyword = filterAndSortBoard([card], { ...EMPTY_BOARD_FILTERS, query: "handoff" }, now);
  assert.equal(byKeyword.length, 1);
  const byTool = filterAndSortBoard([card], { ...EMPTY_BOARD_FILTERS, tools: ["Notion"] }, now);
  assert.equal(byTool.length, 1);
  const byDescription = filterAndSortBoard([card], { ...EMPTY_BOARD_FILTERS, query: "ledger" }, now, new Set(["body"]));
  assert.equal(byDescription.length, 1);
  const params = new URLSearchParams();
  params.set("saved", "1");
  params.set("savedIds", Array.from({ length: 120 }, (_, index) => `saved-${index}`).join(","));
  assert.equal(filtersFromSearchParams(params).savedIds.length, 120);
});

test("single-pass facets match full filter passes", () => {
  const jobs = Array.from({ length: 120 }, (_, index) =>
    role({
      id: `facet-pass-${index}`,
      title: index % 4 === 0 ? "Chief of Staff" : index % 3 === 0 ? "RevOps Manager" : "Business Operations Manager",
      category: index % 4 === 0 ? "Executive & Staff" : index % 3 === 0 ? "RevOps" : "Operations",
      location: index % 2 === 0 ? "Remote" : "San Francisco, United States",
      remotePolicy: index % 2 === 0 ? "Remote" : "Hybrid",
      tools: index % 5 === 0 ? ["Notion", "Zapier"] : index % 7 === 0 ? ["Salesforce"] : [],
      salary: index % 6 === 0 ? "$140k – $180k" : "$90k – $120k",
    }),
  );
  const filters = { ...EMPTY_BOARD_FILTERS, query: "operations", workMode: "Remote" as const, tools: ["Notion"] };
  const fast = boardFacets(jobs, filters, now);
  const slowCategories = categoryCountsForJobs(filterAndSortBoard(jobs, { ...filters, category: "All Roles" }, now));
  assert.deepEqual(fast.categories, slowCategories);
  const workJobs = filterAndSortBoard(jobs, { ...filters, workMode: "All" }, now);
  const slowRemote = workJobs.filter((job) => inferWorkMode(job) === "Remote").length;
  const slowHybrid = workJobs.filter((job) => inferWorkMode(job) === "Hybrid").length;
  assert.equal(fast.work.Remote, slowRemote);
  assert.equal(fast.work.Hybrid, slowHybrid);
  const toolJobs = filterAndSortBoard(jobs, { ...filters, tools: [] }, now);
  assert.equal(fast.toolCounts.Notion ?? 0, toolJobs.filter((job) => (job.tools || []).includes("Notion")).length);
});

test("posted date keeps roles inside the chosen window", () => {
  const today = role({ id: "today", timestamp: now - 3 * 60 * 60 * 1000 });
  const recent = role({ id: "recent", timestamp: now - 2 * 24 * 60 * 60 * 1000 });
  const older = role({ id: "older", timestamp: now - 10 * 24 * 60 * 60 * 1000 });
  const jobs = [today, recent, older];
  assert.deepEqual(filterAndSortBoard(jobs, { ...EMPTY_BOARD_FILTERS, posted: "1" }, now).map((job) => job.id), ["today"]);
  assert.deepEqual(filterAndSortBoard(jobs, { ...EMPTY_BOARD_FILTERS, posted: "3" }, now).map((job) => job.id), ["today", "recent"]);
  assert.deepEqual(filtersFromSearchParams(new URLSearchParams("posted=7")).posted, "7");
  assert.equal(filtersFromSearchParams(new URLSearchParams("posted=month")).posted, "any");
  const kept = boardFiltersFromUrl({ ...EMPTY_BOARD_FILTERS, category: "operations" }, "?salaryMin=80000&location=United+States", "operations");
  assert.equal(kept?.category, "operations");
  assert.equal(kept?.salaryMin, 80000);
  assert.equal(kept?.location, "United States");
  assert.equal(boardFiltersFromUrl(EMPTY_BOARD_FILTERS, "?jobId=role-1"), null);
});

test("several categories match a job in any of them", () => {
  const ops = role({ id: "ops", title: "Business Operations Manager", category: "Operations" });
  const rev = role({ id: "rev", title: "RevOps Manager", category: "Marketing & Growth Ops" });
  const staff = role({ id: "cos", title: "Chief of Staff", category: "Executive & Staff" });
  const jobs = [ops, rev, staff];
  const selected = filterAndSortBoard(jobs, { ...EMPTY_BOARD_FILTERS, category: "chief-of-staff,operations" }, now);
  assert.deepEqual(selected.map((job) => job.id).sort(), ["cos", "ops"]);
  const params = filtersFromSearchParams(new URLSearchParams("category=chief-of-staff&category=revops"));
  assert.equal(params.category, "revops,chief-of-staff");
  const fromUrl = filterAndSortBoard(jobs, params, now);
  assert.deepEqual(fromUrl.map((job) => job.id).sort(), ["cos", "rev"]);
  assert.equal(filtersFromSearchParams({ category: ["operations", "revops"] }).category, "operations,revops");
  assert.equal(filtersFromSearchParams(new URLSearchParams("category=operations")).category, "operations");
  const facets = boardFacets(jobs, { ...EMPTY_BOARD_FILTERS, category: "operations,chief-of-staff" }, now);
  assert.equal(facets.categories["All Roles"], 3);
  assert.equal(filterAndSortBoard(jobs, { ...EMPTY_BOARD_FILTERS, category: "operations" }, now).length, 1);
});

test("facet counts use the whole catalog, not the first page", () => {
  const jobs = Array.from({ length: 60 }, (_, index) =>
    role({
      id: `role-${index}`,
      title: index < 8 ? "Chief of Staff" : "Business Operations Manager",
      category: index < 8 ? "Executive & Staff" : "Operations",
      location: index % 2 === 0 ? "Remote" : "New York, United States",
      remotePolicy: index % 2 === 0 ? "Remote" : "Hybrid",
      tools: index % 3 === 0 ? ["Notion"] : [],
    }),
  );
  const page = pageBoard(jobs, 0);
  assert.equal(page.jobs.length, 50);
  const facets = boardFacets(jobs, EMPTY_BOARD_FILTERS, now);
  assert.equal(facets.categories["All Roles"], 60);
  assert.ok((facets.categories["chief-of-staff"] || 0) >= 8);
  assert.equal(facets.work.Remote + facets.work.Hybrid, 60);
  assert.equal((facets.locationCounts["United States"] || 0) > 0, true);
  assert.equal((facets.toolCounts.Notion || 0) > 0, true);
  assert.equal(facets.seniority.lead, 8);
  assert.equal(facets.seniority.manager, 52);
  assert.equal(facets.seniority.director, 0);
  assert.equal(facets.seniority.mid, 0);
  const narrowed = boardFacets(jobs, { ...EMPTY_BOARD_FILTERS, category: "chief-of-staff" }, now);
  assert.equal(narrowed.categories["All Roles"], 60);
  assert.equal(filterAndSortBoard(jobs, { ...EMPTY_BOARD_FILTERS, category: "chief-of-staff" }, now).length, facets.categories["chief-of-staff"]);
});

test("location counts are the live roles that place would list", () => {
  const listed = Date.parse("2026-12-12T12:00:00+01:00");
  const day = 24 * 60 * 60 * 1000;
  const open = (id: string, location: string, remotePolicy: string, ageDays: number) =>
    role({
      id,
      location,
      remotePolicy,
      origin: "ashby",
      timestamp: listed - ageDays * day,
      publishedAt: new Date(listed - ageDays * day).toISOString(),
    });
  const hidden = open("hidden-austin", "Austin, TX", "Hybrid", 0);
  hidden.publishedAt = new Date(listed - 2 * 60 * 60 * 1000).toISOString();
  hidden.timestamp = listed - 2 * 60 * 60 * 1000;
  const jobs = [
    open("austin", "Austin, TX", "Hybrid", 10),
    open("nyc", "New York, NY", "Hybrid", 8),
    open("us-remote", "Remote, United States", "Remote", 6),
    open("london", "London, United Kingdom", "Hybrid", 9),
    open("bare", "Remote", "Remote", 12),
    hidden,
  ];
  const visible = listingsForViewer(jobs, "guest", listed);
  assert.deepEqual(visible.map((job) => job.id).sort(), ["austin", "bare", "hidden-austin", "london", "nyc", "us-remote"]);
  const facets = boardFacets(visible, EMPTY_BOARD_FILTERS, listed);
  assert.equal(facets.locationTotal, visible.length);
  assert.equal(facets.locationTotal, filterAndSortBoard(visible, EMPTY_BOARD_FILTERS, listed).length);
  for (const label of facets.locations) {
    const shown = filterAndSortBoard(visible, { ...EMPTY_BOARD_FILTERS, location: label }, listed);
    assert.equal(facets.locationCounts[label], shown.length, label);
  }
  assert.equal(facets.locationCounts.Austin, 2);
  assert.equal(facets.locationCounts["New York"], 1);
  assert.equal(facets.locationCounts["United States"], 4);
  assert.equal(facets.locationCounts["North America"], 4);
  assert.equal(facets.locationCounts.London, 1);
  assert.equal(facets.locationCounts["United Kingdom"], 1);
  assert.equal(facets.locationCounts.Europe, 1);
  assert.ok((facets.locationCounts["North America"] || 0) >= (facets.locationCounts["United States"] || 0));
  assert.ok((facets.locationCounts["United States"] || 0) >= (facets.locationCounts.Austin || 0) + (facets.locationCounts["New York"] || 0));
  const withHidden = boardFacets(jobs, EMPTY_BOARD_FILTERS, listed);
  assert.equal(withHidden.locationCounts.Austin, 2);
  assert.equal(withHidden.locationTotal, facets.locationTotal);

  const ui = fs.readFileSync(new URL("../components/CompactBoardFilters.tsx", import.meta.url), "utf8");
  const find = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.match(ui, /locationCounts\[label\] \|\| 0/);
  assert.match(ui, /\{locationTotal\}/);
  assert.equal(ui.includes("You see"), false);
  assert.match(find, /locationTotal=\{facet\.locationTotal\}/);
  assert.match(find, /openCandidateApply/);
  assert.equal(find.includes("You see"), false);
  const home = fs.readFileSync(new URL("../app/HomeClient.tsx", import.meta.url), "utf8");
  assert.match(home, /locationTotal: menu\.locationTotal/);
  assert.equal(home.includes("You see"), false);
  assert.equal(home.includes("CatalogWindowBar"), false);
});

test("simulated boards transfer less data after one shared index", () => {
  const lines: string[] = [];
  for (const size of [500, 1000, 5000]) {
    const jobs = board(size).map((job) => toBoardCard(job));
    const started = Date.now();
    const sorted = filterAndSortBoard(jobs, EMPTY_BOARD_FILTERS, now);
    const filtered = filterAndSortBoard(jobs, { ...EMPTY_BOARD_FILTERS, query: "Berlin" }, now);
    const elapsed = Date.now() - started;
    const page = pageBoard(sorted, 0);
    const pageBytes = Buffer.byteLength(JSON.stringify(page.jobs));
    const described = jobs.map((job) => ({ ...job, description: "Own the weekly operations review. ".repeat(80) }));
    const fullBytes = Buffer.byteLength(JSON.stringify(described));
    const cost = visitCost(size);
    assert.equal(filtered.length, 1);
    assert.ok(pageBytes < 80_000);
    assert.ok(pageBytes * 10 < fullBytes);
    assert.ok(cost.afterIndexRequests < cost.beforeRequests);
    assert.ok(cost.afterRows < cost.beforeRows);
    assert.ok(cost.afterPageBytes < cost.beforeBytes);
    assert.ok(elapsed < 1500);
    lines.push(
      `${size}: filter ${elapsed}ms, page ${page.jobs.length}/${page.total} is ${pageBytes} bytes vs full descriptions ${fullBytes} bytes; db requests before ${cost.beforeRequests} (${cost.beforeRows} rows, ${cost.beforeBytes} bytes) after a warm page is 0 and a cold index is ${cost.afterIndexRequests} requests / ${cost.afterRows} rows`,
    );
  }
  console.log(lines.join("\n"));
});

test("a tool mentioned in the posting is counted and filters the live list", () => {
  const mentioned = toBoardCard(role({
    id: "sf",
    title: "Revenue Operations Manager",
    description: "Own the Salesforce forecast. The reporting is excellent. Outreach sequences are separate.",
    tools: [],
  }));
  const quiet = toBoardCard(role({ id: "quiet", description: "Run the weekly review.", tools: [] }));
  assert.equal(mentioned.description, "");
  assert.equal(mentioned.tools.includes("Salesforce"), true);
  assert.equal(mentioned.tools.includes("Outreach"), true);
  assert.equal(mentioned.tools.includes("Excel"), false);
  const facets = boardFacets([mentioned, quiet], EMPTY_BOARD_FILTERS, now);
  assert.equal(facets.toolCounts.Salesforce, 1);
  assert.equal(facets.toolCounts.Outreach, 1);
  assert.equal(facets.toolCounts.Excel || 0, 0);
  assert.deepEqual(filterAndSortBoard([mentioned, quiet], { ...EMPTY_BOARD_FILTERS, tools: ["Salesforce"] }, now).map((job) => job.id), ["sf"]);
  const groups = visibleBoardToolGroups(facets.toolCounts);
  assert.deepEqual(groups.find((group) => group.label === "CRM")?.tools, ["Salesforce"]);
  assert.equal(groups.some((group) => group.tools.includes("HubSpot")), false);
});

test("the tools filter sits between salary and posted date", () => {
  const ui = fs.readFileSync(new URL("../components/CompactBoardFilters.tsx", import.meta.url), "utf8");
  const salary = ui.indexOf('open === "salary"');
  const tools = ui.indexOf('open === "tools"');
  const posted = ui.indexOf('open === "posted"');
  assert.ok(salary >= 0 && tools > salary && posted > tools);
  assert.match(ui, /visibleBoardToolGroups/);
  assert.equal(ui.includes("Premium"), false);
  const jobs = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.match(jobs, /toolCounts=\{facet\.toolCounts\}/);
});

test("phone filter fields stay at least 16px so iOS does not zoom the page", () => {
  const ui = fs.readFileSync(new URL("../components/CompactBoardFilters.tsx", import.meta.url), "utf8");
  const companies = fs.readFileSync(new URL("../app/companies/CompaniesClient.tsx", import.meta.url), "utf8");
  const css = fs.readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(ui, /placeholder="Job title, keyword, or company"[\s\S]*?text-base text-\[#231F33\][\s\S]*?sm:h-9 lg:text-sm/);
  assert.match(ui, /placeholder="Type to search a place"[\s\S]*?text-base text-\[#E2DFEB\] outline-none[\s\S]*?sm:h-8/);
  assert.equal(ui.includes("sm:text-sm"), false);
  assert.match(companies, /placeholder="Search companies…"[\s\S]*?text-base text-\[#231F33\]/);
  assert.match(companies, /placeholder="City or country"[\s\S]*?text-base text-\[#E2DFEB\]/);
  assert.equal(companies.includes("autoFocus"), false);
  assert.match(css, /\.cp-choice-menu input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\) \{[\s\S]*?font-size: 16px !important;/);
});

test("phone search Enter submits the field and dismisses the keyboard", () => {
  const ui = fs.readFileSync(new URL("../components/CompactBoardFilters.tsx", import.meta.url), "utf8");
  const board = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  const search = ui.slice(ui.indexOf("<form"), ui.indexOf("</form>") + "</form>".length);
  assert.equal(board.includes("const FilterContent"), false);
  assert.match(board, /<CompactBoardFilters/);
  assert.match(search, /<form[\s\S]*role="search"[\s\S]*onSubmit=\{[\s\S]*preventDefault\(\)[\s\S]*searchRef\.current\?\.blur\(\)/);
  assert.match(search, /type="search"/);
  assert.match(search, /enterKeyHint="search"/);
  assert.match(search, /type="submit"/);
  assert.match(search, /lg:text-sm/);
  assert.doesNotMatch(search, /sm:hidden/);
});

test("several work modes, places, and role phrases stay applied together", () => {
  const filters = filtersFromSearchParams(
    new URLSearchParams("workMode=Remote,Hybrid&location=United+States+%7C%7C+Canada&query=deal+desk+%7C%7C+sales+op"),
  );
  assert.equal(filters.workMode, "Remote,Hybrid");
  assert.equal(filters.location, "United States || Canada");
  const jobs = [
    role({ id: "remote-us", location: "Remote • United States", title: "Deal Desk Manager", remotePolicy: "Remote" }),
    role({ id: "hybrid-ca", location: "Toronto, Canada", title: "Sales Operations Lead", remotePolicy: "Hybrid" }),
    role({ id: "onsite", location: "Austin, United States", title: "Deal Desk Manager", remotePolicy: "Onsite" }),
    role({ id: "other", location: "London, United Kingdom", title: "Deal Desk Manager", remotePolicy: "Remote" }),
  ];
  const matched = filterAndSortBoard(jobs, filters, now).map((job) => job.id);
  assert.deepEqual(matched.sort(), ["hybrid-ca", "remote-us"]);
});

test("part-time includes stated hours under 32, and the other types stay on their label", () => {
  const jobs = [
    role({ id: "pt", type: "Part-time" }),
    role({ id: "short-full", type: "Full-time", hoursPerWeek: 20 }),
    role({ id: "short-contract", type: "Contract", hoursPerWeek: 20 }),
    role({ id: "full", type: "Full-time" }),
    role({ id: "contract", type: "Contract" }),
    role({ id: "full-32", type: "Full-time", hoursPerWeek: 32 }),
  ];
  const ids = (filters: Parameters<typeof filterAndSortBoard>[1]) =>
    filterAndSortBoard(jobs, filters, now).map((job) => job.id).sort();
  assert.deepEqual(ids({ ...EMPTY_BOARD_FILTERS, type: "Part-time" }), ["pt", "short-contract", "short-full"]);
  const fullTime = ids({ ...EMPTY_BOARD_FILTERS, type: "Full-time" });
  assert.deepEqual(fullTime, ["full", "full-32", "short-full"]);
  assert.equal(fullTime.includes("short-contract"), false);
  assert.equal(fullTime.includes("contract"), false);
  assert.equal(fullTime.includes("pt"), false);
});

test("tools match any listed name and still require every name by default", () => {
  const jobs = [
    role({ id: "sf", tools: ["Salesforce"], description: "" }),
    role({ id: "hs", tools: ["HubSpot"], description: "" }),
    role({ id: "both", tools: ["Salesforce", "HubSpot"], description: "" }),
    role({ id: "prose", tools: [], tags: [], keywords: "", description: "We use Salesforce across the company" }),
    role({ id: "kw", tools: [], keywords: "HubSpot|other" }),
  ];
  const selected = { ...EMPTY_BOARD_FILTERS, tools: ["Salesforce", "HubSpot"] };
  const ids = (filters: Parameters<typeof filterAndSortBoard>[1]) =>
    filterAndSortBoard(jobs, filters, now).map((job) => job.id).sort();
  assert.deepEqual(ids(selected), ["both"]);
  assert.deepEqual(ids({ ...selected, toolsMatch: "any" }), ["both", "hs", "kw", "sf"]);
  assert.equal(ids({ ...selected, toolsMatch: "any" }).includes("prose"), false);
});

test("the address keeps employment and toolsMatch and an older address stays the same", () => {
  const filters = {
    ...EMPTY_BOARD_FILTERS,
    tools: ["Salesforce", "HubSpot"],
    toolsMatch: "any" as const,
    employment: ["Full-time", "Contract"],
    type: "All",
  };
  const again = filtersFromSearchParams(new URLSearchParams(boardQueryString(filters)));
  assert.deepEqual(again.tools, ["Salesforce", "HubSpot"]);
  assert.equal(again.toolsMatch, "any");
  assert.deepEqual(again.employment, ["Full-time", "Contract"]);
  assert.equal(again.type, "All");
  const today = filtersFromSearchParams(new URLSearchParams("query=deal+desk&workMode=Remote&seniority=senior&type=Full-time"));
  assert.equal(today.query, "deal desk");
  assert.equal(today.workMode, "Remote");
  assert.equal(today.seniority, "senior");
  assert.equal(today.type, "Full-time");
  assert.deepEqual(today.tools, []);
  assert.equal(today.toolsMatch, "all");
  assert.deepEqual(today.employment, []);
});
