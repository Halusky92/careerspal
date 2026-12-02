import assert from "node:assert/strict";
import test from "node:test";
import { boardStripStats, countJobsNewToday } from "./boardStrip";
import { listingsForViewer } from "./listingWindow";

const now = Date.parse("2026-12-02T12:00:00.000Z");
const hour = 60 * 60 * 1000;

test("new today uses the first publish time, not the source post date", () => {
  const addedToday = {
    company: "Northwind",
    publishedAt: new Date(now - 2 * hour).toISOString(),
    timestamp: now - 40 * 24 * hour,
  };
  const postedToday = {
    company: "Contoso",
    publishedAt: new Date(now - 3 * 24 * hour).toISOString(),
    timestamp: now - hour,
  };
  assert.equal(countJobsNewToday([addedToday, postedToday], now), 1);
});

test("createdAt and timestamp fill in only when publishedAt is missing", () => {
  const created = { company: "A", createdAt: new Date(now - hour).toISOString(), timestamp: now - 10 * 24 * hour };
  const stamped = { company: "B", timestamp: now - 3 * hour };
  const blank = { company: "C" };
  const future = { company: "D", publishedAt: new Date(now + hour).toISOString() };
  const exact = { company: "E", publishedAt: new Date(now - 24 * hour).toISOString() };
  assert.equal(countJobsNewToday([created, stamped, blank, future, exact], now), 2);
});

test("an empty set stays at zero", () => {
  assert.deepEqual(boardStripStats([], now), { active: 0, companies: 0, newToday: 0 });
});

test("counts follow the viewer-visible set", () => {
  const early = { company: "A", publishedAt: new Date(now - 2 * hour).toISOString(), origin: "greenhouse" };
  const employer = { company: "B", publishedAt: new Date(now - hour).toISOString(), origin: "employer" };
  const older = { company: "A", publishedAt: new Date(now - 10 * 24 * hour).toISOString(), origin: "greenhouse" };
  const guest = listingsForViewer([early, employer, older], "guest", now);
  const paid = listingsForViewer([early, employer, older], "paid", now);
  assert.deepEqual(boardStripStats(guest, now), { active: 2, companies: 2, newToday: 1 });
  assert.deepEqual(boardStripStats(paid, now), { active: 3, companies: 2, newToday: 2 });
});
