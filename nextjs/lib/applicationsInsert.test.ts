import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("application inserts require the signed-in user", () => {
  const sql = readFileSync(
    new URL("../supabase/migrations/20261129150000_applications_insert_own.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /applications_insert_own/);
  assert.match(sql, /to authenticated/);
  assert.match(sql, /user_id = auth\.uid\(\)/);
  assert.doesNotMatch(sql, /auth\.uid\(\) is not null/);
});
