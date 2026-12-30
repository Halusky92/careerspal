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

test("a signed-in account that is not Premium does not receive the inbox Apply URL", () => {
  const card = inboxCard(row, false);
  assert.equal(card.applyUrl, "");
  assert.equal(card.id, "job-1");
  assert.equal(card.title, "Revenue Operations Manager");
});

test("Premium inbox cards keep the Apply URL", () => {
  const card = inboxCard(row, true);
  assert.equal(card.applyUrl, "https://jobs.example/revops/apply");
});

test("the alerts inbox route strips Apply URLs unless the viewer is paid", () => {
  const route = readFileSync(new URL("../../app/api/alerts/inbox/route.ts", import.meta.url), "utf8");
  assert.match(route, /inboxCard\(row, paid\)/);
  assert.match(route, /tierForPublicList/);
  assert.equal(route.includes("apply_url: row.apply_url"), false);
});
