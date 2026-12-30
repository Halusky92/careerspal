import assert from "node:assert/strict";
import test from "node:test";
import { parseApplyAtsIdentity, atsIdsMatch, atsTokensMatch } from "./atsIdentity";
import {
  applyPageHasListingContent,
  applyPageLooksGenericOrSoftGone,
  applyProbeFromPage,
  greenhouseApplyRedirectGone,
  workableApplyRedirectGone,
  wrapperApplyConfirmsGone,
} from "../jobs/applyGone";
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

test("a percent-encoded Ashby token still matches the decoded board token", () => {
  const identity = parseApplyAtsIdentity("https://jobs.ashbyhq.com/8090%20Solutions%20Inc/b4248ec8-db42-4af8-b1c3-71a7554c98d3/application");
  assert.equal(identity?.token, "8090 Solutions Inc");
  assert.equal(atsTokensMatch(identity?.token, "8090 Solutions Inc"), true);
});

test("Magic not_found=true is a gone apply page, not a live listing", () => {
  assert.equal(workableApplyRedirectGone("https://apply.workable.com/magic-careers/?not_found=true"), true);
  assert.equal(
    applyProbeFromPage({
      status: 200,
      finalUrl: "https://apply.workable.com/magic-careers/?not_found=true",
      text: "<title>MAGIC - Current Openings</title>",
    })?.dead,
    true,
  );
});

test("Plaid and Smile listing pages count as available even when HTTP 200 is not enough alone", () => {
  assert.equal(
    applyPageHasListingContent({
      text: '<script type="application/ld+json">{"@type":"JobPosting","title":"Integrations Operations Engineer"}</script>',
      jobId: "7afacfa6-14ac-4c37-ab68-461accd29d07",
      title: "Integrations Operations Engineer",
    }),
    true,
  );
  assert.equal(
    applyPageHasListingContent({
      text: '<div class="content-wrapper posting-page"><h2>Senior Cloud Automation Engineer (Remote Ontario)</h2><a>Apply for this job</a>',
      jobId: "caefd22f-ab2e-431d-bd62-f3a6e5f36045",
    }),
    true,
  );
  assert.equal(
    applyPageLooksGenericOrSoftGone({
      finalUrl: "https://jobs.ashbyhq.com/plaid/7afacfa6-14ac-4c37-ab68-461accd29d07/application",
      text: '<script type="application/ld+json">{"@type":"JobPosting","title":"Integrations Operations Engineer"}</script>',
      jobId: "7afacfa6-14ac-4c37-ab68-461accd29d07",
    }),
    false,
  );
});

test("an Ashby generic Jobs page is a soft 404", () => {
  assert.equal(
    applyPageLooksGenericOrSoftGone({
      finalUrl: "https://jobs.ashbyhq.com/amplify/7a41432a-9514-4f9d-90f7-fac0e0ecfdb3",
      text: '<title>Jobs</title><script>window.__appData = {"posting":null,"jobBoard":null};</script>',
      jobId: "7a41432a-9514-4f9d-90f7-fac0e0ecfdb3",
    }),
    true,
  );
});

test("Ashby detail HTTP 200 with Apply HTTP 404 closes the listing", async () => {
  const restore = mockFetch((url) => {
    if (url.includes("/application")) return jsonResponse(404, "not found");
    return jsonResponse(200, "<title>Jobs</title>");
  });
  try {
    const check = await confirmListingGone({
      applyUrl: "https://jobs.ashbyhq.com/harvey/dd56ec18-3c16-42e0-89c1-2348b25c1a98/application",
      storedAtsId: "dd56ec18-3c16-42e0-89c1-2348b25c1a98",
      sourceType: "ashby",
      boardToken: "harvey",
      liveIds: new Set(["other-role"]),
    });
    assert.equal(check.close, true);
    assert.equal(check.reason, "confirmed_gone");
  } finally {
    restore();
  }
});

test("a Workable not_found redirect closes only after the ATS id is gone", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/")) return jsonResponse(404, "not found");
    const response = new Response("<title>MAGIC - Current Openings</title>", {
      status: 200,
      headers: { "content-type": "text/html" },
    });
    Object.defineProperty(response, "url", { value: "https://apply.workable.com/magic-careers/?not_found=true" });
    return response;
  }) as typeof fetch;
  try {
    const check = await confirmListingGone({
      applyUrl: "https://apply.workable.com/j/A6E7E327B8/apply",
      storedAtsId: "A6E7E327B8",
      sourceType: "workable",
      boardToken: "magic-careers",
    });
    assert.equal(check.close, true);
    assert.equal(check.reason, "confirmed_gone");
  } finally {
    globalThis.fetch = original;
  }
});

test("HTTP 200 with listing content stays open when the board list omitted the id", async () => {
  const restore = mockFetch((url) => {
    if (url.includes("api.ashbyhq.com")) return jsonResponse(200, JSON.stringify({ jobs: [{ id: "other" }] }));
    return jsonResponse(
      200,
      '<title>Integrations Operations Engineer @ Plaid</title><script type="application/ld+json">{"@type":"JobPosting","title":"Integrations Operations Engineer"}</script>',
    );
  });
  try {
    const check = await confirmListingGone({
      applyUrl: "https://jobs.ashbyhq.com/plaid/7afacfa6-14ac-4c37-ab68-461accd29d07/application",
      storedAtsId: "7afacfa6-14ac-4c37-ab68-461accd29d07",
      sourceType: "ashby",
      boardToken: "plaid",
      liveIds: new Set(["other"]),
    });
    assert.equal(check.close, false);
    assert.equal(check.reason, "apply_live");
  } finally {
    restore();
  }
});

test("an ambiguous HTTP 200 apply page does not close the listing", async () => {
  const restore = mockFetch((url) => {
    if (url.includes("boards-api.greenhouse.io")) return jsonResponse(404);
    return jsonResponse(200, "Careers home");
  });
  try {
    const check = await confirmListingGone({
      applyUrl: "https://job-boards.greenhouse.io/acme/jobs/111",
      storedAtsId: "111",
      sourceType: "greenhouse",
      boardToken: "acme",
    });
    assert.equal(check.close, false);
    assert.equal(check.reason, "apply_live");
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
