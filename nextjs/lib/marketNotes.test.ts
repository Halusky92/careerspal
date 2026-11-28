import assert from "node:assert/strict";
import test from "node:test";
import { mergeMarketNote, toolNames, type MarketNote } from "./marketNotes";

const job = {
  id: "job-1",
  title: "Revenue Operations Manager",
  category: "RevOps",
  location: "Remote - United States",
  remote_policy: "Remote",
  salary: "$140k–$170k",
  salary_min: 140000,
  salary_max: 170000,
  salary_currency: "USD",
  tools: ["Salesforce", ""],
  origin: "ashby",
  status: "published",
  published_at: "2026-01-01T00:00:00.000Z",
  companies: { name: "Northwind" },
};

test("a published role keeps the company, salary, and tools that are already stored", () => {
  const note = mergeMarketNote(null, job, "2026-02-01T00:00:00.000Z");
  assert.ok(note);
  assert.equal(note.company_name, "Northwind");
  assert.equal(note.category, "RevOps");
  assert.equal(note.salary_min, 140000);
  assert.equal(note.salary_min_first, 140000);
  assert.deepEqual(note.tools, ["Salesforce"]);
  assert.equal(note.closed_at, null);
  assert.equal(note.opened_at, "2026-01-01T00:00:00.000Z");
});

test("a later salary updates the latest band and keeps the first one", () => {
  const first = mergeMarketNote(null, job, "2026-02-01T00:00:00.000Z") as MarketNote;
  const next = mergeMarketNote(first, { ...job, salary_min: 150000, salary_max: 180000, salary: "$150k–$180k" }, "2026-03-01T00:00:00.000Z");
  assert.equal(next?.salary_min_first, 140000);
  assert.equal(next?.salary_min, 150000);
  assert.equal(next?.opened_at, first.opened_at);
});

test("closing a role records the date and a return clears it", () => {
  const open = mergeMarketNote(null, job, "2026-02-01T00:00:00.000Z") as MarketNote;
  const closed = mergeMarketNote(
    open,
    { ...job, status: "closed", unpublished_at: "2026-04-01T00:00:00.000Z", salary_min: null },
    "2026-04-02T00:00:00.000Z",
  );
  assert.equal(closed?.closed_at, "2026-04-01T00:00:00.000Z");
  assert.equal(closed?.salary_min, 140000);
  const again = mergeMarketNote(closed, job, "2026-05-01T00:00:00.000Z");
  assert.equal(again?.closed_at, null);
});

test("a draft is not a market note", () => {
  assert.equal(mergeMarketNote(null, { ...job, status: "draft" }, "2026-02-01T00:00:00.000Z"), null);
  assert.deepEqual(toolNames("Salesforce"), []);
});
