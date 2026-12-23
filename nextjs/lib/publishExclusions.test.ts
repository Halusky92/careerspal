import assert from "node:assert/strict";
import test from "node:test";
import { isExcludedPublishTitle } from "./publishExclusions";

test("publish exclusions keep Salesforce Developer, accounting, payroll, hiring, and intern titles off the board", () => {
  assert.equal(isExcludedPublishTitle("Salesforce Developer"), true);
  assert.equal(isExcludedPublishTitle("Junior Salesforce Developer"), true);
  assert.equal(isExcludedPublishTitle("Salesforce Administrator & Developer"), true);
  assert.equal(isExcludedPublishTitle("Manufacturing Automation Engineer"), true);
  assert.equal(isExcludedPublishTitle("Accounting Operations Manager"), true);
  assert.equal(isExcludedPublishTitle("Payroll Operations Specialist"), true);
  assert.equal(isExcludedPublishTitle("MBA Business Operations Intern, Summer 2027"), true);
  assert.equal(isExcludedPublishTitle("Senior Operations Specialist - People Team"), true);
  assert.equal(isExcludedPublishTitle("People and Operations Manager"), true);
});

test("publish exclusions leave fitting Operations titles and Salesforce Administrator", () => {
  assert.equal(isExcludedPublishTitle("FSS Chief of Staff"), false);
  assert.equal(isExcludedPublishTitle("Salesforce Administrator"), false);
  assert.equal(isExcludedPublishTitle("Senior Manager, Revenue Operations"), false);
  assert.equal(isExcludedPublishTitle("Operations Manager, Autonomous Vehicle Support"), false);
});
