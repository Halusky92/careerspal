import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { cronRequestAuthorized } from "./cronAuth";

const original = process.env.CRON_SECRET;

function restoreSecret() {
  if (original === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = original;
}

function request(headers: Record<string, string>, query = ""): Request {
  return new Request(`https://www.careerspal.com/api/cron/stale-jobs${query}`, { headers });
}

test("a cron request needs Authorization Bearer CRON_SECRET", () => {
  process.env.CRON_SECRET = "cron-test-secret";
  try {
    assert.equal(
      cronRequestAuthorized(request({ authorization: "Bearer cron-test-secret" })),
      true,
    );
    assert.equal(
      cronRequestAuthorized(request({ authorization: "bearer cron-test-secret" })),
      true,
    );
  } finally {
    restoreSecret();
  }
});

test("a missing secret, header spoof, or query secret is rejected", () => {
  try {
    delete process.env.CRON_SECRET;
    assert.equal(
      cronRequestAuthorized(request({ authorization: "Bearer cron-test-secret", "x-vercel-cron": "1" })),
      false,
    );

    process.env.CRON_SECRET = "cron-test-secret";
    assert.equal(cronRequestAuthorized(request({ "x-vercel-cron": "1" })), false);
    assert.equal(
      cronRequestAuthorized(request({}, "?secret=cron-test-secret")),
      false,
    );
    assert.equal(
      cronRequestAuthorized(request({ authorization: "Bearer other-secret", "x-vercel-cron": "1" }, "?secret=cron-test-secret")),
      false,
    );
    assert.equal(cronRequestAuthorized(request({ authorization: "Bearer " })), false);
  } finally {
    restoreSecret();
  }
});

test("cron routes and callers use the bearer secret and not the old shortcuts", () => {
  const files = [
    "../app/api/cron/stale-jobs/route.ts",
    "../app/api/cron/google-indexing/route.ts",
    "../app/api/cron/sourcing/pipeline/greenhouse/route.ts",
    "../app/api/alerts/daily/route.ts",
    "../app/api/admin/sourcing/pipeline/greenhouse/route.ts",
  ];
  for (const file of files) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(source, /cronRequestAuthorized/);
    assert.equal(source.includes("x-vercel-cron"), false);
    assert.equal(source.includes("searchParams.get(\"secret\")"), false);
    assert.equal(source.includes("getSourcingCronSecret"), false);
  }
  const greenhouse = readFileSync(new URL("../../.github/workflows/careerspal-greenhouse-daily.yml", import.meta.url), "utf8");
  const alerts = readFileSync(new URL("../../.github/workflows/careerspal-alerts-daily.yml", import.meta.url), "utf8");
  assert.match(greenhouse, /Authorization: Bearer \$CRON_SECRET/);
  assert.match(alerts, /Authorization: Bearer \$ALERTS_SECRET/);
  assert.equal(greenhouse.includes("secret=$"), false);
  assert.equal(alerts.includes("secret=$"), false);
  const runner = readFileSync(new URL("../scripts/run-greenhouse-pipeline.ts", import.meta.url), "utf8");
  assert.match(runner, /Authorization: `Bearer \$\{secret\}`/);
  assert.equal(runner.includes("?secret="), false);
});

test("the unused AI chat and job-description routes are removed", () => {
  assert.equal(existsSync(new URL("../app/api/ai/chat/route.ts", import.meta.url)), false);
  assert.equal(existsSync(new URL("../app/api/ai/job-description/route.ts", import.meta.url)), false);
  assert.equal(existsSync(new URL("../app/api/metrics/quality/route.ts", import.meta.url)), false);
  const flags = readFileSync(new URL("../app/api/system/flags/route.ts", import.meta.url), "utf8");
  assert.equal(flags.includes("inviteOnly"), false);
});

test("cron handlers reject an unauthorized request before doing work", async () => {
  process.env.CRON_SECRET = "cron-test-secret";
  try {
    const stale = await import("../app/api/cron/stale-jobs/route.ts");
    const alerts = await import("../app/api/alerts/daily/route.ts");
    const indexing = await import("../app/api/cron/google-indexing/route.ts");
    const denied = new Request("https://www.careerspal.com/api/cron/stale-jobs?secret=cron-test-secret", {
      headers: { "x-vercel-cron": "1" },
    });
    assert.equal((await stale.GET(denied)).status, 401);
    assert.equal((await alerts.GET(denied)).status, 401);
    assert.equal((await indexing.GET(denied)).status, 401);
    assert.equal((await indexing.POST(denied)).status, 401);
  } finally {
    restoreSecret();
  }
});
