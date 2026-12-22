import assert from "node:assert/strict";
import test from "node:test";
import { salaryBucketsFromJobs, salaryIndexFromJobs, salaryRoleFromJobs, salaryRoleStem } from "./salaryBoardSummary";

const role = {
  category: "Operations",
  location: "Remote",
  remotePolicy: "Remote",
  description: "",
};

test("salary insights stay in US dollars", () => {
  const buckets = salaryBucketsFromJobs([
    { ...role, salary: "$100k–$120k a year" },
    { ...role, salary: "$140k–$160k a year" },
    { ...role, salary: "$180k–$200k a year" },
    { ...role, salary: "SGD 239k a year", description: "The annual base salary for this role is 239,000 SGD." },
    {
      ...role,
      location: "Remote Canada",
      salary: "$109k–$155k a year",
      description: "United States: $108.5K – $155K base Canada : CA$150.5K - CA$215K base",
    },
  ]);
  assert.equal(buckets.length, 1);
  assert.equal(buckets[0].count, 3);
  assert.equal(buckets[0].min, 110000);
  assert.equal(buckets[0].max, 190000);
});

const revops = {
  category: "Marketing & Growth Ops",
  location: "Remote",
  remotePolicy: "Remote",
  description: "",
  company: "Northwind",
};

test("role names keep the job after a rank, and a place prefix does not split the role", () => {
  assert.equal(salaryRoleStem("Director, Revenue Operations"), "Director, Revenue Operations");
  assert.equal(salaryRoleStem("Senior Director, Revenue Operations"), "Director, Revenue Operations");
  assert.equal(salaryRoleStem("Sr. Director, Revenue Operations - Amer"), "Director, Revenue Operations");
  assert.equal(salaryRoleStem("(US) Sr. Revenue Operations Manager - Senior Living Partner"), "Revenue Operations Manager");
  assert.equal(salaryRoleStem("Revenue Operations Manager, Remote"), "Revenue Operations Manager");
  assert.equal(salaryRoleStem("Manager, Network Strategy & Operations"), "Manager, Network Strategy & Operations");

  const director = {
    category: "Marketing & Growth Ops",
    location: "Remote",
    remotePolicy: "Remote",
    description: "",
    company: "Northwind",
    salary: "$180k–$200k a year",
  };
  const jobs = [
    { ...director, id: "d1", title: "Director, Revenue Operations", company: "Northwind" },
    { ...director, id: "d2", title: "Senior Director, Revenue Operations", company: "Contoso" },
    { ...director, id: "d3", title: "Director, Revenue Operations (Mid-Market)", company: "Fabrikam" },
    { ...director, id: "m1", title: "Manager, Sales Operations", company: "Northwind" },
    { ...director, id: "m2", title: "Manager, Marketing Operations", company: "Contoso" },
    { ...director, id: "m3", title: "Senior Manager, Deal Desk", company: "Fabrikam" },
    { ...director, id: "x1", title: "BizOps Associate", salary: "$90k–$110k a year", company: "Other" },
  ];
  const index = salaryIndexFromJobs(jobs);
  const labels = index.categories.flatMap((block) => block.roles.map((role) => role.label));
  assert.equal(labels.includes("Director"), false);
  assert.equal(labels.includes("Manager"), false);
  assert.equal(labels.includes("Director, Revenue Operations"), true);
  const block = index.categories.find((item) => item.slug === "revops");
  assert.ok(block);
  assert.equal(block.listedCount, block.roles.reduce((sum, role) => sum + role.count, 0));
  assert.equal(block.count >= block.listedCount, true);
});

test("role pages use real listing midpoints and skip thin roles", () => {
  assert.equal(salaryRoleStem("Senior RevOps Manager (Remote)"), "RevOps Manager");
  const jobs = [
    { ...revops, id: "a", title: "Junior RevOps Manager", salary: "$80k–$100k a year", company: "Northwind" },
    { ...revops, id: "b", title: "RevOps Manager", salary: "$140k–$160k a year", company: "Contoso" },
    { ...revops, id: "c", title: "Senior RevOps Manager", salary: "$160k–$180k a year", company: "Contoso" },
    { ...revops, id: "d", title: "RevOps Manager", salary: "$180k–$200k a year", company: "Fabrikam" },
    { ...revops, id: "e", title: "Sales Operations", salary: "$90k–$110k a year" },
    { ...revops, title: "BizOps Associate", salary: "€80k a year", description: "The annual base salary is €80,000." },
  ];
  const index = salaryIndexFromJobs(jobs);
  assert.equal(index.postings, 5);
  assert.equal(index.companies, 3);
  const role = index.categories.flatMap((block) => block.roles).find((item) => item.label === "RevOps Manager");
  assert.ok(role);
  assert.equal(role.count, 4);
  assert.equal(role.barKind, "middle");
  assert.equal(role.median, 160000);
  assert.equal(index.categories.some((block) => block.roles.some((item) => item.label === "Sales Operations")), false);

  const page = salaryRoleFromJobs(jobs, role.slug);
  assert.ok(page);
  assert.equal(page.jobs.length, 4);
  assert.equal(page.jobs.every((job) => job.href.startsWith("/jobs/") && !job.href.includes("jobId=")), true);
  assert.equal(page.experience.length >= 2, true);
  assert.equal(salaryRoleFromJobs(jobs, "not-a-role"), null);
});

