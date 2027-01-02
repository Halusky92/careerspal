import assert from "node:assert/strict";
import test from "node:test";
import { currentQualificationRulesId, QUALIFICATION_RULES_ID, qualificationRulesChanged } from "./qualificationRules";

test("a qualification-rule id change invalidates hash skip", () => {
  const current = currentQualificationRulesId();
  assert.match(current, new RegExp(`^${QUALIFICATION_RULES_ID}:`));
  assert.equal(qualificationRulesChanged(null), false);
  assert.equal(qualificationRulesChanged(current), false);
  assert.equal(qualificationRulesChanged("v0:85:greenhouse"), true);
});
