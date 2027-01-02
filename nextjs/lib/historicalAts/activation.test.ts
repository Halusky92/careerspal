import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  LASTING_ACTIVATION_NOTE,
  RESTORED_HANDOFF_NOTE,
  enabledCaseDuplicateTwin,
  lastingActivationDecision,
  lastingActivationWrite,
  manualActivationDecision,
  sourceRunConfirmsBrokenAts,
} from "./activation";
import { historicalActivateEnabled } from "./switches";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

const publishedHistorical = {
  activateEnabled: true,
  publishedCount: 1,
  wasEnabledBeforeHandoff: false,
  existedBeforeHandoff: true,
  originalEnabled: false,
  originalNotes: RESTORED_HANDOFF_NOTE,
  originalValidationState: "allowed",
  originalApprovalDecision: "approved_as_official_ats",
  latestRunStatus: "success",
  latestRunError: null,
};

test("lasting activation stays off until HISTORICAL_ATS_ACTIVATE is enabled", () => {
  assert.equal(historicalActivateEnabled({}), false);
  assert.equal(historicalActivateEnabled({ HISTORICAL_ATS_ACTIVATE: "0" }), false);
  assert.equal(historicalActivateEnabled({ HISTORICAL_ATS_ACTIVATE: "1" }), true);
});

test("a successful historical handoff that published a role can activate lasting ingest", () => {
  const decision = lastingActivationDecision(publishedHistorical);
  assert.equal(decision.activate, true);
  assert.equal(decision.reason, "activate");
  assert.equal(lastingActivationWrite(new Date("2027-01-02T12:00:00Z")).approval_notes, LASTING_ACTIVATION_NOTE);
});

test("a new historical board can activate after it published a role", () => {
  const decision = lastingActivationDecision({
    ...publishedHistorical,
    existedBeforeHandoff: false,
    originalEnabled: false,
    originalNotes: "historical monitoring handoff temporary",
  });
  assert.equal(decision.activate, true);
});

test("scan and dry-run never activate a board", () => {
  assert.equal(lastingActivationDecision({ ...publishedHistorical, duringScan: true }).reason, "scan");
  assert.equal(lastingActivationDecision({ ...publishedHistorical, dryRun: true }).reason, "dry_run");
  assert.equal(lastingActivationDecision({ ...publishedHistorical, duringScan: true }).activate, false);
  assert.equal(lastingActivationDecision({ ...publishedHistorical, dryRun: true }).activate, false);
});

test("activation stays off when the switch is off", () => {
  const decision = lastingActivationDecision({ ...publishedHistorical, activateEnabled: false });
  assert.equal(decision.activate, false);
  assert.equal(decision.reason, "switch_off");
});

test("rejected, deferred, and unqualified boards stay disabled", () => {
  assert.equal(lastingActivationDecision({ ...publishedHistorical, publishedCount: 0, rejectedCount: 2 }).reason, "rejected");
  assert.equal(lastingActivationDecision({ ...publishedHistorical, publishedCount: 0, deferredCount: 1, rejectedCount: 0 }).reason, "deferred");
  assert.equal(
    lastingActivationDecision({ ...publishedHistorical, publishedCount: 0, unqualified: true, rejectedCount: 0, deferredCount: 0 }).reason,
    "unqualified",
  );
  assert.equal(lastingActivationDecision({ ...publishedHistorical, publishedCount: 0 }).activate, false);
});

test("manually deactivated, broken, rejected, and case-duplicate boards stay protected", () => {
  assert.equal(
    lastingActivationDecision({
      ...publishedHistorical,
      originalNotes: "Seeded mid-market ATS board for daily ingest.",
    }).reason,
    "manually_deactivated",
  );
  assert.equal(
    lastingActivationDecision({
      ...publishedHistorical,
      latestRunStatus: "failed",
      latestRunError: "Lever list failed (404)",
    }).reason,
    "broken",
  );
  assert.equal(
    lastingActivationDecision({
      ...publishedHistorical,
      latestRunStatus: "failed",
      latestRunError: "Missing Greenhouse board token (ats_identifier).",
    }).reason,
    "broken",
  );
  assert.equal(
    lastingActivationDecision({
      ...publishedHistorical,
      originalValidationState: "denied",
    }).reason,
    "not_allowed",
  );
  assert.equal(
    lastingActivationDecision({
      ...publishedHistorical,
      originalApprovalDecision: "rejected_third_party",
    }).reason,
    "approval_rejected",
  );
  assert.equal(lastingActivationDecision({ ...publishedHistorical, enabledCaseTwin: true }).reason, "case_duplicate");
  assert.equal(lastingActivationDecision({ ...publishedHistorical, partialRun: true }).reason, "partial");
});

