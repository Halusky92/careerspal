import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const migrationsDir = new URL("../supabase/migrations/", import.meta.url);
const versionRe = /^(\d{14})_[a-z0-9]+(?:_[a-z0-9]+)*\.sql$/;

test("migration files use unique 14-digit timestamps", () => {
  const files = readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort();
  const seen = new Map<string, string>();
  assert.ok(files.length > 0);
  for (const file of files) {
    const match = file.match(versionRe);
    assert.ok(match, `${file} must be <14-digit-timestamp>_<snake_name>.sql`);
    const version = match[1];
    assert.equal(seen.has(version), false, `${file} duplicates timestamp ${version} from ${seen.get(version)}`);
    seen.set(version, file);
  }
});

test("employer dashboard remainder does not restore status or origin rewrites", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261102000000_employer_dashboard.sql", import.meta.url), "utf8");
  const statements = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  assert.match(statements, /claimed_by/);
  assert.match(statements, /founding_expires_at/);
  assert.doesNotMatch(statements, /jobs_status_check/);
  assert.doesNotMatch(statements, /alter table public\.jobs/i);
  assert.doesNotMatch(statements, /update public\.jobs/i);
  assert.doesNotMatch(statements, /\borigin\b/);
});
