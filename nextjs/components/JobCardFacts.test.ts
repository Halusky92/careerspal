import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { jobCardFacts } from "./JobCardFacts";
import type { Job } from "../types";

const job = (over: Partial<Job> = {}): Job =>
  ({
    id: "1",
    title: "RevOps Manager",
    company: "Northwind",
    location: "Austin, TX",
    remotePolicy: "Hybrid",
    type: "Full-time",
    salary: "$120k–$150k",
    timestamp: Date.parse("2026-12-01T00:00:00.000Z"),
    ...over,
  }) as Job;

test("a card lists the facts the listing actually has", () => {
  const facts = jobCardFacts(job());
  assert.equal(facts.mode, "Hybrid");
  assert.equal(facts.roleType, "Full-time");
  assert.equal(facts.place.includes("Austin"), true);
  assert.equal(facts.pay.includes("120"), true);
});

test("a missing fact is left off the card", () => {
  const facts = jobCardFacts(job({ remotePolicy: "", location: "", type: "Unknown", salary: "", description: "Own the weekly review." }));
  assert.equal(facts.mode, "");
  assert.equal(facts.roleType, "");
  assert.equal(facts.place, "");
  assert.equal(facts.pay, "");
});

test("the card puts company and title beside a rounded logo, pay under the meta line, and posted time with the heart", () => {
  const facts = readFileSync(new URL("./JobCardFacts.tsx", import.meta.url), "utf8");
  assert.equal(facts.includes("facts.pay"), false);
  assert.equal(facts.includes("facts.posted"), false);
  assert.equal(facts.includes("truncate"), false);
  assert.match(facts, /WorkModeMark[\s\S]*?facts\.place[\s\S]*?facts\.roleType/);
  const home = readFileSync(new URL("./HomePreviewCard.tsx", import.meta.url), "utf8");
  assert.match(home, /rounded-xl border border-slate-200 bg-white/);
  assert.equal(home.includes("justify-center gap-1.5"), false);
  assert.match(home, /\{facts\.pay \?[\s\S]{0,180}text-\[#0F766E\]/);
  assert.match(home, /className="[^"]*cp-posted[^"]*"/);
  assert.match(home, /cp-posted[\s\S]{0,280}SaveRoleButton/);
  assert.match(home, /Apply[\s\S]{0,220}M3 8h10M9 4l4 4-4 4/);
  assert.match(home, /<span>\{job\.company\}<\/span>[\s\S]{0,700}<h3/);
  assert.match(home, /isNew \? <NewListingBadge job=\{job\} size="sm" \/> : null/);
  assert.equal(home.includes("FeaturedBadge"), false);
  assert.equal(home.includes("companyVerified"), false);
  assert.match(home, /bg-\[#F7F5ED\]/);
});

test("the homepage and the jobs board use the same compact facts", () => {
  const home = readFileSync(new URL("./HomePreviewCard.tsx", import.meta.url), "utf8");
  const row = readFileSync(new URL("./JobRow.tsx", import.meta.url), "utf8");
  assert.match(home, /<JobCardFacts job=\{job\} compact=\{!compass\} \/>/);
  assert.match(row, /<JobCardFacts job=\{job\} compact \/>/);
  assert.match(home, /note=\{false\}/);
  assert.match(row, /note=\{false\}/);
  assert.match(home, /px-3 py-3/);
  assert.match(row, /px-2\.5 py-2/);
});
