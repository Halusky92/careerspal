import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("sign-in is one card on the skyline, with the real Google and email actions", () => {
  const auth = readFileSync(new URL("../components/Auth.tsx", import.meta.url), "utf8");
  const page = readFileSync(new URL("../app/auth/page.tsx", import.meta.url), "utf8");
  const providers = readFileSync(new URL("../components/Providers.tsx", import.meta.url), "utf8");
  assert.match(auth, /Continue with Google/);
  assert.match(auth, /Email me a sign-in link/);
  assert.match(auth, /signInWithGoogle\(\{ role, from: desiredFrom \}\)/);
  assert.match(auth, /signInWithEmail\(email\.trim\(\), \{ role, from: desiredFrom \}\)/);
  assert.match(auth, /cp-auth-card/);
  assert.equal(auth.includes("Candidate"), false);
  assert.equal(auth.includes("Employer"), false);
  assert.equal(/apple/i.test(auth), false);
  assert.equal(providers.includes("signInWithApple"), false);
  assert.match(page, /auth-skyline\.jpg/);
  assert.match(page, /object-cover object-center/);
  assert.match(page, /fixed inset-0/);
  assert.match(page, /if \(desiredFrom\) warmPage\(router, desiredFrom\)/);
  assert.match(page, /const handingOff = Boolean\(desiredFrom && accessToken && profile\?\.email\)/);
  assert.match(page, /Checking session…/);
  assert.match(page, /Try again/);
  assert.match(page, /sessionError/);
});
