import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { isOwnerAdminEmail, shouldPromoteOwnerAdmin } from "./adminAccess";

describe("owner admin emails", () => {
  it("keeps the canonical admin mailbox", () => {
    assert.equal(isOwnerAdminEmail("admin@careerspal.com"), true);
    assert.equal(isOwnerAdminEmail("Admin@CareersPal.com"), true);
  });

  it("reads extra owners from the server environment", () => {
    const previous = process.env.ADMIN_OWNER_EMAILS;
    process.env.ADMIN_OWNER_EMAILS = "owner@example.com, second@example.com";
    try {
      assert.equal(isOwnerAdminEmail("owner@example.com"), true);
      assert.equal(isOwnerAdminEmail("SECOND@example.com"), true);
    } finally {
      if (previous === undefined) delete process.env.ADMIN_OWNER_EMAILS;
      else process.env.ADMIN_OWNER_EMAILS = previous;
    }
  });

  it("does not grant admin to a random employer", () => {
    assert.equal(isOwnerAdminEmail("hiring@company.com"), false);
    assert.equal(isOwnerAdminEmail(""), false);
  });

  it("does not promote an owner address before the email is confirmed", () => {
    assert.equal(shouldPromoteOwnerAdmin({ email: "admin@careerspal.com", email_confirmed_at: null }), false);
    assert.equal(shouldPromoteOwnerAdmin({ email: "admin@careerspal.com" }), false);
    assert.equal(
      shouldPromoteOwnerAdmin({
        email: "admin@careerspal.com",
        email_confirmed_at: "2026-11-29T00:00:00.000Z",
      }),
      true,
    );
    const previous = process.env.ADMIN_OWNER_EMAILS;
    process.env.ADMIN_OWNER_EMAILS = "owner@example.com";
    try {
      assert.equal(shouldPromoteOwnerAdmin({ email: "owner@example.com", email_confirmed_at: null }), false);
      assert.equal(
        shouldPromoteOwnerAdmin({
          email: "owner@example.com",
          email_confirmed_at: "2026-11-29T00:00:00.000Z",
        }),
        true,
      );
    } finally {
      if (previous === undefined) delete process.env.ADMIN_OWNER_EMAILS;
      else process.env.ADMIN_OWNER_EMAILS = previous;
    }
  });

  it("does not keep a personal owner address in source", () => {
    const files = [
      "lib/adminAccess.ts",
      "lib/adminNotify.ts",
      "lib/supabaseServerAuth.ts",
      "scripts/seed-pending-approvals.ts",
      ".env.example",
    ];
    for (const file of files) {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      assert.equal(source.includes("gmail.com"), false, file);
    }
    const auth = readFileSync(new URL("../lib/supabaseServerAuth.ts", import.meta.url), "utf8");
    assert.match(auth, /shouldPromoteOwnerAdmin/);
  });
});
