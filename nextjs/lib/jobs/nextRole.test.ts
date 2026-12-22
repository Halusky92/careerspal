import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { pickNextRole, pickSimilarRoles, type NextRoleCandidate } from "./nextRole";

const now = Date.parse("2026-12-13T18:00:00+01:00");

function role(partial: Partial<NextRoleCandidate> & Pick<NextRoleCandidate, "id" | "title">): NextRoleCandidate {
  return {
    status: "published",
    company: "Other Co",
    category: "Operations",
    origin: "greenhouse",
    publishedAt: "2026-12-01T12:00:00+01:00",
    ...partial,
  };
}

const current = role({
  id: "current",
  title: "Revenue Operations Manager",
  company: "Acme",
  category: "Marketing & Growth Ops",
  publishedAt: "2026-12-01T12:00:00+01:00",
});

test("a guest next role is a different public job in the same category", () => {
  const same = role({
    id: "same",
    title: "Sales Operations Analyst",
    company: "Northwind",
    publishedAt: "2026-12-08T12:00:00+01:00",
  });
  const other = role({
    id: "other",
    title: "Product Operations Manager",
    company: "Fabrikam",
    category: "Product Management",
    publishedAt: "2026-12-10T12:00:00+01:00",
  });
  const picked = pickNextRole(current, [current, other, same], "guest", now);
  assert.equal(picked?.id, "same");
});

test("a guest does not see a role still inside the Premium window", () => {
  const hidden = role({
    id: "hidden",
    title: "Sales Operations Manager",
    company: "Contoso",
    publishedAt: "2026-12-13T12:00:00+01:00",
  });
  const older = role({
    id: "older",
    title: "Revenue Operations Analyst",
    company: "Litware",
    publishedAt: "2026-12-08T12:00:00+01:00",
  });
  assert.equal(pickNextRole(current, [hidden, older], "guest", now)?.id, "older");
  assert.equal(pickNextRole(current, [hidden, older], "registered", now)?.id, "older");
  assert.equal(pickNextRole(current, [hidden], "guest", now), null);
  assert.equal(pickNextRole(current, [hidden, older], "paid", now)?.id, "hidden");
});

test("a role from before 11 December 2026 is public after 24 hours, while a later role stays on Premium", () => {
  const legacy = role({
    id: "legacy",
    title: "Revenue Operations Analyst",
    company: "Litware",
    publishedAt: "2026-12-10T12:00:00+01:00",
  });
  const later = role({
    id: "later",
    title: "Sales Operations Manager",
    company: "Contoso",
    publishedAt: "2026-12-11T02:00:00+01:00",
  });
  const at = Date.parse("2026-12-11T20:00:00+01:00");
  assert.equal(pickNextRole(current, [later, legacy], "guest", at)?.id, "legacy");
  assert.equal(pickNextRole(current, [later], "guest", at), null);
});

test("an employer listing is public during the Premium window", () => {
  const employer = role({
    id: "employer",
    title: "Revenue Operations Associate",
    company: "Wide World",
    origin: "employer",
    publishedAt: "2026-12-13T12:00:00+01:00",
  });
  assert.equal(pickNextRole(current, [employer], "guest", now)?.id, "employer");
});

test("a close category is used when the same category has no public role", () => {
  const staff = role({
    id: "staff",
    title: "Chief of Staff",
    company: "Adventure",
    category: "Executive & Staff",
  });
  const systems = role({
    id: "systems",
    title: "Business Systems Analyst",
    company: "Alpine",
    category: "Systems Design",
    publishedAt: "2026-12-10T12:00:00+01:00",
  });
  const operations = role({
    id: "operations",
    title: "Business Operations Manager",
    company: "Coho",
    category: "Operations",
    publishedAt: "2026-12-02T12:00:00+01:00",
  });
  assert.equal(pickNextRole(staff, [systems, operations], "guest", now)?.id, "operations");
});

test("any other public niche role is used when nothing is close", () => {
  const staff = role({
    id: "staff",
    title: "Chief of Staff",
    company: "Adventure",
    category: "Executive & Staff",
  });
  const systems = role({
    id: "systems",
    title: "Business Systems Analyst",
    company: "Alpine",
    category: "Systems Design",
  });
  assert.equal(pickNextRole(staff, [systems], "guest", now)?.id, "systems");
});

