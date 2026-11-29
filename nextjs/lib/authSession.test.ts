import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { NextRequest } from "next/server";
import { DELETE, POST } from "../app/api/auth/session/route";
import {
  jwtExp,
  sessionMaxAgeSeconds,
  sessionOriginAllowed,
  shouldSyncSession,
} from "./authSession";

function tokenWithExp(exp: number) {
  const payload = Buffer.from(JSON.stringify({ exp })).toString("base64url");
  return `header.${payload}.sig`;
}

test("production accepts only the CareersPal origins and requires the same host", () => {
  assert.equal(sessionOriginAllowed("https://www.careerspal.com", "www.careerspal.com", "production"), true);
  assert.equal(sessionOriginAllowed("https://careerspal.com", "careerspal.com", "production"), true);
  assert.equal(sessionOriginAllowed("https://evil.example", "www.careerspal.com", "production"), false);
  assert.equal(sessionOriginAllowed("https://www.careerspal.com", "evil.example", "production"), false);
  assert.equal(sessionOriginAllowed("http://www.careerspal.com", "www.careerspal.com", "production"), false);
  assert.equal(sessionOriginAllowed(null, "www.careerspal.com", "production"), false);
  assert.equal(sessionOriginAllowed("http://localhost:3000", "localhost:3000", "production"), false);
  assert.equal(sessionOriginAllowed("http://localhost:3000", "localhost:3000", "development"), true);
});

test("cookie lifetime follows the verified token expiry", () => {
  const now = Date.parse("2026-11-29T12:00:00.000Z");
  const exp = Math.floor(now / 1000) + 3600;
  const token = tokenWithExp(exp);
  assert.equal(jwtExp(token), exp);
  assert.equal(sessionMaxAgeSeconds(token, now), 3600);
  assert.equal(sessionMaxAgeSeconds(tokenWithExp(Math.floor(now / 1000) - 1), now), null);
  assert.equal(sessionMaxAgeSeconds("not-a-jwt", now), null);
});

test("anonymous browsing and repeat navigation do not sync the session", () => {
  assert.equal(
    shouldSyncSession({ loading: true, token: null, synced: null, initialized: false }),
    "skip",
  );
  assert.equal(
    shouldSyncSession({ loading: false, token: null, synced: null, initialized: false }),
    "skip",
  );
  assert.equal(
    shouldSyncSession({ loading: false, token: "access-a", synced: "access-a", initialized: true }),
    "skip",
  );
});

test("Google login, magic link, refresh, and logout share one cookie sync", () => {
  assert.equal(
    shouldSyncSession({ loading: false, token: "access-a", synced: null, initialized: false }),
    "post",
  );
  assert.equal(
    shouldSyncSession({ loading: false, token: "access-b", synced: "access-a", initialized: true }),
    "post",
  );
  assert.equal(
    shouldSyncSession({ loading: false, token: null, synced: "access-b", initialized: true }),
    "delete",
  );
});

test("a foreign origin cannot set the session cookie", async () => {
  const secret = tokenWithExp(Math.floor(Date.now() / 1000) + 60);
  const request = new NextRequest("https://www.careerspal.com/api/auth/session", {
    method: "POST",
    headers: {
      origin: "https://evil.example",
      host: "www.careerspal.com",
      authorization: `Bearer ${secret}`,
      "x-cp-session-sync": "10",
    },
  });
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const response = await POST(request);
    const text = await response.text();
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(text.includes(secret), false);
    assert.equal(response.headers.get("set-cookie"), null);
  } finally {
    process.env.NODE_ENV = previous;
  }
});

test("logout clears the cookie without writing a token", async () => {
  const request = new NextRequest("https://www.careerspal.com/api/auth/session", {
    method: "DELETE",
    headers: {
      origin: "https://www.careerspal.com",
      host: "www.careerspal.com",
      "x-cp-session-sync": "20",
    },
  });
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const response = await DELETE(request);
    const cookie = response.headers.get("set-cookie") || "";
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.match(cookie, /cp_access_token=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /Secure/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.match(cookie, /Max-Age=0/i);
  } finally {
    process.env.NODE_ENV = previous;
  }
});

test("development cookies stay usable on localhost", async () => {
  const request = new NextRequest("http://localhost:3000/api/auth/session", {
    method: "DELETE",
    headers: {
      origin: "http://localhost:3000",
      host: "localhost:3000",
      "x-cp-session-sync": "20",
    },
  });
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  try {
    const response = await DELETE(request);
    const cookie = response.headers.get("set-cookie") || "";
    assert.equal(response.status, 204);
    assert.match(cookie, /HttpOnly/i);
    assert.equal(/Secure/i.test(cookie), false);
  } finally {
    process.env.NODE_ENV = previous;
  }
});

test("an older refresh cannot overwrite a newer logout", async () => {
  const request = new NextRequest("https://www.careerspal.com/api/auth/session", {
    method: "POST",
    headers: {
      origin: "https://www.careerspal.com",
      host: "www.careerspal.com",
      authorization: `Bearer ${tokenWithExp(Math.floor(Date.now() / 1000) + 60)}`,
      "x-cp-session-sync": "5",
      cookie: "cp_session_sync=9",
    },
  });
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const response = await POST(request);
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("set-cookie"), null);
  } finally {
    process.env.NODE_ENV = previous;
  }
});

test("the browser no longer writes the access cookie and public auth stays gated", () => {
  const providers = readFileSync(new URL("../components/Providers.tsx", import.meta.url), "utf8");
  const authPage = readFileSync(new URL("../app/auth/page.tsx", import.meta.url), "utf8");
  const client = readFileSync(new URL("./sessionCookieClient.ts", import.meta.url), "utf8");
  const middleware = readFileSync(new URL("../middleware.ts", import.meta.url), "utf8");
  const viewer = readFileSync(new URL("./viewerTier.ts", import.meta.url), "utf8");
  const listing = readFileSync(new URL("./listingWindow.ts", import.meta.url), "utf8");
  const route = readFileSync(new URL("../app/api/auth/session/route.ts", import.meta.url), "utf8");
  assert.equal(providers.includes("document.cookie"), false);
  assert.match(client, /\/api\/auth\/session/);
  assert.ok(authPage.indexOf("await syncAccessCookie") < authPage.indexOf("router.replace"));
  assert.ok(providers.indexOf("await syncAccessCookie") < providers.indexOf("window.location.replace"));
  assert.equal(route.includes("console."), false);
  assert.match(route, /httpOnly: true/);
  assert.match(route, /Cache-Control": "no-store"/);
  assert.match(route, /name: ACCESS_COOKIE/);
  assert.match(middleware, /const adminPaths = \["\/dashboard\/admin"\]/);
  assert.match(middleware, /const employerPaths = \["\/dashboard\/employer"\]/);
  assert.match(middleware, /if \(!matchesPath\(pathname, protectedPaths\)\)/);
  assert.match(viewer, /cp_access_token/);
  assert.match(listing, /EARLY_ACCESS_MS = 24 \* 60 \* 60 \* 1000/);
});
