#!/usr/bin/env node
// Fail if migration filenames are not unique 14-digit versions.
// Reads the local migrations directory only. No database calls.

import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), "../supabase/migrations");
const files = readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort();
const versionRe = /^(\d{14})_[a-z0-9]+(?:_[a-z0-9]+)*\.sql$/;
const seen = new Map();
const errors = [];

if (files.length === 0) {
  errors.push(`no .sql files in ${migrationsDir}`);
}

for (const file of files) {
  const match = file.match(versionRe);
  if (!match) {
    errors.push(`${file}: expected <14-digit-timestamp>_<snake_name>.sql`);
    continue;
  }
  const version = match[1];
  const previous = seen.get(version);
  if (previous) {
    errors.push(`${file}: duplicate timestamp ${version} also used by ${previous}`);
  } else {
    seen.set(version, file);
  }
}

if (errors.length > 0) {
  console.error("Migration filename check failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Migration filename check passed: ${files.length} files, ${seen.size} unique 14-digit timestamps.`);
