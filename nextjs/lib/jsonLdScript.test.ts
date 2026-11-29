import assert from "node:assert/strict";
import test from "node:test";
import { buildJobPostingLd } from "./jobPostingLd";
import { jsonLdScriptHtml } from "./jsonLdScript";
import type { Job } from "../types";

test("JSON-LD script text cannot close the script tag", () => {
  const payload = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: "Ops </script><script>alert(1)</script>",
    description: "Pay & scope\u2028<script>",
    hiringOrganization: { "@type": "Organization", name: "A & B" },
    baseSalary: { "@type": "MonetaryAmount", currency: "USD", value: { minValue: 120000, maxValue: 150000 } },
  };
  const html = jsonLdScriptHtml(payload);
  assert.equal(html.includes("<"), false);
  assert.equal(html.includes("</script>"), false);
  assert.deepEqual(JSON.parse(html), payload);
});

test("escaped JobPosting JSON-LD still parses to the same posting", () => {
  const job: Job = {
    id: "job-1",
    title: "Revenue Operations Manager",
    company: "Acme",
    logo: "",
    location: "Remote - US",
    type: "Full-time",
    salary: "$120k–$150k a year",
    postedAt: "2026-11-01",
    category: "Operations",
    description: "Own RevOps systems and reporting.",
    tags: [],
    remotePolicy: "Remote",
    applyUrl: "https://boards.greenhouse.io/acme/jobs/1",
    timestamp: Date.now(),
    status: "published",
  };
  const ld = buildJobPostingLd(job, "https://www.careerspal.com/jobs/acme");
  assert.ok(ld);
  const html = jsonLdScriptHtml(ld);
  const parsed = JSON.parse(html) as { "@type": string; title: string; description: string };
  assert.equal(html.includes("<"), false);
  assert.equal(parsed["@type"], "JobPosting");
  assert.equal(parsed.title, job.title);
  assert.equal(parsed.description, job.description);
  assert.deepEqual(parsed, JSON.parse(JSON.stringify(ld)));
});
