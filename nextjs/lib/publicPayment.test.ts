import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { toBoardCard } from "./boardListQuery";
import type { Job } from "../types";

const publicFiles = [
  "../app/api/jobs/featured/route.ts",
  "../app/api/jobs/recent/route.ts",
  "../app/api/jobs/top/route.ts",
  "../app/api/jobs/route.ts",
  "../app/jobs/[slug]/page.tsx",
  "../lib/publicCompany.ts",
  "../lib/publicBoardCatalog.ts",
];

test("public job reads do not select Stripe session or payment columns", () => {
  for (const file of publicFiles) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.equal(source.includes("stripe_session_id"), false, file);
    assert.equal(source.includes("stripe_payment_status"), false, file);
  }
  const detail = readFileSync(new URL("../app/api/jobs/[id]/route.ts", import.meta.url), "utf8");
  const getSelect = detail.slice(0, detail.indexOf("export const PATCH"));
  assert.equal(getSelect.includes("stripe_session_id"), false);
  assert.equal(getSelect.includes("stripe_payment_status"), false);
});

test("a public company GET does not write slug or website", () => {
  const source = readFileSync(new URL("../lib/publicCompany.ts", import.meta.url), "utf8");
  assert.equal(source.includes(".update("), false);
  assert.match(source, /omitPublicApplyUrl/);
});

test("a board card drops payment fields before it can reach the browser", () => {
  const card = toBoardCard({
    id: "job-1",
    title: "Ops lead",
    company: "Acme",
    stripePaymentStatus: "paid",
    stripeSessionId: "cs_secret",
    planType: "Featured Pro",
    plan: { type: "Featured Pro", price: 149 },
  } as Job);
  assert.equal(card.stripeSessionId, undefined);
  assert.equal(card.stripePaymentStatus, undefined);
  assert.equal(card.plan?.price, 149);
});

test("unsubscribe accepts only a token, including one-click POST", () => {
  const route = readFileSync(new URL("../app/api/alerts/unsubscribe/route.ts", import.meta.url), "utf8");
  const digest = readFileSync(new URL("./alerts/sendDigest.ts", import.meta.url), "utf8");
  assert.equal(route.includes("searchParams.get(\"email\")"), false);
  assert.equal(route.includes("body.email"), false);
  assert.match(route, /searchParams\.get\("token"\)/);
  assert.match(route, /body\.token \|\| url\.searchParams\.get\("token"\)/);
  assert.match(digest, /\/api\/alerts\/unsubscribe\?token=/);
  assert.match(digest, /List-Unsubscribe/);
  assert.match(route, /from\("alerts"\)\.delete/);
});
