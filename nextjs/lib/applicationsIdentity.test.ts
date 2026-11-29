import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("application updates cannot change the account that applied", () => {
  const sql = readFileSync(
    new URL("../supabase/migrations/20261129170000_applications_lock_user_id.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /applications_lock_user_id/);
  assert.match(sql, /new\.user_id is distinct from old\.user_id/);
  assert.match(sql, /service_role/);
  assert.match(sql, /security definer/);
  assert.doesNotMatch(sql, /new\.status/);
});

test("CV url rule is a table check, so updates are covered too", () => {
  const sql = readFileSync(
    new URL("../supabase/migrations/20261129153000_files_account_url_check.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /add constraint files_url_account_upload check/);
  assert.doesNotMatch(sql, /not valid/i);
});
