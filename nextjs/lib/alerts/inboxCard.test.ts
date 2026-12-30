import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { inboxCard, type InboxJobRow } from "./inboxCard";

const row: InboxJobRow = {
  id: "job-1",
  title: "Revenue Operations Manager",
  href: "/jobs/revenue-operations-manager-job-1",
  apply_url: "https://jobs.example/revops/apply",
  company_website: "https://example.com",
  companies: { name: "Acme", slug: "acme" },
};

test("inbox cards omit the Apply URL for every signed-in account", () => {
  const card = inboxCard(row);
  assert.equal(card.applyUrl, "");
  assert.equal(card.id, "job-1");
  assert.equal(card.title, "Revenue Operations Manager");
  assert.equal(JSON.stringify(card).includes("jobs.example/revops/apply"), false);
});

test("the alerts inbox route strips Apply URLs before the response", () => {
  const route = readFileSync(new URL("../../app/api/alerts/inbox/route.ts", import.meta.url), "utf8");
  assert.match(route, /inboxCard\(row\)/);
  assert.match(route, /tierForPublicList/);
  assert.match(route, /private, no-store/);
  assert.equal(route.includes("apply_url"), false);
  assert.equal(route.includes("apply_url: row.apply_url"), false);
  assert.equal(route.includes("inboxCard(row, paid)"), false);
});
