import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import type { Job } from "../types";
import { publicBoardModel } from "./boardFilterIndex";
import { EMPTY_BOARD_FILTERS } from "./boardListQuery";
import { CATEGORY_SLUGS } from "./categories";
import { REMOTE_ROLE_PAGES } from "./remoteRolePages";
import {
  PROFESSION_INDEX_MIN,
  PROFESSION_PAGE_CAP,
  PROFESSION_PAGES,
  indexableProfessionPages,
  jobsOnProfessionPage,
  professionBySlug,
  professionJobsForGoogle,
  professionPathsCollide,
  professionSalaryStat,
  selectProfessionPages,
} from "./professionPages";

const now = Date.parse("2026-12-13T16:00:00.000Z");
const day = 24 * 60 * 60 * 1000;

function role(partial: Partial<Job> & { id: string; title: string }): Job {
  return {
    id: partial.id,
    title: partial.title,
    company: partial.company || "Northwind",
    location: partial.location ?? "Remote",
    type: partial.type || "Full-time",
    salary: partial.salary ?? "",
    postedAt: "",
    category: partial.category || "Operations",
    description: partial.description || "",
    tags: partial.tags || [],
    tools: partial.tools || [],
    remotePolicy: partial.remotePolicy ?? "Remote",
    logo: "",
    applyUrl: partial.applyUrl || "https://example.com/jobs/1",
    timestamp: "timestamp" in partial ? partial.timestamp : now - 10 * day,
    publishedAt: partial.publishedAt ?? "2026-11-01T12:00:00.000Z",
    origin: partial.origin ?? "ashby",
    status: partial.status ?? "published",
    companyVerified: partial.companyVerified,
  };
}

test("profession paths stay off category and remote URLs, and off seniority pages", () => {
  assert.equal(professionPathsCollide().length, 0);
  for (const page of PROFESSION_PAGES) {
    assert.equal(page.path, `/remote-jobs/${page.slug}`);
    assert.equal(CATEGORY_SLUGS.includes(page.slug as (typeof CATEGORY_SLUGS)[number]), false);
    assert.equal(REMOTE_ROLE_PAGES.some((remote) => remote.path === page.path), false);
    assert.equal(/senior|director|junior|united|salary|resume|tool/.test(page.slug), false);
    assert.equal(/\bmanager\b/.test(page.slug) && !/(^|-)program-manager$/.test(page.slug), false);
  }
  assert.equal(professionBySlug("chief-of-staff"), null);
  assert.equal(professionBySlug("product-operations"), null);
  assert.equal(professionBySlug("business-operations"), null);
  assert.equal(professionBySlug("revops-manager"), null);
  assert.ok(professionBySlug("revenue-operations-analyst"));
  assert.ok(professionBySlug("sales-operations-analyst"));
  assert.equal(professionBySlug("operations-manager"), null);
  assert.ok(professionBySlug("revenue-operations"));
  assert.ok(professionBySlug("gtm-engineer"));
  assert.ok(professionBySlug("program-manager"));
  assert.ok(professionBySlug("business-systems-analyst"));
  assert.ok(professionBySlug("gtm-program-manager"));
  assert.ok(professionBySlug("product-marketing-operations"));
  assert.equal(professionBySlug("gtm-operations")?.path, "/remote-jobs/gtm-operations");
});

test("the new remote profession pages match their titles and stay narrower than the family hubs", () => {
  const manager = professionBySlug("program-manager")!;
  const analyst = professionBySlug("business-systems-analyst")!;
  const gtmManager = professionBySlug("gtm-program-manager")!;
  const marketing = professionBySlug("product-marketing-operations")!;
  const jobs = [
    role({ id: "pm", title: "Program Manager, Strategy & Operations (Remote)" }),
    role({ id: "gtm-pm", title: "GTM Program Manager" }),
    role({ id: "hybrid-pm", title: "Staff Program Manager – Product Operations & NPI", location: "Hybrid • Berlin", remotePolicy: "Hybrid" }),
    role({ id: "tpm", title: "Principal Technical Program Manager, GTM Integration & Launch" }),
    role({ id: "carrier", title: "Program Manager, Carrier Operations & Governance" }),
    role({ id: "bsa", title: "Senior Business Systems Analyst" }),
    role({ id: "systems", title: "Business Systems Manager" }),
    role({ id: "pmo", title: "Product Marketing Operations Manager | UK | Remote" }),
    role({ id: "mops", title: "Marketing Operations Manager" }),
  ];
  assert.deepEqual(
    jobsOnProfessionPage(jobs, manager, now)
      .map((job) => job.id)
      .sort(),
    ["gtm-pm", "pm"],
  );
  assert.deepEqual(jobsOnProfessionPage(jobs, analyst, now).map((job) => job.id), ["bsa"]);
  assert.deepEqual(jobsOnProfessionPage(jobs, gtmManager, now).map((job) => job.id), ["gtm-pm"]);
  assert.deepEqual(jobsOnProfessionPage(jobs, marketing, now).map((job) => job.id), ["pmo"]);
});

