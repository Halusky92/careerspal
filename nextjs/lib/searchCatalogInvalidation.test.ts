import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sanitizeDescriptionQuery } from "./publicBoardCatalog";

const catalog = readFileSync(new URL("./publicBoardCatalog.ts", import.meta.url), "utf8");
const searchRoute = readFileSync(new URL("../app/api/jobs/search/route.ts", import.meta.url), "utf8");
const matchesRoute = readFileSync(new URL("../app/api/jobs/description-matches/route.ts", import.meta.url), "utf8");
const viewRoute = readFileSync(new URL("../app/api/jobs/[id]/view/route.ts", import.meta.url), "utf8");
const matchRoute = readFileSync(new URL("../app/api/jobs/[id]/match/route.ts", import.meta.url), "utf8");
const ingest = readFileSync(new URL("./sourcing/pipeline/syncPublishedJobs.ts", import.meta.url), "utf8");
const migration = readFileSync(
  new URL("../supabase/migrations/20261230160000_search_catalog_invalidation.sql", import.meta.url),
  "utf8",
);
const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");

test("description search keeps the same ILIKE sanitizer and published filter", () => {
  assert.equal(sanitizeDescriptionQuery("  Sales%force_ops\\  "), "Sales force ops");
  assert.equal(sanitizeDescriptionQuery("a"), "a");
  assert.equal(sanitizeDescriptionQuery("x".repeat(90)).length, 80);
  assert.match(catalog, /sanitizeDescriptionQuery\(query\)/);
  assert.match(catalog, /\.eq\("status", "published"\)/);
  assert.match(catalog, /\.ilike\("description", `%\$\{safe\}%`\)/);
  assert.equal(catalog.includes("plainto_tsquery"), false);
  assert.equal(catalog.includes("websearch_to_tsquery"), false);
  assert.match(searchRoute, /descriptionMatchIds\(filters\.query\)/);
  assert.match(matchesRoute, /descriptionMatchIds\(query\)/);
  assert.match(matchesRoute, /\{ ids \}/);
});

test("view, match, and last-seen writes still touch only those telemetry columns", () => {
  assert.match(viewRoute, /\.update\(\{ views: nextViews \}\)/);
  assert.match(matchRoute, /\.update\(\{ matches: nextMatches \}\)/);
  assert.match(ingest, /patchJob\(sb, jobRow\.id, \{ last_seen_at: now \}, "published"\)/);
  assert.match(catalog, /select\("updated_at"\)\.order\("updated_at"/);
});

test("the unapplied migration indexes published descriptions and ignores telemetry in updated_at", () => {
  assert.match(migration, /create extension if not exists pg_trgm with schema extensions/);
  assert.match(migration, /jobs_description_trgm_idx/);
  assert.match(migration, /gin \(description extensions\.gin_trgm_ops\)/);
  assert.equal(migration.includes("jobs_published_description_trgm_idx"), false);
  assert.match(migration, /to_jsonb\(new\) - 'updated_at' - 'views' - 'matches' - 'last_seen_at'/);
  assert.match(migration, /new\.updated_at = old\.updated_at/);
  assert.match(migration, /execute function public\.set_jobs_updated_at\(\)/);
  assert.match(migration, /drop index if exists public\.jobs_description_trgm_idx/);
  assert.equal(migration.includes("board_index_snapshot"), false);
  assert.equal(/add column if not exists counts/.test(migration), false);
});

test("schema.sql keeps the same search index and jobs updated_at trigger", () => {
  assert.match(schema, /create extension if not exists pg_trgm/);
  assert.match(schema, /jobs_description_trgm_idx/);
  assert.match(schema, /function public\.set_jobs_updated_at\(\)/);
  assert.match(schema, /execute function public\.set_jobs_updated_at\(\)/);
});