test("the same category at another company wins over a newer role at the same company", () => {
  const sameCompany = role({
    id: "same-company",
    title: "Revenue Operations Analyst",
    company: "Acme",
    publishedAt: "2026-12-10T12:00:00+01:00",
  });
  const otherCompany = role({
    id: "other-company",
    title: "Sales Operations Manager",
    company: "Northwind",
    publishedAt: "2026-12-05T12:00:00+01:00",
  });
  assert.equal(pickNextRole(current, [sameCompany, otherCompany], "guest", now)?.id, "other-company");
});

test("drafts and off-niche titles are not a next role", () => {
  const draft = role({ id: "draft", title: "Revenue Operations Manager", status: "draft" });
  const offNiche = role({ id: "it", title: "IT Operations Manager", company: "Contoso" });
  assert.equal(pickNextRole(current, [draft, offNiche], "guest", now), null);
});

test("a job page lists a few similar public roles and leaves Premium-window roles off the guest list", () => {
  const hidden = role({
    id: "hidden",
    title: "Sales Operations Manager",
    company: "Contoso",
    publishedAt: "2026-12-13T12:00:00+01:00",
  });
  const newest = role({
    id: "newest",
    title: "Sales Operations Analyst",
    company: "Northwind",
    publishedAt: "2026-12-09T12:00:00+01:00",
  });
  const older = role({
    id: "older",
    title: "Revenue Operations Analyst",
    company: "Litware",
    publishedAt: "2026-12-08T12:00:00+01:00",
  });
  const third = role({
    id: "third",
    title: "Business Operations Manager",
    company: "Coho",
    publishedAt: "2026-12-07T12:00:00+01:00",
  });
  const fourth = role({
    id: "fourth",
    title: "Operations Manager",
    company: "Fabrikam",
    publishedAt: "2026-12-06T12:00:00+01:00",
  });
  const fifth = role({
    id: "fifth",
    title: "Operations Associate",
    company: "Adventure",
    publishedAt: "2026-12-05T12:00:00+01:00",
  });
  const guest = pickSimilarRoles(current, [hidden, fifth, fourth, third, older, newest], "guest", 4, now);
  assert.deepEqual(guest.map((job) => job.id), ["newest", "older", "third", "fourth"]);
  const paid = pickSimilarRoles(current, [hidden, newest], "paid", 4, now);
  assert.equal(paid[0]?.id, "hidden");
});

test("the job page shows similar roles and View on board keeps the job id", () => {
  const page = readFileSync(new URL("../../app/jobs/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(page, /Similar roles/);
  assert.match(page, /pickSimilarRoles/);
  assert.match(page, /roles\.slice\(0, 3\)/);
  const similar = page.slice(page.indexOf('aria-label="Similar roles"'), page.indexOf("function RoleAlerts"));
  assert.match(similar, /flex flex-nowrap items-start gap-3 overflow-x-auto/);
  assert.match(similar, /min-w-\[16rem\] shrink-0/);
  assert.match(similar, /<PublicRoleCard/);
  assert.match(similar, /createJobSlug/);
  assert.equal(similar.includes("/jobs?jobId="), false);
  assert.match(page, /note=\{false\}/);
  assert.equal(page.includes("Premium required"), false);
  assert.equal(page.includes("bg-[#0F766E] px-6 py-3.5"), false);
  assert.equal(similar.includes("grid-cols-1"), false);
  assert.equal(similar.includes("flex-wrap"), false);
  assert.equal(similar.includes("md:grid-cols-3"), false);
  assert.match(page, /href=\{`\/jobs\?jobId=\$\{encodeURIComponent\(job\.id\)\}`\}/);
  assert.match(page, /View on board/);
  const at = page.indexOf("View on board");
  const viewLink = page.slice(page.lastIndexOf("<Link", at), at);
  assert.match(viewLink, /\/jobs\?jobId=/);
  assert.equal(viewLink.includes("BackToBoard"), false);
});
