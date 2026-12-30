import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import type { Job } from "../types";
import { professionBySlug, professionHeading } from "./professionPages";
import {
  REMOTE_ROLE_PAGES,
  indexableRemoteRolePages,
  jobsOnRemoteRolePage,
  remoteRolePageByPath,
  remoteRolePageIsIndexable,
  remoteRoleSalaryLabel,
} from "./remoteRolePages";

const now = Date.parse("2026-12-03T12:00:00.000Z");

function role(partial: Partial<Job> & { id: string; title: string }): Job {
  return {
    id: partial.id,
    title: partial.title,
    company: partial.company || "Northwind",
    location: partial.location ?? "Remote",
    type: partial.type || "Full-time",
    salary: partial.salary ?? "$120k–$150k",
    postedAt: "",
    category: partial.category || "",
    description: partial.description || "",
    tags: partial.tags || [],
    tools: partial.tools || [],
    remotePolicy: partial.remotePolicy ?? "Remote",
    logo: "",
    applyUrl: partial.applyUrl || "https://example.com/jobs/1",
    timestamp: partial.timestamp ?? now - 10 * 24 * 60 * 60 * 1000,
    publishedAt: partial.publishedAt,
    origin: partial.origin,
    status: partial.status ?? "published",
  };
}

const revops = remoteRolePageByPath("/remote-revops-jobs")!;
const operations = remoteRolePageByPath("/remote-operations-jobs")!;
const automation = remoteRolePageByPath("/remote-automation-jobs")!;
const productOps = remoteRolePageByPath("/remote-product-operations-jobs")!;
const businessOps = remoteRolePageByPath("/remote-business-operations-jobs")!;
const systems = remoteRolePageByPath("/remote-systems-jobs")!;
const chiefOfStaff = remoteRolePageByPath("/remote-chief-of-staff-jobs")!;

test("profession pages keep the original four and add only whole professions", () => {
  assert.deepEqual(
    REMOTE_ROLE_PAGES.map((page) => page.path),
    [
      "/remote-revops-jobs",
      "/remote-operations-jobs",
      "/remote-automation-jobs",
      "/remote-product-operations-jobs",
      "/remote-business-operations-jobs",
      "/remote-systems-jobs",
      "/remote-chief-of-staff-jobs",
      "/remote-gtm-jobs",
    ],
  );
  for (const page of REMOTE_ROLE_PAGES) {
    assert.equal(page.path.split("/").length, 2);
    assert.equal(page.path.includes("senior"), false);
    assert.equal(page.path.includes("united"), false);
    assert.equal(page.path.includes("salary"), false);
  }
  const titles = new Set(REMOTE_ROLE_PAGES.map((page) => page.title));
  const descriptions = new Set(REMOTE_ROLE_PAGES.map((page) => page.description));
  const headings = new Set(REMOTE_ROLE_PAGES.map((page) => page.h1));
  const intros = new Set(REMOTE_ROLE_PAGES.map((page) => page.intro));
  assert.equal(titles.size, REMOTE_ROLE_PAGES.length);
  assert.equal(descriptions.size, REMOTE_ROLE_PAGES.length);
  assert.equal(headings.size, REMOTE_ROLE_PAGES.length);
  assert.equal(intros.size, REMOTE_ROLE_PAGES.length);
  const stem = (text: string) =>
    text
      .toLowerCase()
      .replace(/careerspal|remote|jobs|roles|operations|revops|automation|product|systems|chief of staff|business|salary/g, "")
      .replace(/[^a-z]+/g, " ")
      .trim();
  const stems = REMOTE_ROLE_PAGES.map((page) => stem(page.intro));
  assert.equal(new Set(stems).size, stems.length);
});

test("a page lists remote roles in that family and leaves the others out", () => {
  const jobs = [
    role({ id: "rev", title: "Revenue Operations Manager" }),
    role({ id: "sales", title: "Sales Operations Manager", location: "Remote • United States" }),
    role({ id: "ops", title: "Business Operations Manager", location: "Remote - US" }),
    role({ id: "auto", title: "Workflow Automation Specialist" }),
    role({ id: "product", title: "Product Operations Manager" }),
    role({ id: "hybrid", title: "Revenue Operations Analyst", location: "Hybrid • Berlin", remotePolicy: "Hybrid" }),
    role({ id: "office", title: "Director of Business Operations", location: "New York", remotePolicy: "" }),
    role({ id: "off", title: "Software Engineer", category: "Operations", location: "Remote", remotePolicy: "Remote" }),
    role({ id: "draft", title: "Marketing Operations Manager", status: "draft" }),
  ];

  const revopsIds = jobsOnRemoteRolePage(jobs, revops, now).map((job) => job.id);
  assert.deepEqual(revopsIds.sort(), ["rev", "sales"]);
  assert.deepEqual(jobsOnRemoteRolePage(jobs, operations, now).map((job) => job.id), ["ops"]);
  assert.deepEqual(jobsOnRemoteRolePage(jobs, automation, now).map((job) => job.id), ["auto"]);
  assert.deepEqual(jobsOnRemoteRolePage(jobs, productOps, now).map((job) => job.id), ["product"]);
});

