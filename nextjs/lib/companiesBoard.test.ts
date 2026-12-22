import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { companiesForViewer, companyForList } from "./companiesBoard";
import type { BoardCompany } from "./companyBoard";
import type { Job } from "../types";

const old = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();

function job(partial: Partial<Job> & Pick<Job, "id" | "title" | "company">): Job {
  return {
    logo: "",
    location: "Berlin, Germany",
    type: "Full-time",
    salary: "",
    postedAt: "",
    category: "Operations",
    description: "",
    tags: [],
    remotePolicy: "",
    applyUrl: "https://example.com/jobs/1",
    status: "published",
    timestamp: Date.now() - 10 * 24 * 60 * 60 * 1000,
    publishedAt: old,
    companySlug: partial.company.toLowerCase().replace(/\s+/g, "-"),
    ...partial,
  } as Job;
}

test("the companies list keeps a short blurb and shows a fresh sourced role", () => {
  const blurb = "A".repeat(180);
  const companies = companiesForViewer(
    [
      job({
        id: "1",
        title: "Operations Manager",
        company: "Acme",
        companyDescription: blurb,
        location: "Berlin, Germany",
      }),
      job({
        id: "2",
        title: "Operations Manager",
        company: "Acme",
        location: "Berlin, Germany",
      }),
      job({
        id: "3",
        title: "Revenue Operations Lead",
        company: "Newco",
        origin: "greenhouse",
        timestamp: Date.now(),
        publishedAt: new Date().toISOString(),
      }),
    ],
    "guest",
  );
  assert.equal(companies.length, 2);
  const acme = companies.find((company) => company.name === "Acme");
  assert.equal(acme?.liveRoles, 2);
  assert.equal(acme?.description.length <= 140, true);
  assert.equal(acme?.locationsBlob.includes("\n"), false);
  assert.equal(companies.some((company) => company.name === "Newco"), true);

  const paid = companiesForViewer(
    [
      job({
        id: "3",
        title: "Revenue Operations Lead",
        company: "Newco",
        origin: "greenhouse",
        timestamp: Date.now(),
        publishedAt: new Date().toISOString(),
      }),
    ],
    "paid",
  );
  assert.equal(paid.length, 1);
  assert.equal(paid[0]?.name, "Newco");
});

test("a short company blurb is left as written", () => {
  const company = { description: "Builds internal tools." } as BoardCompany;
  assert.equal(companyForList(company), company);
});

test("companies paint the shell before the catalog, and the jobs strip stays one row", () => {
  const page = fs.readFileSync(path.join(process.cwd(), "app/companies/page.tsx"), "utf8");
  assert.match(page, /<Suspense/);
  assert.match(page, /href=\{`\/companies\/\$\{company\.slug\}`\}/);
  const companiesClient = fs.readFileSync(path.join(process.cwd(), "app/companies/CompaniesClient.tsx"), "utf8");
  assert.match(companiesClient, /<Suspense fallback=\{null\}>\s*<AlertNewRoles kind="companies" \/>/);
  assert.equal(page.includes("getBoardCatalog"), false);
  assert.equal(page.includes("Post a job"), false);
  assert.match(page, /Browse jobs/);
  assert.match(page, /EmailAlertBar/);
  assert.match(page, /layout="inline"/);
  assert.match(page, /flex flex-nowrap items-center gap-2/);
  assert.equal(page.includes("CompaniesCount"), false);
  const client = fs.readFileSync(path.join(process.cwd(), "app/companies/CompaniesClient.tsx"), "utf8");
  assert.match(client, /cp-job-card/);
  assert.match(client, /cp-dark-board/);
  assert.match(client, /max-w-xl/);
  assert.match(client, /sm:w-52/);
  assert.equal(client.includes("sm:grid-cols-[minmax(0,1fr)_auto]"), false);
  assert.match(client, /View\s*<svg/);
  assert.match(client, /bg-\[#0F766E\]/);
  assert.equal(client.includes("Apply"), false);
  assert.equal(client.includes("line-clamp-2"), false);
  assert.equal(page.includes("Tuesday and Friday"), false);
  assert.equal(page.includes("Instant email"), false);

  const loading = fs.readFileSync(path.join(process.cwd(), "app/companies/loading.tsx"), "utf8");
  assert.match(loading, /flex flex-nowrap items-center gap-2/);
  assert.equal(loading.includes("max-w-2xl"), false);

  const jobs = fs.readFileSync(path.join(process.cwd(), "components/FindJobs.tsx"), "utf8");
  assert.equal(jobs.includes("EmailAlertBar"), false);
  assert.equal(jobs.includes("CatalogWindowBar"), false);
  assert.equal(jobs.includes("You see"), false);

  const strip = fs.readFileSync(path.join(process.cwd(), "components/BoardStatsStrip.tsx"), "utf8");
  assert.match(strip, /sm:flex-nowrap/);
  assert.match(strip, /MailIcon/);
  assert.match(strip, /Email alert/);
  assert.match(strip, /Set alert/);
  assert.equal(strip.includes("72 hours"), false);
  assert.equal(strip.includes("Once a week, on Tuesday, after a role is public."), false);
  assert.equal(strip.includes("Instant email"), false);

  const bar = fs.readFileSync(path.join(process.cwd(), "components/EmailAlertBar.tsx"), "utf8");
  assert.match(bar, /max-w-2xl/);
  assert.match(bar, /Email alert/);
  const inline = bar.slice(bar.indexOf("function InlineEmailAlert"), bar.indexOf("export default function EmailAlertBar"));
  assert.match(inline, /Set alert/);
  assert.equal(inline.includes("Tuesday and Friday"), false);
  assert.equal(inline.includes("Instant email"), false);
});
