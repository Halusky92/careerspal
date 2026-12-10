import assert from "node:assert/strict";
import test from "node:test";
import { batchCap, descriptionReadCap, pacificDayStart, quotaAttempts, summarizeIndexingNotifications } from "./quota";

test("the quota day starts at Pacific midnight", () => {
  const winter = pacificDayStart(new Date("2026-11-27T07:30:00.000Z"));
  assert.equal(winter.toISOString(), "2026-11-26T08:00:00.000Z");
  const summer = pacificDayStart(new Date("2026-07-15T06:30:00.000Z"));
  assert.equal(summer.toISOString(), "2026-07-14T07:00:00.000Z");
});

test("successful and failed attempts inside the Pacific day count", () => {
  const now = new Date("2026-11-27T07:30:00.000Z");
  const used = quotaAttempts([
    { attempts: 2, createdAt: "2026-11-26T09:00:00.000Z" },
    { attempts: 1, createdAt: "2026-11-26T07:00:00.000Z" },
    { attempts: 3, createdAt: "2026-11-27T01:00:00.000Z" },
  ], now);
  assert.equal(used, 5);
});

test("admin indexing stats count sent, confirmed, failed, remaining quota, and last run", () => {
  const stats = summarizeIndexingNotifications([
    { state: "sent", confirmed: false, attempts: 1, createdAt: "2026-11-26T09:00:00.000Z", sentAt: "2026-11-26T09:00:00.000Z" },
    { state: "sent", confirmed: true, attempts: 1, createdAt: "2026-11-26T10:00:00.000Z", sentAt: "2026-11-26T10:00:00.000Z" },
    { state: "failed", confirmed: false, attempts: 2, createdAt: "2026-11-26T11:00:00.000Z", sentAt: null },
    { state: "sent", confirmed: false, attempts: 1, createdAt: "2026-11-25T09:00:00.000Z", sentAt: "2026-11-25T09:00:00.000Z" },
  ], new Date("2026-11-27T07:30:00.000Z"), 20);
  assert.deepEqual(stats, {
    sent: 3,
    confirmed: 1,
    failed: 1,
    remainingQuota: 16,
    lastRunAt: "2026-11-26T11:00:00.000Z",
  });
});

test("a manual batch cannot exceed 5 until live sending is on", () => {
  assert.equal(batchCap({ live: false, requested: 20 }), 5);
  assert.equal(batchCap({ live: false, requested: 2 }), 2);
  assert.equal(batchCap({ live: true, requested: 20 }), 20);
  assert.equal(batchCap({ live: true, requested: 80 }), 80);
  assert.equal(batchCap({ live: true, requested: 250 }), 200);
  assert.equal(descriptionReadCap(5), 20);
  assert.equal(descriptionReadCap(200), 200);
});
