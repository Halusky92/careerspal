import assert from "node:assert/strict";
import test from "node:test";
import {
  gtmFamilyTitleMatches,
  gtmProgramManagerTitleMatches,
  gtmSystemsTitleMatches,
  operationsProgramManagerTitleMatches,
} from "./operationsFamilyTitles";

test("GTM family matching stays inside Operations titles", () => {
  assert.equal(gtmFamilyTitleMatches("GTM Engineer"), true);
  assert.equal(gtmFamilyTitleMatches("GTM Strategy & Operations Manager"), true);
  assert.equal(gtmFamilyTitleMatches("GTM Operations Specialist"), true);
  assert.equal(gtmFamilyTitleMatches("Chief of Staff, GTM"), true);
  assert.equal(gtmFamilyTitleMatches("GTM Program Manager"), true);
  assert.equal(gtmFamilyTitleMatches("Full Stack Engineer, GTM Systems (Built with and powered by AI)"), false);
  assert.equal(gtmFamilyTitleMatches("Head of GTM"), false);
  assert.equal(gtmFamilyTitleMatches("Sales Operations Manager"), false);
});

test("GTM systems matching leaves software engineering titles off", () => {
  assert.equal(gtmSystemsTitleMatches("GTM Systems Engineer"), true);
  assert.equal(gtmSystemsTitleMatches("Full Stack Engineer, GTM Systems (Built with and powered by AI)"), false);
});

test("Program Manager matching stays inside Operations titles", () => {
  assert.equal(operationsProgramManagerTitleMatches("Program Manager, Strategy & Operations (Remote)"), true);
  assert.equal(operationsProgramManagerTitleMatches("GTM Program Manager"), true);
  assert.equal(operationsProgramManagerTitleMatches("Senior Program Manager, Revenue Operations"), true);
  assert.equal(operationsProgramManagerTitleMatches("Staff Program Manager – Product Operations & NPI"), true);
  assert.equal(operationsProgramManagerTitleMatches("Technical Systems Program Manager, User Operations"), true);
  assert.equal(operationsProgramManagerTitleMatches("Principal Technical Program Manager, GTM Integration & Launch"), false);
  assert.equal(operationsProgramManagerTitleMatches("Program Manager, Carrier Operations & Governance"), false);
  assert.equal(operationsProgramManagerTitleMatches("Program Manager"), false);
});

test("GTM Program Manager matching leaves technical program management off", () => {
  assert.equal(gtmProgramManagerTitleMatches("GTM Program Manager"), true);
  assert.equal(gtmProgramManagerTitleMatches("Principal Technical Program Manager, GTM Integration & Launch"), false);
});
