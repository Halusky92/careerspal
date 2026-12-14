import assert from "node:assert/strict";
import test from "node:test";
import { decideApplyAccess, omitPublicApplyUrl } from "./applyAccess";

test("a guest and a free account do not receive the employer apply URL", () => {
  assert.deepEqual(decideApplyAccess({ found: true, status: "published", tier: "guest", applyReady: true }), { kind: "signup" });
  assert.deepEqual(decideApplyAccess({ found: true, status: "published", tier: "registered", applyReady: true }), { kind: "plan" });
  assert.equal(omitPublicApplyUrl({ id: "1", applyUrl: "https://boards.example/jobs/1" }).applyUrl, "");
});

test("Premium can continue, and a closed role stays closed", () => {
  assert.deepEqual(decideApplyAccess({ found: true, status: "published", tier: "paid", applyReady: true }), { kind: "redirect" });
  assert.deepEqual(decideApplyAccess({ found: true, status: "published", tier: "paid", applyReady: false }), { kind: "no_link" });
  assert.deepEqual(decideApplyAccess({ found: true, status: "closed", tier: "paid", applyReady: true }), { kind: "closed" });
  assert.deepEqual(decideApplyAccess({ found: false, status: "published", tier: "paid", applyReady: true }), { kind: "missing" });
});
