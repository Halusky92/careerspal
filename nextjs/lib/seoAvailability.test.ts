import assert from "node:assert/strict";
import test from "node:test";
import {
  PROFESSION_KEEP_MIN,
  SALARY_ROLE_KEEP_MIN,
  TITLE_HUB_KEEP_MIN,
  seoCountKeepsLive,
  seoKeepMin,
  seoPathIsPublished,
  salaryRoleMinForSlug,
  unitedStatesMarketKeepsLive,
  unitedStatesSalaryRoleKeepsLive,
} from "./seoAvailability";

test("new pages still need the publish minimum", () => {
  assert.equal(seoPathIsPublished("/gtm-operations-jobs"), false);
  assert.equal(seoCountKeepsLive("/gtm-operations-jobs", 7, 8), false);
  assert.equal(seoCountKeepsLive("/gtm-operations-jobs", 8, 8), true);
  assert.equal(salaryRoleMinForSlug("gtm-operations"), 3);
});

test("PR 543 paths that shipped stay in the published set", () => {
  for (const path of [
    "/canada-jobs",
    "/business-systems-analyst-jobs",
    "/deal-desk-analyst-jobs",
    "/customer-success-operations-jobs",
    "/united-states-customer-operations-jobs",
    "/senior-jobs",
  ]) {
    assert.equal(seoPathIsPublished(path), true, path);
  }
  assert.equal(seoPathIsPublished("/toronto-jobs"), false);
  assert.equal(seoPathIsPublished("/gtm-jobs"), true);
});

test("a published URL stays live when one role closes", () => {
  assert.equal(seoPathIsPublished("/gtm-systems-jobs"), true);
  assert.equal(seoKeepMin(8), TITLE_HUB_KEEP_MIN);
  assert.equal(seoCountKeepsLive("/gtm-systems-jobs", 7, 8), true);
  assert.equal(seoCountKeepsLive("/gtm-systems-jobs", 6, 8), true);
  assert.equal(seoCountKeepsLive("/gtm-systems-jobs", 5, 8), false);
  assert.equal(seoKeepMin(5), PROFESSION_KEEP_MIN);
  assert.equal(seoCountKeepsLive("/remote-jobs/business-systems-analyst", 4, 5), true);
  assert.equal(seoCountKeepsLive("/remote-jobs/business-systems-analyst", 3, 5), true);
  assert.equal(seoCountKeepsLive("/remote-jobs/business-systems-analyst", 2, 5), false);
  assert.equal(salaryRoleMinForSlug("sales-operations-specialist"), SALARY_ROLE_KEEP_MIN);
});

test("a published United States URL stays live one below the unique-list rule", () => {
  assert.equal(unitedStatesMarketKeepsLive("/united-states-gtm-jobs", 7, 10, 8, 3), true);
  assert.equal(unitedStatesMarketKeepsLive("/united-states-gtm-jobs", 8, 10, 8, 3), true);
  assert.equal(unitedStatesMarketKeepsLive("/united-states-gtm-jobs", 8, 8, 8, 3), false);
  assert.equal(unitedStatesMarketKeepsLive("/united-states-new-jobs", 8, 10, 8, 3), false);
  assert.equal(unitedStatesSalaryRoleKeepsLive("product-operations-manager", 16, 14), true);
  assert.equal(unitedStatesSalaryRoleKeepsLive("gtm-engineer", 19, 17), false);
});
