import assert from "node:assert/strict";
import test from "node:test";
import { jobListingSourceLabel } from "./jobListingSource";

test("known listing origins get a public source label", () => {
  assert.equal(jobListingSourceLabel("ashby"), "Ashby");
  assert.equal(jobListingSourceLabel("Greenhouse"), "Greenhouse");
  assert.equal(jobListingSourceLabel("employer"), "Posted on CareersPal");
  assert.equal(jobListingSourceLabel("sourced"), "Company careers page");
});

test("missing or unknown origins stay hidden", () => {
  assert.equal(jobListingSourceLabel(""), null);
  assert.equal(jobListingSourceLabel(null), null);
  assert.equal(jobListingSourceLabel("mystery-board"), null);
});