test("a page lists remote public roles in that profession and leaves the others out", () => {
  const revenue = professionBySlug("revenue-operations")!;
  const sales = professionBySlug("sales-operations")!;
  const deal = professionBySlug("deal-desk")!;
  const jobs = [
    role({ id: "rev", title: "Revenue Operations Manager" }),
    role({ id: "revops", title: "RevOps Manager" }),
    role({ id: "sales", title: "Sales Operations Manager" }),
    role({ id: "both", title: "Sales Operations Manager - Deal Desk" }),
    role({ id: "hybrid", title: "Revenue Operations Analyst", location: "Hybrid • Berlin", remotePolicy: "Hybrid" }),
    role({ id: "office", title: "Director of Revenue Operations", location: "New York", remotePolicy: "Onsite" }),
    role({ id: "draft", title: "Revenue Operations Lead", status: "draft" }),
    role({ id: "early", title: "Head of Revenue Operations", publishedAt: "2026-12-12T12:00:00.000Z", timestamp: now - 2 * day }),
    role({
      id: "employer",
      title: "Revenue Operations Associate",
      origin: "employer",
      publishedAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      timestamp: now - 2 * 60 * 60 * 1000,
    }),
  ];
  assert.deepEqual(jobsOnProfessionPage(jobs, revenue, now).map((job) => job.id).sort(), ["early", "employer", "rev", "revops"]);
  assert.deepEqual(jobsOnProfessionPage(jobs, sales, now).map((job) => job.id).sort(), ["both", "sales"]);
  assert.deepEqual(jobsOnProfessionPage(jobs, deal, now).map((job) => job.id), ["both"]);
});

test("fewer than five public roles is not a page, and the cap keeps the strongest", () => {
  assert.equal(PROFESSION_INDEX_MIN, 5);
  const thin = Array.from({ length: 4 }, (_, index) => role({ id: `g${index}`, title: "GTM Operations Manager" }));
  assert.deepEqual(indexableProfessionPages(thin, now), []);
  const deal = Array.from({ length: 5 }, (_, index) => role({ id: `d${index}`, title: "Deal Desk Analyst" }));
  const pages = indexableProfessionPages(deal, now);
  assert.deepEqual(pages.map((entry) => entry.page.path), ["/remote-jobs/deal-desk"]);
  assert.equal(pages[0].count, 5);
  const kept = Array.from({ length: 4 }, (_, index) => role({ id: `k${index}`, title: "Deal Desk Analyst" }));
  assert.deepEqual(
    indexableProfessionPages(kept, now).map((entry) => entry.page.path),
    ["/remote-jobs/deal-desk"],
  );

  const ranked = Array.from({ length: 21 }, (_, index) => ({ slug: `role-${String(index).padStart(2, "0")}`, count: 30 - index }));
  const picked = selectProfessionPages(ranked);
  assert.equal(picked.length, PROFESSION_PAGE_CAP);
  assert.equal(picked[0].slug, "role-00");
  assert.equal(picked.some((row) => row.slug === "role-20"), false);
  assert.deepEqual(selectProfessionPages([{ slug: "thin", count: 4 }]), []);
});

test("a public role older than the Google window stays on the page and off the fresh list", () => {
  const page = professionBySlug("revenue-operations")!;
  const jobs = [
    role({ id: "fresh", title: "Revenue Operations Manager", timestamp: now - 5 * day }),
    role({ id: "stale", title: "Revenue Operations Analyst", timestamp: now - 40 * day }),
    role({ id: "undated", title: "RevOps Lead", timestamp: undefined }),
  ];
  const listed = jobsOnProfessionPage(jobs, page, now);
  assert.deepEqual(listed.map((job) => job.id), ["fresh", "stale", "undated"]);
  assert.deepEqual(professionJobsForGoogle(listed, now).map((job) => job.id), ["fresh"]);
});

test("salary stats use USD listing ranges and stay hidden below the salary-page bar", () => {
  const place = { location: "Remote", remotePolicy: "Remote", description: "" };
  assert.equal(
    professionSalaryStat([
      { ...place, salary: "$100k–$120k a year" },
      { ...place, salary: "$140k–$160k a year" },
    ]),
    null,
  );
  assert.equal(
    professionSalaryStat([
      { ...place, salary: "€80k–€100k a year" },
      { ...place, salary: "€90k–€110k a year" },
      { ...place, salary: "€100k–€120k a year" },
    ]),
    null,
  );
  const stat = professionSalaryStat([
    { ...place, salary: "$100k–$120k a year" },
    { ...place, salary: "$140k–$160k a year" },
    { ...place, salary: "$180k–$200k a year" },
    { ...place, salary: "€90k–€110k a year" },
  ]);
  assert.equal(stat?.count, 3);
  assert.equal(stat?.median, 150000);
  assert.equal(stat?.low, 100000);
  assert.equal(stat?.high, 200000);
});

test("a profession page sorts the whole list by date before the first page", () => {
  const listedAt = Date.parse("2026-12-17T12:00:00.000Z");
  const day = 24 * 60 * 60 * 1000;
  const strategy = (id: string, company: string, daysAgo: number) =>
    role({
      id,
      title: "Strategy and Operations Lead",
      company,
      timestamp: listedAt - daysAgo * day,
    });
  const jobs = [
    strategy("sentinel", "SentinelOne", 37),
    strategy("stripe", "Stripe", 48),
    strategy("engine", "Engine", 72),
    strategy("wing-newer", "Wing", 8),
    strategy("wing-second", "Wing", 8),
  ];
  const spread = publicBoardModel(jobs, listedAt);
  assert.ok(spread.index.findIndex((job) => job.id === "engine") < spread.index.findIndex((job) => job.id === "wing-second"));
  const dated = publicBoardModel(jobs, listedAt, { ...EMPTY_BOARD_FILTERS, sort: "newest" });
  const ids = dated.index.map((job) => job.id);
  assert.deepEqual(ids.slice(0, 2).sort(), ["wing-newer", "wing-second"]);
  assert.ok(ids.indexOf("wing-second") < ids.indexOf("engine"));
  assert.ok(ids.indexOf("wing-newer") < ids.indexOf("sentinel"));
  assert.deepEqual(dated.cards.map((job) => job.id), ids);
  const screen = fs.readFileSync(new URL("../components/ProfessionScreen.tsx", import.meta.url), "utf8");
  assert.match(screen, /sort: "newest"/);
  assert.match(screen, /initialSort="newest"/);
});
