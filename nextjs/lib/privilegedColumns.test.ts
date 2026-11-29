import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const sql = readFileSync(
  new URL("../supabase/migrations/20261129120000_freeze_privileged_columns.sql", import.meta.url),
  "utf8",
);

test("trusted writes are the service role and sessions with no user JWT", () => {
  assert.match(sql, /coalesce\(auth\.role\(\), ''\) in \('', 'service_role'\)/);
  assert.doesNotMatch(sql, /current_user in/);
});

test("an untrusted profile insert cannot choose a role or Premium", () => {
  assert.match(sql, /new\.role := 'candidate'/);
  assert.match(sql, /new\.board_premium_until := null/);
  assert.match(sql, /new\.role := old\.role/);
  assert.match(sql, /revoke update \(role\) on table public\.profiles from anon, authenticated/);
});

test("an untrusted job insert stays a draft and an update keeps payment columns", () => {
  assert.match(sql, /new\.status := 'draft'/);
  assert.match(sql, /new\.stripe_payment_status := null/);
  assert.match(sql, /new\.status := old\.status/);
  assert.match(sql, /new\.stripe_payment_status := old\.stripe_payment_status/);
  assert.match(sql, /new\.plan_price := old\.plan_price/);
  assert.match(sql, /revoke insert, update \([\s\S]*status,[\s\S]*stripe_payment_status/);
});

test("table-level writes are revoked where a column revoke would not stick", () => {
  const follow = readFileSync(
    new URL("../supabase/migrations/20261129133000_revoke_table_level_writes.sql", import.meta.url),
    "utf8",
  );
  assert.match(follow, /revoke insert, update on table public\.jobs from anon, authenticated/);
  assert.match(follow, /revoke insert, update on table public\.companies from anon, authenticated/);
  assert.match(follow, /revoke insert on table public\.profiles from anon, authenticated/);
});

test("an untrusted company cannot set verified", () => {
  assert.match(sql, /new\.verified := false/);
  assert.match(sql, /new\.verified := old\.verified/);
  assert.match(sql, /revoke insert, update \(verified\) on table public\.companies from anon, authenticated/);
});