test("a fresh sourced role stays on the public page with an employer post", () => {
  const recent = new Date(now - 60 * 60 * 1000).toISOString();
  const jobs = [
    role({ id: "public", title: "Revenue Operations Manager", publishedAt: "2026-11-01T12:00:00.000Z" }),
    role({ id: "early", title: "Sales Operations Manager", publishedAt: recent, timestamp: now - 60 * 60 * 1000 }),
    role({
      id: "employer",
      title: "GTM Operations Lead",
      publishedAt: recent,
      timestamp: now - 60 * 60 * 1000,
      origin: "employer",
    }),
  ];
  assert.deepEqual(
    jobsOnRemoteRolePage(jobs, revops, now).map((job) => job.id).sort(),
    ["early", "employer", "public"],
  );
});

test("business operations is the title, not the rest of the operations hub", () => {
  const jobs = [
    role({ id: "biz", title: "Director of Business Operations" }),
    role({ id: "bizops", title: "BizOps Manager", location: "Remote - US" }),
    role({ id: "short", title: "Business Ops Lead" }),
    role({ id: "director", title: "Director of Operations" }),
    role({ id: "strategy", title: "Strategy and Operations Lead", location: "Remote" }),
    role({ id: "both", title: "Revenue Operations, Business Operations" }),
    role({ id: "hybrid", title: "Business Operations Analyst", location: "Hybrid • Berlin", remotePolicy: "Hybrid" }),
    role({ id: "systems", title: "Business Systems Analyst" }),
    role({ id: "cos", title: "Chief of Staff" }),
  ];
  assert.deepEqual(
    jobsOnRemoteRolePage(jobs, businessOps, now).map((job) => job.id).sort(),
    ["biz", "bizops", "short"],
  );
  assert.deepEqual(jobsOnRemoteRolePage(jobs, systems, now).map((job) => job.id), ["systems"]);
  assert.deepEqual(jobsOnRemoteRolePage(jobs, chiefOfStaff, now).map((job) => job.id), ["cos"]);
  const operationsIds = jobsOnRemoteRolePage(jobs, operations, now).map((job) => job.id);
  assert.equal(operationsIds.includes("director"), true);
  assert.equal(operationsIds.includes("both"), false);
});

test("fewer than three public roles is not indexable and stays out of the sitemap set", () => {
  assert.equal(remoteRolePageIsIndexable(2), false);
  assert.equal(remoteRolePageIsIndexable(3), true);
  const jobs = [
    role({ id: "a", title: "Workflow Automation Specialist" }),
    role({ id: "b", title: "Automation Engineer" }),
    role({ id: "c", title: "Revenue Operations Manager" }),
    role({ id: "d", title: "Sales Operations Manager" }),
    role({ id: "e", title: "Marketing Operations Manager" }),
  ];
  const pages = indexableRemoteRolePages(jobs, now);
  assert.deepEqual(
    pages.map((entry) => entry.page.path),
    ["/remote-revops-jobs", "/remote-automation-jobs"],
  );
  assert.equal(pages[0].count, 3);
  const thinBusinessOps = [
    role({ id: "a", title: "Business Operations Manager" }),
    role({ id: "b", title: "BizOps Lead" }),
  ];
  assert.deepEqual(
    indexableRemoteRolePages(thinBusinessOps, now).map((entry) => entry.page.path),
    ["/remote-operations-jobs", "/remote-business-operations-jobs"],
  );
  assert.deepEqual(
    indexableRemoteRolePages([role({ id: "a", title: "Business Operations Manager" })], now),
    [],
  );
});