test("a board that was already enabled stays enabled without a lasting rewrite", () => {
  const decision = lastingActivationDecision({
    ...publishedHistorical,
    wasEnabledBeforeHandoff: true,
    originalEnabled: true,
  });
  assert.equal(decision.activate, false);
  assert.equal(decision.keepEnabled, true);
  assert.equal(decision.reason, "already_enabled");
});

test("case-duplicate lookup treats CARIAN and carian as the same board", () => {
  assert.equal(
    enabledCaseDuplicateTwin(
      [
        { id: "disabled-carian", enabled: false, ats_identifier: "CARIAN" },
        { id: "enabled-carian", enabled: true, ats_identifier: "carian" },
      ],
      { sourceId: "disabled-carian", slug: "CARIAN" },
    ),
    true,
  );
  assert.equal(
    enabledCaseDuplicateTwin(
      [{ id: "only", enabled: false, ats_identifier: "atticor" }],
      { sourceId: "only", slug: "atticor" },
    ),
    false,
  );
});

test("404 and missing token confirm a broken ATS, a 503 does not", () => {
  assert.equal(sourceRunConfirmsBrokenAts("failed", "Greenhouse list failed (404)"), true);
  assert.equal(sourceRunConfirmsBrokenAts("failed", "Missing Ashby board token (ats_identifier)."), true);
  assert.equal(sourceRunConfirmsBrokenAts("failed", "Greenhouse list failed (503)"), false);
  assert.equal(sourceRunConfirmsBrokenAts("success", "Greenhouse list failed (404)"), false);
});

test("manual activation keeps the same board protections and still needs the switch", () => {
  assert.equal(manualActivationDecision({ activateEnabled: false, existed: true, enabled: false, notes: RESTORED_HANDOFF_NOTE }).reason, "switch_off");
  assert.equal(
    manualActivationDecision({
      activateEnabled: true,
      existed: true,
      enabled: false,
      notes: "Seeded mid-market ATS board for daily ingest.",
      validationState: "allowed",
    }).reason,
    "manually_deactivated",
  );
  assert.equal(
    manualActivationDecision({
      activateEnabled: true,
      existed: true,
      enabled: false,
      notes: RESTORED_HANDOFF_NOTE,
      validationState: "allowed",
      enabledCaseTwin: true,
    }).reason,
    "case_duplicate",
  );
  assert.equal(
    manualActivationDecision({
      activateEnabled: true,
      existed: true,
      enabled: false,
      notes: RESTORED_HANDOFF_NOTE,
      validationState: "allowed",
      latestRunStatus: "failed",
      latestRunError: "Lever list failed (404)",
    }).reason,
    "broken",
  );
  assert.equal(
    manualActivationDecision({
      activateEnabled: true,
      existed: true,
      enabled: false,
      notes: RESTORED_HANDOFF_NOTE,
      validationState: "allowed",
    }).activate,
    true,
  );
});

test("scanner, dry-run, and workflows do not activate outside a successful handoff", () => {
  const scan = readFileSync(join(ROOT, "scripts/historical-ats-scan.ts"), "utf8");
  const auto = readFileSync(join(ROOT, "scripts/historical-ats-auto-handoff.ts"), "utf8");
  const handoff = readFileSync(join(ROOT, "scripts/historical-ats-handoff.ts"), "utf8");
  const activate = readFileSync(join(ROOT, "scripts/historical-ats-activate.ts"), "utf8");
  const autoWorkflow = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-auto-handoff.yml"), "utf8");
  const handoffWorkflow = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-handoff.yml"), "utf8");
  const scanWorkflow = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-monitoring.yml"), "utf8");
  assert.equal(scan.includes("activateBoardAfterSuccessfulHandoff"), false);
  assert.equal(scan.includes("lastingActivationWrite"), false);
  assert.equal(scan.includes("production_activation: false"), true);
  assert.equal(scan.includes(".from(\"sourcing_sources\")"), false);
  assert.equal(auto.includes("activateBoardAfterSuccessfulHandoff"), true);
  assert.equal(auto.includes("historicalActivateEnabled"), true);
  assert.equal(auto.includes("lasting_activation: false"), true);
  assert.equal(auto.includes("if (DRY_RUN)"), true);
  assert.equal(handoff.includes("activateBoardAfterSuccessfulHandoff"), true);
  assert.equal(activate.includes("autoPublishEligibleCandidates"), false);
  assert.equal(activate.includes("publish: false"), true);
  assert.equal(activate.includes("activateApprovedBoard"), true);
  assert.equal(autoWorkflow.includes("HISTORICAL_ATS_ACTIVATE"), true);
  assert.equal(handoffWorkflow.includes("HISTORICAL_ATS_ACTIVATE"), true);
  assert.equal(scanWorkflow.includes("HISTORICAL_ATS_ACTIVATE"), false);
});
