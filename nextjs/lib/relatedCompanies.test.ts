import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { pickRelatedCompanies, type HiringCompany } from "./relatedCompanies";

function company(partial: Partial<HiringCompany> & Pick<HiringCompany, "id" | "name" | "slug">): HiringCompany {
  return {
    liveRoles: 2,
    hubs: ["automation"],
    ...partial,
  };
}

const atlasJobs = [{ title: "Senior Enterprise Automation Engineer", category: "Automation" }];

test("related companies are other employers hiring in the same segment", () => {
  const picked = pickRelatedCompanies(
    { slug: "atlas-air", name: "Atlas Air" },
    atlasJobs,
    [
      company({ id: "self", name: "Atlas Air", slug: "atlas-air", liveRoles: 1 }),
      company({ id: "quiet", name: "Quiet Co", slug: "quiet-co", liveRoles: 0 }),
      company({ id: "ops", name: "Ops Only", slug: "ops-only", hubs: ["operations"], liveRoles: 4 }),
      company({ id: "north", name: "Northwind", slug: "northwind", liveRoles: 3 }),
      company({ id: "fabrikam", name: "Fabrikam", slug: "fabrikam", liveRoles: 1 }),
      company({ id: "blank", name: "No slug", slug: "  ", liveRoles: 9 }),
    ],
  );
  assert.equal(picked.hub, "automation");
  assert.deepEqual(
    picked.companies.map((row) => row.slug),
    ["northwind", "fabrikam"],
  );
});

test("the main segment wins when a company hires in more than one", () => {
  const picked = pickRelatedCompanies(
    { slug: "acme", name: "Acme" },
    [
      { title: "Revenue Operations Manager", category: "Marketing & Growth Ops" },
      { title: "Sales Operations Analyst", category: "Marketing & Growth Ops" },
      { title: "Business Systems Analyst", category: "Systems Design" },
    ],
    [
      company({ id: "rev", name: "Rev Co", slug: "rev-co", hubs: ["revops"], liveRoles: 1 }),
      company({ id: "sys", name: "Systems Co", slug: "systems-co", hubs: ["systems"], liveRoles: 8 }),
    ],
  );
  assert.equal(picked.hub, "revops");
  assert.deepEqual(
    picked.companies.map((row) => row.slug),
    ["rev-co"],
  );
});

test("a company with no resolvable segment gets no suggestions", () => {
  const picked = pickRelatedCompanies(
    { slug: "acme", name: "Acme" },
    [{ title: "Account Executive", category: "Sales" }],
    [company({ id: "north", name: "Northwind", slug: "northwind" })],
  );
  assert.equal(picked.hub, null);
  assert.deepEqual(picked.companies, []);
});

test("suggestions stop at three and skip a repeated slug", () => {
  const picked = pickRelatedCompanies({ slug: "atlas-air", name: "Atlas Air" }, atlasJobs, [
    company({ id: "a", name: "Alpha", slug: "alpha", liveRoles: 1 }),
    company({ id: "a2", name: "Alpha again", slug: "Alpha", liveRoles: 9 }),
    company({ id: "b", name: "Beta", slug: "beta", liveRoles: 4 }),
    company({ id: "c", name: "Gamma", slug: "gamma", liveRoles: 3 }),
    company({ id: "d", name: "Delta", slug: "delta", liveRoles: 2 }),
  ]);
  assert.deepEqual(
    picked.companies.map((row) => row.slug),
    ["Alpha", "beta", "gamma"],
  );
});

test("the same name is not suggested under a different slug", () => {
  const picked = pickRelatedCompanies({ slug: "atlas-air", name: "Atlas Air" }, atlasJobs, [
    company({ id: "twin", name: "atlas air", slug: "atlas-air-inc", liveRoles: 5 }),
    company({ id: "other", name: "Other Air", slug: "other-air", liveRoles: 1 }),
  ]);
  assert.deepEqual(
    picked.companies.map((row) => row.slug),
    ["other-air"],
  );
});

test("company pages use the cream header and the shared job card", () => {
  const home = readFileSync(new URL("../components/HomePreviewCard.tsx", import.meta.url), "utf8");
  const page = readFileSync(new URL("../app/companies/[slug]/page.tsx", import.meta.url), "utf8");
  const board = readFileSync(new URL("../components/CompanyRoleBoard.tsx", import.meta.url), "utf8");
  const jobs = readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.match(home, /border-\[#D5CDE3\] bg-\[#E9E5F0\]/);
  assert.match(page, /bg-\[#E9E5F0\]/);
  assert.match(page, /formatLiveRoleCount\(jobs\.length\)/);
  assert.match(page, /text-2xl font-semibold tracking-tight/);
  assert.match(page, /sm:text-3xl/);
  assert.match(page, /imageClassName="h-9 w-auto max-h-full max-w-full object-contain sm:h-11"/);
  assert.match(page, /SaveCompanyButton/);
  assert.match(page, /CompanySaveControl/);
  assert.match(page, /CompanyAlertCard/);
  assert.doesNotMatch(page, /View roles/);
  assert.doesNotMatch(page, /h-8 w-8 shrink-0/);
  assert.doesNotMatch(page, /border-\[#e4dff2\] bg-white/);
  assert.match(page, /You might also be interested/);
  assert.match(page, /export const revalidate = 300/);
  assert.match(page, /export function generateStaticParams/);
  assert.match(page, /dynamicParams = true/);
  assert.equal(page.includes("force-dynamic"), false);
  assert.equal(page.includes("viewerTier"), false);
  assert.equal(page.includes("searchParams"), false);
  assert.match(board, /URLSearchParams\(window\.location\.search\)/);
  assert.match(board, /lg:grid-cols-\[minmax\(0,7fr\)_minmax\(16rem,3fr\)\]/);
  assert.match(board, /bg-\[#F1EEF7\]/);
  assert.match(board, /PublicRoleCard/);
  assert.match(board, /hideCompany/);
  assert.match(board, /onOpen=\{\(\) => openJob\(job\.id\)\}/);
  assert.match(board, /createJobSlug/);
  assert.match(board, /href=\{`\/jobs\/\$\{createJobSlug/);
  assert.match(board, /selected=\{job\.id === selectedJobId\}/);
  assert.match(board, /JobDetailPanel/);
  assert.match(board, /setDetailOpen\(false\)/);
  assert.match(board, /Most relevant/);
  assert.match(board, /Newest/);
  assert.match(board, /Highest salary/);
  assert.match(board, /Saved \(\$\{savedCount\}\)/);
  assert.match(board, /h-9 rounded-md border border-white\/20 bg-\[#191629\] px-2 text-base text-white lg:text-sm/);
  assert.match(jobs, /h-9 rounded-md border border-white\/20 bg-\[#191629\] px-2 text-base text-white lg:text-sm/);
  assert.doesNotMatch(board, /View roles/);
  assert.equal(board.includes("lg:ml-[34rem]"), false);
  assert.equal(board.includes("/jobs?jobId="), false);
  assert.doesNotMatch(board, /bg-white/);
  assert.match(jobs, /HomePreviewCard/);
  assert.doesNotMatch(readFileSync(new URL("../app/jobs/[slug]/page.tsx", import.meta.url), "utf8"), /You might also be interested/);
});
