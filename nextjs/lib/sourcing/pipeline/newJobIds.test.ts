import assert from "node:assert/strict";
import test from "node:test";
import { idsToFetch } from "./newJobIds";

test("a daily board diff fetches only ids the source has not stored", () => {
  const known = new Set(["10", "11", " 12 "]);
  assert.deepEqual(idsToFetch(["10", "11", "13", "13", "", "14"], known), ["13", "14"]);
  assert.deepEqual(idsToFetch(["10", "11"], known), []);
  assert.deepEqual(idsToFetch([], known), []);
});
