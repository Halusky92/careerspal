import assert from "node:assert/strict";
import test from "node:test";
import { parseApplyAtsIdentity, atsIdsMatch } from "./atsIdentity";
import { applyProbeFromPage, greenhouseApplyRedirectGone, wrapperApplyConfirmsGone } from "../jobs/applyGone";
import { confirmListingGone } from "./confirmGone";

type FetchPlan = (url: string) => Promise<Response> | Response;

function mockFetch(plan: FetchPlan) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => plan(String(input))) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

function jsonResponse(status: number, body = "") {
  return new Response(body, { status, headers: { "content-type": "application/json" } });
}

test("apply identity keeps the stored ATS id and token", () => {
  const greenhouse = parseApplyAtsIdentity("https://job-boards.greenhouse.io/gitlab/jobs/8907680002");
  assert.equal(greenhouse?.provider, "greenhouse");
  assert.equal(greenhouse?.token, "gitlab");
  assert.equal(greenhouse?.jobId, "8907680002");
  const wrapper = parseApplyAtsIdentity("https://stripe.com/jobs/search?gh_jid=8283786", {
    provider: "greenhouse",
    token: "stripe",
    jobId: "8283786",
  });
  assert.equal(wrapper?.wrapper, true);
  assert.equal(wrapper?.jobId, "8283786");
  assert.equal(atsIdsMatch("8283786", "8283786"), true);
});

test("greenhouse error=true and a Stripe search wrapper confirm a gone apply page", () => {
  assert.equal(greenhouseApplyRedirectGone("https://job-boards.greenhouse.io/gusto?error=true"), true);
  assert.equal(applyProbeFromPage({ status: 200, finalUrl: "https://job-boards.greenhouse.io/gusto?error=true" })?.dead, true);
  assert.equal(
    wrapperApplyConfirmsGone({
      storedUrl: "https://stripe.com/jobs/search?gh_jid=8283786",
      finalUrl: "https://stripe.com/jobs/search?gh_jid=8283786",
      jobId: "8283786",
      atsGone: true,
    }),
    true,
  );
  assert.equal(
    wrapperApplyConfirmsGone({
      storedUrl: "https://www.digitalocean.com/careers/position/apply/?gh_jid=8234403",
      finalUrl: "https://www.digitalocean.com/careers/position/apply/?gh_jid=8234403",
      jobId: "8234403",
      atsGone: true,
    }),
    false,
  );
});

test("a missing apply URL does not close a listing", async () => {
  const check = await confirmListingGone({ applyUrl: "", storedAtsId: "1", sourceType: "greenhouse", boardToken: "acme" });
  assert.equal(check.close, false);
  assert.equal(check.reason, "missing_apply_url");
});

test("a mismatched ATS id does not close a listing", async () => {
  const check = await confirmListingGone({
    applyUrl: "https://job-boards.greenhouse.io/acme/jobs/111",
    storedAtsId: "222",
    sourceType: "greenhouse",
    boardToken: "acme",
  });
  assert.equal(check.close, false);
  assert.equal(check.reason, "ats_id_mismatch");
});

test("HTTP 429 does not close a listing", async () => {
  const restore = mockFetch((url) => {
    if (url.includes("boards-api.greenhouse.io")) return jsonResponse(429);
    return jsonResponse(200, "still open");
  });
  try {
    const check = await confirmListingGone({
      applyUrl: "https://job-boards.greenhouse.io/acme/jobs/111",
      storedAtsId: "111",
      sourceType: "greenhouse",
      boardToken: "acme",
    });
    assert.equal(check.close, false);
    assert.equal(check.reason, "ats_temporary");
  } finally {
    restore();
  }
});

test("a timeout does not close a listing", async () => {
  const restore = mockFetch(() => {
    const error = new Error("The operation was aborted");
    error.name = "AbortError";
    throw error;
  });
  try {
    const check = await confirmListingGone({
      applyUrl: "https://job-boards.greenhouse.io/acme/jobs/111",
      storedAtsId: "111",
      sourceType: "greenhouse",
      boardToken: "acme",
    });
    assert.equal(check.close, false);
    assert.equal(check.reason, "ats_temporary");
  } finally {
    restore();
  }
});

test("HTTP 5xx does not close a listing", async () => {
  const restore = mockFetch((url) => {
    if (url.includes("boards-api.greenhouse.io")) return jsonResponse(503);
    return jsonResponse(200, "still open");
  });
  try {
    const check = await confirmListingGone({
      applyUrl: "https://job-boards.greenhouse.io/acme/jobs/111",
      storedAtsId: "111",
      sourceType: "greenhouse",
      boardToken: "acme",
    });
    assert.equal(check.close, false);
    assert.equal(check.reason, "ats_temporary");
  } finally {
    restore();
  }
});

test("a 403 apply page does not close a listing even when the ATS id is gone", async () => {
  const restore = mockFetch((url) => {
    if (url.includes("boards-api.greenhouse.io")) return jsonResponse(404);
    return jsonResponse(403, "forbidden");
  });
  try {
    const check = await confirmListingGone({
      applyUrl: "https://job-boards.greenhouse.io/dropbox/jobs/8356675",
      storedAtsId: "8356675",
      sourceType: "greenhouse",
      boardToken: "dropbox",
    });
    assert.equal(check.close, false);
    assert.equal(check.reason, "apply_temporary");
  } finally {
    restore();
  }
});

test("a confirmed 404 on ATS id, apply URL, and original posting closes the listing", async () => {
  const restore = mockFetch((url) => {
    if (url.includes("boards-api.greenhouse.io")) return jsonResponse(404);
    return jsonResponse(404, "not found");
  });
  try {
    const check = await confirmListingGone({
      applyUrl: "https://job-boards.greenhouse.io/acme/jobs/111",
      storedAtsId: "111",
      sourceType: "greenhouse",
      boardToken: "acme",
    });
    assert.equal(check.close, true);
    assert.equal(check.reason, "confirmed_gone");
  } finally {
    restore();
  }
});

test("a live original keeps the listing open even if the stored id left a previous list", async () => {
  const restore = mockFetch((url) => {
    if (url.includes("boards-api.greenhouse.io")) return jsonResponse(200, JSON.stringify({ id: 111 }));
    return jsonResponse(200, "apply");
  });
  try {
    const check = await confirmListingGone({
      applyUrl: "https://job-boards.greenhouse.io/acme/jobs/111",
      storedAtsId: "111",
      sourceType: "greenhouse",
      boardToken: "acme",
      liveIds: new Set(["999"]),
    });
    assert.equal(check.close, false);
    assert.equal(check.reason, "original_live");
  } finally {
    restore();
  }
});