test("remote role pages use the jobs board, with search and filters", () => {
  const screen = fs.readFileSync(new URL("../components/RemoteRoleScreen.tsx", import.meta.url), "utf8");
  const profession = fs.readFileSync(new URL("../components/ProfessionScreen.tsx", import.meta.url), "utf8");
  const header = fs.readFileSync(new URL("../components/FamilyBoardHeader.tsx", import.meta.url), "utf8");
  const category = fs.readFileSync(new URL("../app/categories/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(screen, /boardIntro=\{boardIntro\}/);
  assert.match(screen, /Open on the board/);
  assert.match(screen, /<FamilyBoardHeader/);
  assert.match(screen, /boardStripStats/);
  assert.equal(screen.includes("sm:justify-between"), false);
  assert.match(screen, /hideCategory/);
  assert.match(screen, /freezeCatalog/);
  assert.match(screen, /boardPath=\{path\}/);
  assert.match(screen, /publicBoardModel/);
  assert.match(screen, /JobsClient/);
  assert.equal(screen.includes("PublicRoleCard"), false);
  assert.equal(screen.includes("cp-job-stack"), false);
  assert.match(profession, /boardIntro=\{boardIntro\}/);
  assert.match(profession, /<FamilyBoardHeader/);
  assert.match(profession, /All remote \$\{hub\.label\}/);
  assert.equal(profession.includes("sm:justify-between"), false);
  assert.match(header, /Email alerts/);
  assert.match(header, /text-2xl font-semibold tracking-tight sm:text-3xl/);
  assert.match(header, /max-w-2xl text-sm leading-6 text-indigo-100\/80/);
  assert.match(header, /PublicBoardHeader/);
  assert.match(header, /variant="inline"/);
  assert.match(category, /text-2xl font-semibold tracking-tight sm:text-3xl/);
  assert.match(category, /Email alerts/);
  const jobsBoard = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.match(jobsBoard, /boardIntro\.actionLabel/);
  assert.equal(jobsBoard.includes("boardIntro.title"), false);
  assert.equal(jobsBoard.includes("boardIntro.intro"), false);
  assert.match(jobsBoard, /Saved \(\$\{savedCount\}\)/);
  assert.equal(jobsBoard.includes("canUseSaved"), false);
  const pages = [
    "remote-revops-jobs",
    "remote-operations-jobs",
    "remote-automation-jobs",
    "remote-product-operations-jobs",
    "remote-business-operations-jobs",
    "remote-systems-jobs",
    "remote-chief-of-staff-jobs",
    "remote-gtm-jobs",
  ];
  for (const page of pages) {
    const source = fs.readFileSync(new URL(`../app/${page}/page.tsx`, import.meta.url), "utf8");
    assert.match(source, /RemoteRoleScreen/);
    assert.match(source, /export const revalidate = 300/);
    assert.equal(source.includes("force-dynamic"), false);
  }
  assert.match(screen, /loadCachedBoardCatalog/);
  assert.equal(screen.includes("getBoardCatalog"), false);
});

test("systems and business systems keep different titles and canonicals", () => {
  const systems = remoteRolePageByPath("/remote-systems-jobs")!;
  const business = professionBySlug("business-systems")!;
  assert.equal(systems.path, "/remote-systems-jobs");
  assert.equal(business.path, "/remote-jobs/business-systems");
  assert.notEqual(systems.path, business.path);
  assert.notEqual(systems.title, `${professionHeading(business)} — CareersPal`);
  assert.equal(systems.title.toLowerCase().includes("business systems"), false);
  assert.equal(systems.h1.toLowerCase().includes("business systems"), false);
  assert.equal(systems.description.toLowerCase().includes("business systems"), false);
  assert.match(professionHeading(business), /business systems/i);
  const remote = fs.readFileSync(new URL("../components/RemoteRoleScreen.tsx", import.meta.url), "utf8");
  const profession = fs.readFileSync(new URL("../components/ProfessionScreen.tsx", import.meta.url), "utf8");
  assert.match(remote, /alternates: \{ canonical \}/);
  assert.match(profession, /alternates: \{ canonical \}/);
});

test("remote GTM lists titles across hubs and leaves other remote roles out", () => {
  const gtm = remoteRolePageByPath("/remote-gtm-jobs")!;
  const jobs = [
    role({ id: "eng", title: "GTM Engineer" }),
    role({ id: "systems", title: "GTM Systems Engineer" }),
    role({ id: "ops", title: "Senior GTM Operations Manager" }),
    role({ id: "rev", title: "Revenue Operations Manager" }),
    role({ id: "hybrid", title: "GTM Engineer", location: "Hybrid • Berlin", remotePolicy: "Hybrid" }),
    role({ id: "stack", title: "Full Stack Engineer, GTM Systems" }),
  ];
  assert.deepEqual(
    jobsOnRemoteRolePage(jobs, gtm, now)
      .map((job) => job.id)
      .sort(),
    ["eng", "ops", "systems"],
  );
});

test("salary is shown only when the listing has it", () => {
  assert.equal(remoteRoleSalaryLabel({ salary: "" }), "");
  assert.equal(remoteRoleSalaryLabel({ salary: "   " }), "");
  assert.match(remoteRoleSalaryLabel({ salary: "$140k–$170k a year", location: "Remote", remotePolicy: "Remote" }), /140k/);
});
