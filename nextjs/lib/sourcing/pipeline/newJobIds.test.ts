import assert from "node:assert/strict";
import test from "node:test";
import { currentQualificationRulesId } from "../qualificationRules";
import { idsToFetch, rawRowNeedsNormalize } from "./newJobIds";

const currentRulesId = currentQualificationRulesId();

test("a daily board diff fetches only ids the source has not stored", () => {
  const known = new Set(["10", "11", " 12 "]);
  assert.deepEqual(idsToFetch(["10", "11", "13", "13", "", "14"], known), ["13", "14"]);
  assert.deepEqual(idsToFetch(["10", "11"], known), []);
  assert.deepEqual(idsToFetch([], known), []);
});

test("a refresh id is fetched again and an unchanged unpublished row is parsed again", () => {
  const known = new Set(["10", "11"]);
  const refresh = new Set(["11"]);
  assert.deepEqual(idsToFetch(["10", "11", "13"], known, refresh), ["11", "13"]);
  assert.equal(
    rawRowNeedsNormalize({ hasExisting: true, previousHash: "a", nextHash: "a", published: false, reparse: true }),
    true,
  );
  assert.equal(
    rawRowNeedsNormalize({ hasExisting: true, previousHash: "a", nextHash: "a", published: true, reparse: true }),
    true,
  );
  assert.equal(
    rawRowNeedsNormalize({
      hasExisting: true,
      previousHash: "a",
      nextHash: "a",
      published: true,
      reparse: false,
      storedRulesId: currentRulesId,
    }),
    false,
  );
  assert.equal(
    rawRowNeedsNormalize({ hasExisting: true, previousHash: "a", nextHash: "a", published: true, reparse: false }),
    true,
  );
  assert.equal(
    rawRowNeedsNormalize({ hasExisting: true, previousHash: "a", nextHash: "a", published: false, reparse: false }),
    false,
  );
  assert.equal(
    rawRowNeedsNormalize({ hasExisting: false, previousHash: null, nextHash: "a", published: false, reparse: false }),
    true,
  );
  assert.equal(
    rawRowNeedsNormalize({
      hasExisting: true,
      previousHash: "a",
      nextHash: "a",
      published: true,
      reparse: false,
      boardPartial: true,
    }),
    true,
  );
  assert.equal(
    rawRowNeedsNormalize({
      hasExisting: true,
      previousHash: "a",
      nextHash: "b",
      published: true,
      reparse: false,
    }),
    true,
  );
});
