import assert from "node:assert/strict";
import test from "node:test";
import { isOnNicheJob } from "./nicheScope";

test("a generic operations title does not pass without a named family", () => {
  assert.equal(isOnNicheJob({ title: "Senior Marketing Operations Specialist" }), false);
  assert.equal(isOnNicheJob({ title: "Campaign Operations Manager (Individual Contributor)" }), false);
  assert.equal(isOnNicheJob({ title: "Manager, Client Strategy & Operations" }), false);
  assert.equal(isOnNicheJob({ title: "Operations Manager" }), false);
});

test("trading and recruiting operations do not pass on the word operations", () => {
  assert.equal(isOnNicheJob({ title: "Trading Operations Lead" }), false);
  assert.equal(isOnNicheJob({ title: "Senior Recruiting Operations Partner" }), false);
  assert.equal(isOnNicheJob({ title: "Broker Dealer Operations, Associate" }), false);
  assert.equal(isOnNicheJob({ title: "Senior Operations Associate" }), false);
  assert.equal(isOnNicheJob({ title: "Business Operations, Senior Associate" }), true);
});

test("an executive assistant or permit operations role does not pass on the word operations", () => {
  assert.equal(isOnNicheJob({ title: "Executive Operations Partner - EPD (Executive Assistant)" }), false);
  assert.equal(isOnNicheJob({ title: "Permit Operations Lead (Fully Remote)" }), false);
  assert.equal(isOnNicheJob({ title: "Permit Operations Lead (Bilingual - French/English)" }), false);
  assert.equal(isOnNicheJob({ title: "Administrative Assistant, Operations" }), false);
});

test("software testing, trading, recruiting, and finance titles stay out", () => {
  assert.equal(isOnNicheJob({ title: "QA Automation Engineer" }), false);
  assert.equal(isOnNicheJob({ title: "Test Automation Engineer" }), false);
  assert.equal(isOnNicheJob({ title: "SDET" }), false);
  assert.equal(isOnNicheJob({ title: "Fixed Income Operations Analyst" }), false);
  assert.equal(isOnNicheJob({ title: "Business Operations Director, Recruiting" }), false);
  assert.equal(isOnNicheJob({ title: "Director, Finance Strategy & Operations" }), false);
  assert.equal(isOnNicheJob({ title: "Sr. Systems Analyst, Finance, Enterprise Apps" }), false);
  assert.equal(isOnNicheJob({ title: "Security and Threat Operations Engineer" }), false);
  assert.equal(isOnNicheJob({ title: "Security Automation Engineer" }), false);
  assert.equal(isOnNicheJob({ title: "Workflow Automation Engineer" }), false);
  assert.equal(isOnNicheJob({ title: "Marketing Automation Specialist" }), false);
  assert.equal(isOnNicheJob({ title: "Revenue Operations Manager" }), true);
  assert.equal(isOnNicheJob({ title: "Business Systems Manager" }), true);
});

test("a clinical title or customer success role does not pass on the word operations", () => {
  assert.equal(isOnNicheJob({ title: "Clinical Product & Operations Lead Pharmacist" }), false);
  assert.equal(isOnNicheJob({ title: "Multi-State ABA Operations Manager" }), false);
  assert.equal(isOnNicheJob({ title: "Enterprise Customer Success/Operations Specialist" }), false);
  assert.equal(isOnNicheJob({ title: "Customer Success Operations Manager" }), false);
});

test("revenue, sales, product and GTM operations stay in the niche", () => {
  assert.equal(isOnNicheJob({ title: "Revenue Operations Manager" }), true);
  assert.equal(isOnNicheJob({ title: "Senior Manager, Sales Operations" }), true);
  assert.equal(isOnNicheJob({ title: "Member of Product Operations & Strategy Staff" }), true);
  assert.equal(isOnNicheJob({ title: "Senior Manager, GTM Operations" }), true);
});
