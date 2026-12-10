import assert from "node:assert/strict";
import test from "node:test";
import { INDEXNOW_KEY, indexNowPayload, indexNowShouldSend, jobRemovalUrl, notifyIndexNow } from "./indexNow";

test("a removed role uses the public www URL", () => {
  assert.equal(
    jobRemovalUrl({ id: "ada7bc1b-f28a-4e9e-a349-ca890e490621", title: "Manager, Inside Sales - Commercial" }),
    "https://www.careerspal.com/jobs/manager-inside-sales-commercial--ada7bc1b-f28a-4e9e-a349-ca890e490621",
  );
});

test("IndexNow only submits this site, and the key file matches the payload", () => {
  const payload = indexNowPayload([
    "https://www.careerspal.com/jobs/role--abc",
    "https://example.com/jobs/role--abc",
    "https://www.careerspal.com/jobs/role--abc",
  ]);
  assert.deepEqual(payload.urlList, ["https://www.careerspal.com/jobs/role--abc"]);
  assert.equal(payload.host, "www.careerspal.com");
  assert.equal(payload.key, INDEXNOW_KEY);
  assert.equal(payload.keyLocation, `https://www.careerspal.com/${INDEXNOW_KEY}.txt`);
});

test("unit tests do not call IndexNow", async () => {
  assert.equal(indexNowShouldSend(), false);
  let called = 0;
  const submitted = await notifyIndexNow(["https://www.careerspal.com/jobs/role--abc"], async () => {
    called += 1;
    return new Response(null, { status: 200 });
  });
  assert.equal(submitted, 0);
  assert.equal(called, 0);
});
