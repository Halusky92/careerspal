import assert from "node:assert/strict";
import test from "node:test";
import { canUseAdminTestPlan, isAdminTestPrice } from "./adminTestPlan";

test("only an allowlisted owner email can use the $1 Stripe test", () => {
  const previous = process.env.ADMIN_OWNER_EMAILS;
  process.env.ADMIN_OWNER_EMAILS = "owner@example.com";
  try {
    assert.equal(canUseAdminTestPlan({ role: "employer", email: "owner@example.com" }), true);
    assert.equal(canUseAdminTestPlan({ role: "admin", email: "anyone@company.com" }), false);
    assert.equal(canUseAdminTestPlan({ role: "employer", email: "hr@acme.com" }), false);
  } finally {
    if (previous === undefined) delete process.env.ADMIN_OWNER_EMAILS;
    else process.env.ADMIN_OWNER_EMAILS = previous;
  }
  assert.equal(isAdminTestPrice(1), true);
  assert.equal(isAdminTestPrice(79), false);
});
