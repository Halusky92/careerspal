import assert from "node:assert/strict";
import test from "node:test";
import {
  peekSyncedSessionToken,
  resetSessionCookieClientForTests,
  syncAccessCookie,
} from "./sessionCookieClient";

type Sent = { method: string; syncId: string; authorization: string | null };

function installFetch(handler: (sent: Sent, attempt: number) => Promise<Response> | Response) {
  const sent: Sent[] = [];
  const previous = globalThis.fetch;
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const record = {
      method: init?.method || "GET",
      syncId: headers.get("x-cp-session-sync") || "",
      authorization: headers.get("authorization"),
    };
    sent.push(record);
    return handler(record, sent.length);
  }) as typeof fetch;
  return {
    sent,
    restore() {
      globalThis.fetch = previous;
    },
  };
}

test("login sync finishes before the caller continues and does not repeat", async () => {
  resetSessionCookieClientForTests();
  const fetchMock = installFetch(() => new Response(null, { status: 204 }));
  try {
    const ok = await syncAccessCookie("access-a");
    assert.equal(ok, true);
    assert.equal(peekSyncedSessionToken(), "access-a");
    assert.equal(fetchMock.sent.length, 1);
    assert.equal(fetchMock.sent[0].method, "POST");
    assert.equal(fetchMock.sent[0].authorization, "Bearer access-a");
    await syncAccessCookie("access-a");
    assert.equal(fetchMock.sent.length, 1);
  } finally {
    fetchMock.restore();
  }
});

test("token refresh posts once and an unchanged token does not", async () => {
  resetSessionCookieClientForTests();
  const fetchMock = installFetch(() => new Response(null, { status: 204 }));
  try {
    await syncAccessCookie("access-a");
    await syncAccessCookie("access-b");
    await syncAccessCookie("access-b");
    assert.deepEqual(
      fetchMock.sent.map((item) => item.method),
      ["POST", "POST"],
    );
    assert.ok(Number(fetchMock.sent[1].syncId) > Number(fetchMock.sent[0].syncId));
  } finally {
    fetchMock.restore();
  }
});

test("logout and a late refresh keep the newer request", async () => {
  resetSessionCookieClientForTests();
  let releaseRefresh: (response: Response) => void = () => {};
  const fetchMock = installFetch(
    (sent) =>
      new Promise((resolve) => {
        if (sent.method === "POST") releaseRefresh = resolve;
        else resolve(new Response(null, { status: 204 }));
      }),
  );
  try {
    const refresh = syncAccessCookie("access-a");
    const logout = syncAccessCookie(null);
    releaseRefresh(new Response(null, { status: 204 }));
    assert.equal(await refresh, false);
    assert.equal(await logout, true);
    assert.equal(peekSyncedSessionToken(), null);
    assert.deepEqual(
      fetchMock.sent.map((item) => item.method),
      ["POST", "DELETE"],
    );
    assert.ok(Number(fetchMock.sent[1].syncId) > Number(fetchMock.sent[0].syncId));
    assert.equal(fetchMock.sent[1].authorization, null);
  } finally {
    fetchMock.restore();
  }
});

test("a failed mirror retries once and does not throw", async () => {
  resetSessionCookieClientForTests();
  const fetchMock = installFetch(() => {
    throw new Error("offline");
  });
  try {
    const ok = await syncAccessCookie("access-a");
    assert.equal(ok, false);
    assert.equal(peekSyncedSessionToken(), null);
    assert.equal(fetchMock.sent.length, 2);
  } finally {
    fetchMock.restore();
  }
});

test("signing out without a session does not call the session route", async () => {
  resetSessionCookieClientForTests();
  const fetchMock = installFetch(() => new Response(null, { status: 204 }));
  try {
    const ok = await syncAccessCookie(null);
    assert.equal(ok, true);
    assert.equal(fetchMock.sent.length, 0);
  } finally {
    fetchMock.restore();
  }
});
