import assert from "node:assert/strict";
import test from "node:test";
import { displayJobTitle } from "./displayTitle";

test("a display title fixes ATS capitalization and a tight hyphen without renaming the role", () => {
  assert.equal(displayJobTitle("Revops Manager"), "RevOps Manager");
  assert.equal(
    displayJobTitle("Sales Operations Manager- Renewals, Up Sell and Cancellations"),
    "Sales Operations Manager - Renewals, Up Sell and Cancellations",
  );
  assert.equal(displayJobTitle("Sales Operations Manager-Generalist"), "Sales Operations Manager - Generalist");
  assert.equal(displayJobTitle("Senior Manager, GTM Operations"), "Senior Manager, GTM Operations");
  assert.equal(displayJobTitle("go-to-market operations manager"), "Go-to-Market Operations Manager");
});
