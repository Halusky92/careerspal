#!/usr/bin/env node
// Dry-run of planned history alignment. Reads local files only. No database calls.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const map = JSON.parse(readFileSync(join(root, "supabase/migration-history-map.json"), "utf8"));
const files = readdirSync(join(root, "supabase/migrations")).filter((name) => name.endsWith(".sql")).sort();
const mappedFiles = map.migrations.map((row) => row.file).sort();

const counts = {
  files: files.length,
  mapped: map.migrations.length,
  applied: 0,
  misrecorded: 0,
  pending: 0,
  superseded: 0,
  partially_applied: 0,
  history_keep: 0,
  history_repair_applied: 0,
  history_repair_rerecord: 0,
  history_leave_absent: 0,
};

for (const row of map.migrations) {
  counts[row.classification] = (counts[row.classification] || 0) + 1;
  if (row.planned_history === "keep" || row.planned_history.startsWith("keep;")) counts.history_keep += 1;
  else if (row.planned_history.startsWith("repair applied")) counts.history_repair_applied += 1;
  else if (row.planned_history.startsWith("repair reverted")) counts.history_repair_rerecord += 1;
  else counts.history_leave_absent += 1;
}

const missing = mappedFiles.filter((file) => !files.includes(file));
const extra = files.filter((file) => !mappedFiles.includes(file));

console.log(JSON.stringify({
  production_history_unchanged: map.production_history_unchanged,
  current_production_history_rows: map.current_production_history.length,
  counts,
  missing_files: missing,
  extra_files: extra,
  planned_history_changes: map.migrations
    .filter((row) => row.planned_history !== "keep" && !row.planned_history.startsWith("keep;"))
    .map((row) => ({
      file: row.file,
      classification: row.classification,
      planned_history: row.planned_history,
    })),
}, null, 2));

if (missing.length || extra.length || files.length !== map.migrations.length) {
  process.exit(1);
}