test("a GTM Engineer listing counts when the posting is GTM automation", () => {
  const posting = "Build go-to-market systems and internal process automation for revenue operations.";
  const jobs = ["Northwind", "Contoso", "Fabrikam"].map((company, index) => ({
    id: `gtm-${index}`,
    title: "GTM Engineer",
    description: posting,
    salary: "$140k–$160k a year",
    category: "Other",
    location: "Remote • United States",
    remotePolicy: "Remote",
    company,
  }));
  const role = salaryRoleFromJobs(jobs, "gtm-engineer");
  assert.ok(role);
  assert.equal(role.count, 3);
  const kept = salaryRoleFromJobs(
    [{ ...jobs[0], description: "Build the product API and the frontend." }, jobs[1], jobs[2]],
    "gtm-engineer",
  );
  assert.ok(kept);
  assert.equal(kept.count, 2);
  assert.equal(
    salaryRoleFromJobs(
      [
        { ...jobs[0], description: "Build the product API and the frontend." },
        { ...jobs[1], description: "Build the product API and the frontend." },
        jobs[2],
      ],
      "gtm-engineer",
    ),
    null,
  );
});

test("a published salary role stays listed with two USD listings", () => {
  const jobs = ["Onebrief", "Twist Bioscience"].map((company, index) => ({
    id: `sos-keep-${index}`,
    title: "Sales Operations Specialist",
    description: "",
    salary: "$130k–$150k a year",
    category: "Marketing & Growth Ops",
    location: "Remote • United States",
    remotePolicy: "Remote",
    company,
  }));
  const role = salaryRoleFromJobs(jobs, "sales-operations-specialist");
  assert.ok(role);
  assert.equal(role.count, 2);
  assert.equal(salaryRoleFromJobs(jobs, "gtm-operations"), null);
});

test("sales operations specialist mints at three USD listings", () => {
  const jobs = ["Onebrief", "Twist Bioscience", "Cohere"].map((company, index) => ({
    id: `sos-${index}`,
    title: index === 0 ? "Sales Operations Specialist" : "Senior Sales Operations Specialist",
    description: "",
    salary: "$130k–$150k a year",
    category: "Marketing & Growth Ops",
    location: "Remote • United States",
    remotePolicy: "Remote",
    company,
  }));
  const role = salaryRoleFromJobs(jobs, "sales-operations-specialist");
  assert.ok(role);
  assert.equal(role.count, 3);
});

test("the Program Manager salary page leaves carrier operations off", () => {
  const jobs = [
    "Program Manager, Strategy & Operations (Remote)",
    "Lead Program Manager - Strategy & Operations",
    "Program Manager, EPD Operations",
    "Program Manager, Carrier Operations & Governance",
    "Principal Technical Program Manager, GTM Integration & Launch",
  ].map((title, index) => ({
    id: `pm-${index}`,
    title,
    description: "",
    salary: "$120k–$140k a year",
    category: "Operations",
    location: "Remote",
    remotePolicy: "Remote",
    company: `Company ${index}`,
  }));
  const role = salaryRoleFromJobs(jobs, "program-manager");
  assert.ok(role);
  assert.equal(role.count, 3);
  assert.equal(
    role.jobs.some((job) => /carrier operations/i.test(job.title)),
    false,
  );
});

test("the updated line uses the last write, not a 2025 source post date", () => {
  const postedAt = Date.parse("2025-12-07T23:45:13.866Z");
  const updatedAt = Date.parse("2026-12-16T23:36:06.254Z");
  const jobs = ["Wing", "Northwind", "Contoso"].map((company, index) => ({
    ...revops,
    id: `gtm-${index}`,
    title: "GTM Automation Engineer",
    salary: "$80k–$100k a year",
    company,
    category: "Automation",
    postedAt,
    updatedAt,
  }));
  const page = salaryRoleFromJobs(jobs, "gtm-automation-engineer");
  assert.ok(page);
  assert.equal(page.newestAt, updatedAt);
  const label = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Bratislava",
  }).format(new Date(page.newestAt));
  assert.equal(label, "17 December 2026");
  const index = salaryIndexFromJobs(jobs);
  assert.equal(index.newestAt, updatedAt);
});
