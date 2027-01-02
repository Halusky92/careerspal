import { getSourcingAutoPublishMinScore, getSourcingAutoPublishSupportedSourceTypes } from "./config";

/**
 * Bump this when qualification or auto-publish rules change.
 * Nightly hash skip stays off for a published role until the stored id matches again.
 * The rules themselves live in scoring, decision, and publish gates; this id only
 * records which rule set last qualified the row.
 */
export const QUALIFICATION_RULES_ID = "v1";

export function currentQualificationRulesId(): string {
  const sources = [...getSourcingAutoPublishSupportedSourceTypes()].sort().join(",");
  return `${QUALIFICATION_RULES_ID}:${getSourcingAutoPublishMinScore()}:${sources}`;
}

/** A stored id that differs from the current rule set invalidates hash skip. Empty stored ids are legacy rows. */
export function qualificationRulesChanged(stored?: string | null, current = currentQualificationRulesId()): boolean {
  const value = (stored || "").trim();
  if (!value) return false;
  return value !== current;
}
