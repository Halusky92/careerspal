import assert from "node:assert/strict";
import test from "node:test";
import type { Job } from "../types";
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

test("the batch is the four remote role pages and nothing thinner", () => {
  assert.deepEqual(
    REMOTE_ROLE_PAGES.map((page) => page.path),
    ["/remote-revops-jobs", "/remote-operations-jobs", "/remote-automation-jobs", "/remote-product-operations-jobs"],
  );
  for (const page of REMOTE_ROLE_PAGES) {
    assert.equal(page.path.split("/").length, 2);
    assert.equal(page.path.includes("senior"), false);
    assert.equal(page.path.includes("united"), false);
  }
  const titles = new Set(REMOTE_ROLE_PAGES.map((page) => page.title));
  const descriptions = new Set(REMOTE_ROLE_PAGES.map((page) => page.description));
  const headings = new Set(REMOTE_ROLE_PAGES.map((page) => page.h1));
  const intros = new Set(REMOTE_ROLE_PAGES.map((page) => page.intro));
  assert.equal(titles.size, 4);
  assert.equal(descriptions.size, 4);
  assert.equal(headings.size, 4);
  assert.equal(intros.size, 4);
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

test("the first 24 hours stay off the public page, and an employer post does not", () => {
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
    ["employer", "public"],
  );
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
    ["/remote-revops-jobs"],
  );
  assert.equal(pages[0].count, 3);
});

test("salary is shown only when the listing has it", () => {
  assert.equal(remoteRoleSalaryLabel({ salary: "" }), "");
  assert.equal(remoteRoleSalaryLabel({ salary: "   " }), "");
  assert.match(remoteRoleSalaryLabel({ salary: "$140k–$170k a year", location: "Remote", remotePolicy: "Remote" }), /140k/);
});
