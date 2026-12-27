import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  AUTH_SESSION_TIMEOUT_MESSAGE,
  AUTH_SESSION_TIMEOUT_MS,
  isAuthTimeoutError,
  shouldSignOutAfterProfileFailure,
  withTimeout,
} from "./authBoot";

test("a session check that never finishes times out instead of hanging", async () => {
  const started = Date.now();
  await assert.rejects(
    () => withTimeout(new Promise(() => undefined), 30),
    (error: unknown) => isAuthTimeoutError(error),
  );
  assert.ok(Date.now() - started < 500);
});

test("a finished session check is returned before the timeout", async () => {
  const value = await withTimeout(Promise.resolve("session"), 200);
  assert.equal(value, "session");
});

test("the auth page stops Checking session and offers a retry", () => {
  const page = readFileSync(new URL("../app/auth/page.tsx", import.meta.url), "utf8");
  const providers = readFileSync(new URL("../components/Providers.tsx", import.meta.url), "utf8");
  assert.equal(AUTH_SESSION_TIMEOUT_MS, 8000);
  assert.match(page, /AUTH_SESSION_TIMEOUT_MESSAGE/);
  assert.match(page, /Try again/);
  assert.match(page, /cp-auth-card/);
  assert.match(page, /retrySessionCheck/);
  assert.match(page, /sessionError/);
  assert.match(providers, /withTimeout\(\s*supabase\.auth\.getSession\(\)/);
  assert.match(providers, /AbortSignal\.timeout\(AUTH_SESSION_TIMEOUT_MS\)/);
  assert.match(providers, /setLoading\(false\)/);
  assert.match(providers, /retrySessionCheck/);
  assert.equal(page.includes("Checking session…") && page.includes("sessionError"), true);
  assert.equal(AUTH_SESSION_TIMEOUT_MESSAGE.includes("did not respond"), true);
});

test("a slow profile read keeps a restored session and still signs out a guest", () => {
  const providers = readFileSync(new URL("../components/Providers.tsx", import.meta.url), "utf8");
  assert.equal(shouldSignOutAfterProfileFailure(null), true);
  assert.equal(shouldSignOutAfterProfileFailure(""), true);
  assert.equal(shouldSignOutAfterProfileFailure("stored-access-token"), false);
  assert.match(providers, /shouldSignOutAfterProfileFailure\(restoredToken\)/);
  assert.match(providers, /const restoredToken = session\?\.access_token \?\? null/);
  assert.match(providers, /await fetchProfile\(restoredToken\)/);
});
