import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { omitPublicApplyUrl } from "./applyAccess";

const jobPage = readFileSync(new URL("../app/jobs/[slug]/page.tsx", import.meta.url), "utf8");
const companyPage = readFileSync(new URL("../app/companies/[slug]/page.tsx", import.meta.url), "utf8");
const companyLoader = readFileSync(new URL("./publicCompany.ts", import.meta.url), "utf8");
const applyButton = readFileSync(new URL("../components/ApplyRoleButton.tsx", import.meta.url), "utf8");
const navbar = readFileSync(new URL("../components/Navbar.tsx", import.meta.url), "utf8");

test("public job and company pages are guest ISR documents", () => {
  for (const page of [jobPage, companyPage]) {
    assert.match(page, /export const revalidate = 300/);
    assert.match(page, /export function generateStaticParams/);
    assert.match(page, /dynamicParams = true/);
    assert.equal(page.includes("force-dynamic"), false);
    assert.equal(page.includes("viewerTier"), false);
    assert.equal(page.includes("cookies("), false);
    assert.equal(page.includes("headers("), false);
    assert.equal(page.includes("searchParams"), false);
  }
});

test("cached job HTML keeps session, Premium rights, and Apply URL off the document", () => {
  assert.match(jobPage, /omitPublicApplyUrl\(loadedJob\)/);
  assert.match(jobPage, /publicJobPostingLd\(\s*\{ \.\.\.loadedJob/);
  assert.equal(jobPage.includes("tier={tier}"), false);
  assert.equal(jobPage.includes('tier="guest"'), false);
  assert.equal(jobPage.includes("premiumUntil"), false);
  assert.equal(jobPage.includes("cp_access_token"), false);
  assert.equal(jobPage.includes("job.applyUrl"), false);
  assert.equal(jobPage.includes("loadedJob.applyUrl"), false);
  assert.match(applyButton, /resolveBoardTier/);
  assert.equal(applyButton.includes('tier="guest"'), false);
});

test("cached company HTML uses guest listings and a read-only company GET", () => {
  assert.match(companyPage, /listingsForViewer\([\s\S]*"guest"\)/);
  assert.match(companyPage, /loadCompaniesForTier\("guest"\)/);
  assert.equal(companyPage.includes("premiumUntil"), false);
  assert.equal(companyPage.includes("cp_access_token"), false);
  assert.equal(companyLoader.includes(".update("), false);
  assert.match(companyLoader, /omitPublicApplyUrl/);
});

test("omitPublicApplyUrl clears the employer link without dropping the rest of the job", () => {
  const cleared = omitPublicApplyUrl({
    id: "job-1",
    title: "Ops lead",
    applyUrl: "https://jobs.example.com/apply/1",
  });
  assert.equal(cleared.applyUrl, "");
  assert.equal(cleared.id, "job-1");
  assert.equal(cleared.title, "Ops lead");
});

test("job lookup outages still throw unavailable instead of a closed role", () => {
  assert.match(jobPage, /lookupErrorFromUnknown/);
  assert.match(jobPage, /JobLookupUnavailableError/);
  assert.match(jobPage, /outcome === "unavailable"/);
  assert.equal(jobPage.includes("This role is closed"), false);
});

test("missing job and company metadata call notFound so crawlers do not keep a soft 200", () => {
  assert.match(jobPage, /if \(loaded\.outcome !== "found"\) notFound\(\)/);
  assert.match(companyPage, /if \(result\.kind === "not_found"\) notFound\(\)/);
  assert.match(jobPage, /loaded\.outcome === "unavailable"/);
});

test("prefetch stop from main stays in place", () => {
  assert.equal(navbar.includes("warmPages"), false);
  assert.equal(navbar.includes("BOARD_PREFETCH_HREFS"), false);
});
