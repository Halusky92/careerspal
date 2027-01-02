import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getSourcingAutoPublishMinScore, getSourcingAutoPublishSupportedSourceTypes } from "./config";

/**
 * Bump this when qualification or auto-publish rules change in a way the
 * source fingerprint does not already cover.
 * Nightly hash skip stays off until the stored id matches the current id.
 */
export const QUALIFICATION_RULES_ID = "v2";

/**
 * Files that decide score, decision, niche, and publish blockers.
 * A change in any of these files changes currentQualificationRulesId().
 */
export const QUALIFICATION_RULE_SOURCE_FILES = [
  "lib/sourcing/evaluation/scoring.ts",
  "lib/sourcing/evaluation/decision.ts",
  "lib/sourcing/evaluation/reasonCodes.ts",
  "lib/nicheScope.ts",
  "lib/workMode.ts",
  "lib/sourcing/pipeline/discoveryPublishGate.ts",
  "lib/sourcing/pipeline/contentNiche.ts",
  "lib/sourcing/pipeline/syncPublishedJobs.ts",
] as const;

/** Checked-in fingerprint of QUALIFICATION_RULE_SOURCE_FILES. Tests fail if the files drift. */
export const QUALIFICATION_RULE_SOURCE_FINGERPRINT = "ad3ad4e22ed012e0";

export function hashQualificationRuleSources(root = process.cwd()): string {
  const hash = createHash("sha256");
  for (const file of QUALIFICATION_RULE_SOURCE_FILES) {
    hash.update(file);
    hash.update("\0");
    hash.update(readFileSync(join(root, file)));
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, 16);
}

export function currentQualificationRulesId(): string {
  const sources = [...getSourcingAutoPublishSupportedSourceTypes()].sort().join(",");
  return `${QUALIFICATION_RULES_ID}:${QUALIFICATION_RULE_SOURCE_FINGERPRINT}:${getSourcingAutoPublishMinScore()}:${sources}`;
}

/** Skip is allowed only after this candidate was qualified under the current rule set. */
export function qualificationRulesVerified(stored?: string | null, current = currentQualificationRulesId()): boolean {
  const value = (stored || "").trim();
  return Boolean(value) && value === current;
}

/** Empty or stale stored ids invalidate hash skip. */
export function qualificationRulesChanged(stored?: string | null, current = currentQualificationRulesId()): boolean {
  return !qualificationRulesVerified(stored, current);
}
