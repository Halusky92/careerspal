import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { supabaseAdmin } from "./supabaseAdmin";
import { aiDailyRequestCap, consumeRateLimits, rateLimitIdentity, trustedClientIp } from "./usageLimit";

const read = (path: string) => readFileSync(path, "utf8");

test("trusted IP accepts one x-real-ip and ignores a client forwarding chain", () => {
  assert.equal(trustedClientIp(new Headers({ "x-real-ip": "203.0.113.10" })), "203.0.113.10");
  assert.equal(trustedClientIp(new Headers({ "x-real-ip": "2001:db8::10" })), "2001:db8::10");
  assert.equal(trustedClientIp(new Headers({ "x-real-ip": "203.0.113.10, 10.0.0.1" })), null);
  assert.equal(trustedClientIp(new Headers({ "x-forwarded-for": "203.0.113.10" })), null);
  assert.equal(trustedClientIp(new Headers({ "x-real-ip": "not an ip" })), null);
  assert.equal(trustedClientIp(new Headers()), null);
});

test("stored IP identity is a hash, not the raw address", () => {
  const hash = rateLimitIdentity("203.0.113.10");
  assert.equal(hash.length, 24);
  assert.equal(hash, "631f08140b24b7274d12df3c");
  assert.notEqual(hash, "203.0.113.10");
  assert.equal(rateLimitIdentity("203.0.113.10"), hash);
});

test("daily AI cap defaults to 200, blocks at zero, and clamps at 10000", () => {
  const previous = process.env.AI_DAILY_REQUEST_CAP;
  try {
    delete process.env.AI_DAILY_REQUEST_CAP;
    assert.equal(aiDailyRequestCap(), 200);
    process.env.AI_DAILY_REQUEST_CAP = "0";
    assert.equal(aiDailyRequestCap(), 0);
    process.env.AI_DAILY_REQUEST_CAP = "999999";
    assert.equal(aiDailyRequestCap(), 10000);
    process.env.AI_DAILY_REQUEST_CAP = "nope";
    assert.equal(aiDailyRequestCap(), 200);
  } finally {
    if (previous === undefined) delete process.env.AI_DAILY_REQUEST_CAP;
    else process.env.AI_DAILY_REQUEST_CAP = previous;
  }
});

test("a missing limiter fails closed and does not allow the call", async () => {
  if (supabaseAdmin) {
    const source = read("lib/usageLimit.ts");
    assert.match(source, /if \(error\) return \{ ok: false, status: 503/);
    assert.match(source, /if \(!supabaseAdmin \|\| rules.length === 0\)/);
    return;
  }
  const decision = await consumeRateLimits([
    { bucket: "ai:test:hour", limit: 1, window_seconds: 60 },
  ]);
  assert.deepEqual(decision, { ok: false, status: 503, retryAfter: 60 });
});

test("resume audit requires a signed-in profile and the unused description route is gone", () => {
  const resume = read("app/api/ai/resume-audit/route.ts");
  const dashboard = read("components/CandidateDashboard.tsx");
  assert.equal(resume.includes("getSupabaseProfile"), true);
  assert.equal(resume.includes("admitResumeAudit"), true);
  assert.equal(existsSync(new URL("../app/api/ai/job-description/route.ts", import.meta.url)), false);
  assert.equal(existsSync(new URL("../app/api/ai/chat/route.ts", import.meta.url)), false);
  assert.equal(dashboard.includes("auditCandidateProfile(resumeText, accessToken)"), true);
});

test("public job reads, sitemap, robots, and the digest stay off the database limiter", () => {
  for (const file of ["app/api/jobs/route.ts", "app/sitemap.ts", "app/robots.ts", "lib/alerts/sendDigest.ts"]) {
    const source = read(file);
    assert.equal(source.includes("usageLimit"), false, file);
    assert.equal(source.includes("consume_rate_limits"), false, file);
  }
});

test("local listing checks do not consume the AI budget and do not sign a pass when AI is blocked", () => {
  const source = read("app/api/employer/jobs/screen/route.ts");
  const local = source.indexOf('mode !== "all" && mode !== "niche"');
  const gate = source.indexOf("await screenAiGate");
  const blocked = source.indexOf("if (!gate.ok) return limitResponse(gate)");
  const pass = source.indexOf("token: ok ? signScreenPass");
  assert.equal(local > 0 && local < gate, true);
  assert.equal(blocked > gate && blocked < pass, true);
  assert.equal(source.includes("checkRateLimit"), false);
  assert.equal(source.includes("x-forwarded-for"), false);
});

test("checkout keeps its local payment brake and still asks before Gemini", () => {
  const source = read("app/api/stripe/checkout/route.ts");
  assert.equal(source.includes("checkRateLimit"), true);
  assert.equal(source.includes("admitListingAi"), true);
});

test("report-only CSP is static and is not enforced", () => {
  const source = read("next.config.ts");
  assert.equal(source.includes("Content-Security-Policy-Report-Only"), true);
  assert.equal(/Content-Security-Policy(?!-Report-Only)/.test(source), false);
  assert.equal(source.includes("'unsafe-inline'"), true);
  assert.equal(source.includes("a nonce would"), true);
  assert.equal(source.includes("headers()"), true);
});

test("the rate-limit migration denies anonymous access and enables RLS", () => {
  const sql = read("supabase/migrations/20261129193000_rate_limit_buckets.sql");
  assert.equal(sql.includes("enable row level security"), true);
  assert.equal(
    sql.includes("revoke all on table public.rate_limit_buckets from public, anon, authenticated"),
    true,
  );
  assert.equal(
    sql.includes("revoke all on function public.consume_rate_limits(jsonb) from public, anon, authenticated"),
    true,
  );
  assert.equal(sql.includes("grant execute on function public.consume_rate_limits(jsonb) to service_role"), true);
  assert.equal(sql.includes("limit 50"), true);
  assert.equal(sql.includes("existing_rows > 20000"), true);
});
