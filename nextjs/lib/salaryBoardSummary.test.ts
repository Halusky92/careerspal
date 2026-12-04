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
  assert.equal(page.experience.length >= 2, true);
  assert.equal(salaryRoleFromJobs(jobs, "not-a-role"), null);
});
