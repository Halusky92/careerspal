import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const migration = readFileSync(
  new URL("../supabase/migrations/20261230120000_revoke_jobs_private_select.sql", import.meta.url),
  "utf8",
);
const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
const applyRoute = readFileSync(new URL("../app/api/jobs/[id]/apply/route.ts", import.meta.url), "utf8");
const browserClient = readFileSync(new URL("./supabaseClient.ts", import.meta.url), "utf8");

const PRIVATE_JOB_COLUMNS = ["apply_url", "stripe_session_id", "stripe_payment_status", "created_by"] as const;

function sourceFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...sourceFiles(path));
      continue;
    }
    if (/\.(ts|tsx)$/.test(entry.name)) found.push(path);
  }
  return found;
}

test("anon and authenticated lose table-level jobs SELECT, then get public columns only", () => {
  for (const sql of [migration, schema]) {
    const executable = sql.replace(/--.*$/gm, "");
    assert.match(executable, /revoke select on table public\.jobs from public, anon, authenticated/);
    assert.match(executable, /grant select \(%s\) on table public\.jobs to anon, authenticated/);
    for (const column of PRIVATE_JOB_COLUMNS) {
      assert.match(executable, new RegExp(`'${column}'`));
    }
    assert.doesNotMatch(executable, /grant select on table public\.jobs to anon, authenticated/);
  }
});

test("Apply reads the URL on the server after the Premium check", () => {
  assert.match(applyRoute, /supabaseAdmin\.from\("jobs"\)\.select\("id,status,apply_url"\)/);
  assert.match(applyRoute, /decideApplyAccess/);
  assert.match(applyRoute, /tierForPublicList/);
  assert.match(applyRoute, /stripe_subscription_status/);
  assert.match(applyRoute, /return NextResponse\.json\(\{ url: String\(data\?\.apply_url \|\| ""\)\.trim\(\) \}\)/);
  assert.equal(applyRoute.includes("supabaseClient"), false);
  assert.equal(browserClient.includes('from("jobs")'), false);
});

test("browser code does not query jobs through the public client", () => {
  const roots = [
    new URL("../components", import.meta.url),
    new URL("../app", import.meta.url),
  ];
  for (const root of roots) {
    for (const file of sourceFiles(root.pathname)) {
      if (!file.includes("/components/") && !file.endsWith(".tsx")) continue;
      const source = readFileSync(file, "utf8");
      if (!source.includes('"use client"') && !source.includes("'use client'")) continue;
      assert.equal(source.includes('from("jobs")'), false, file);
      assert.equal(source.includes("from('jobs')"), false, file);
    }
  }
});

function dataApiConfig() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    "";
  if (!url || !key) return null;
  return { url, key };
}

async function publishableJobsSelect(select: string) {
  const config = dataApiConfig();
  if (!config) return null;
  const endpoint = `${config.url}/rest/v1/jobs?select=${encodeURIComponent(select)}&status=eq.published&limit=1`;
  const response = await fetch(endpoint, {
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      Accept: "application/json",
    },
  });
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body };
}

function applyUrlPresent(body: unknown): boolean {
  if (!Array.isArray(body)) return false;
  return body.some((row) => {
    if (!row || typeof row !== "object") return false;
    return Object.prototype.hasOwnProperty.call(row, "apply_url");
  });
}

test("a publishable-key select of published jobs cannot return apply_url", async (t) => {
  if (!dataApiConfig()) {
    t.skip("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to run the Data API check.");
    return;
  }

  const selected = await publishableJobsSelect("id,apply_url");
  assert.ok(selected);
  assert.equal(applyUrlPresent(selected.body), false);
  assert.equal(selected.status === 200, false);

  const publicRead = await publishableJobsSelect("id,title");
  assert.ok(publicRead);
  assert.equal(publicRead.status, 200);
  assert.equal(Array.isArray(publicRead.body), true);

  const star = await publishableJobsSelect("*");
  assert.ok(star);
  assert.equal(applyUrlPresent(star.body), false);
  if (star.status === 200) {
    assert.equal(Array.isArray(star.body), true);
  }

  for (const column of ["stripe_session_id", "stripe_payment_status", "created_by"] as const) {
    const privateRead = await publishableJobsSelect(`id,${column}`);
    assert.ok(privateRead);
    assert.equal(privateRead.status === 200, false);
  }
});
