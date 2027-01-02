import assert from "node:assert/strict";
import test from "node:test";
import {
  currentQualificationRulesId,
  hashQualificationRuleSources,
  QUALIFICATION_RULE_SOURCE_FILES,
  QUALIFICATION_RULE_SOURCE_FINGERPRINT,
  QUALIFICATION_RULES_ID,
  qualificationRulesChanged,
  qualificationRulesVerified,
} from "./qualificationRules";

test("an empty qualification_rules_id does not count as a verified qualification", () => {
  const current = currentQualificationRulesId();
  assert.match(current, new RegExp(`^${QUALIFICATION_RULES_ID}:${QUALIFICATION_RULE_SOURCE_FINGERPRINT}:`));
  assert.equal(qualificationRulesVerified(null), false);
  assert.equal(qualificationRulesVerified(""), false);
  assert.equal(qualificationRulesChanged(null), true);
  assert.equal(qualificationRulesChanged(""), true);
  assert.equal(qualificationRulesChanged(current), false);
  assert.equal(qualificationRulesChanged("v0:85:greenhouse"), true);
});

test("the qualification-rules version includes the scoring and publish source fingerprint", () => {
  assert.equal(QUALIFICATION_RULE_SOURCE_FILES.includes("lib/sourcing/evaluation/scoring.ts"), true);
  assert.equal(QUALIFICATION_RULE_SOURCE_FILES.includes("lib/sourcing/evaluation/decision.ts"), true);
  assert.equal(hashQualificationRuleSources(), QUALIFICATION_RULE_SOURCE_FINGERPRINT);
  assert.equal(currentQualificationRulesId().includes(QUALIFICATION_RULE_SOURCE_FINGERPRINT), true);
});
