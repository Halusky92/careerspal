import assert from "node:assert/strict";
import test from "node:test";
import { isListedOnNicheJob, isOnNicheJob, titleNeedsBoardDetail } from "./nicheScope";

test("board detail is fetched for niche titles and skipped for the rest", () => {
  assert.equal(titleNeedsBoardDetail("Revenue Operations Manager"), true);
  assert.equal(titleNeedsBoardDetail("  "), true);
  assert.equal(titleNeedsBoardDetail(null), true);
  assert.equal(titleNeedsBoardDetail("Software Engineer"), false);
  assert.equal(titleNeedsBoardDetail("GTM Engineer"), true);
  assert.equal(titleNeedsBoardDetail("Founding GTM Engineer"), true);
  assert.equal(titleNeedsBoardDetail("GTM Engineer, Advisor Recruiting"), false);
});

test("Salesforce administration is the same systems title as Salesforce administrator", () => {
  assert.equal(isOnNicheJob({ title: "Senior Manager, Salesforce Administration" }), true);
  assert.equal(isOnNicheJob({ title: "Senior Salesforce Administrator" }), true);
  assert.equal(titleNeedsBoardDetail("Senior Manager, Salesforce Administration"), true);
});

test("an enterprise applications title is on-niche only when the posting is that systems work", () => {
  assert.equal(titleNeedsBoardDetail("Senior Enterprise Applications Engineer"), true);
  assert.equal(titleNeedsBoardDetail("Integrations Architect, Enterprise Applications"), true);
  assert.equal(titleNeedsBoardDetail("Software Engineer, Enterprise Applications"), false);
  assert.equal(titleNeedsBoardDetail("Enterprise Applications Recruiter"), false);
  assert.equal(isOnNicheJob({ title: "Senior Enterprise Applications Engineer" }), false);
  assert.equal(
    isOnNicheJob({
      title: "Senior Enterprise Applications Engineer",
      description: "Build the customer-facing API and the frontend for the product.",
    }),
    false,
  );
  assert.equal(
    isOnNicheJob({
      title: "Senior Enterprise Applications Engineer",
      description: "Own the enterprise application portfolio, including Slack and Microsoft 365, from procurement through renewal.",
    }),
    true,
  );
  assert.equal(
    isOnNicheJob({
      title: "Manager, Enterprise Applications",
      description: "Lead SaaS and ServiceNow administrators and the workflow automation across those platforms.",
    }),
    true,
  );
  assert.equal(isOnNicheJob({ title: "Manager, Service Operations Systems", description: "Own SAP plant maintenance and field service." }), false);
});

test("a generic GTM Engineer title is on-niche only when the posting is GTM or process automation", () => {
  assert.equal(isOnNicheJob({ title: "GTM Engineer" }), false);
  assert.equal(isOnNicheJob({ title: "Founding GTM Engineer", description: "Build the product API and the frontend." }), false);
  assert.equal(
    isOnNicheJob({
      title: "Founding GTM Engineer",
      description: "You design go-to-market systems and automations across HubSpot and internal tools.",
    }),
    true,
  );
  assert.equal(
    isOnNicheJob({
      title: "GTM Engineer",
      description: "Sit on the Revenue Operations team and automate workflows across the GTM systems.",
    }),
    true,
  );
  assert.equal(
    isOnNicheJob({
      title: "GTM Engineer, Advisor Recruiting",
      description: "Build go-to-market systems and automations for advisor recruiting.",
    }),
    false,
  );
  assert.equal(isOnNicheJob({ title: "Senior AI Enablement Engineer", description: "Build internal workflow automations for every team." }), false);
});

test("a catalog card keeps a GTM Engineer after the posting body is dropped", () => {
  assert.equal(isListedOnNicheJob({ title: "GTM Engineer" }), true);
  assert.equal(isListedOnNicheJob({ title: "Senior Enterprise Applications Engineer" }), true);
  assert.equal(isListedOnNicheJob({ title: "GTM Engineer, Advisor Recruiting" }), false);
  assert.equal(isListedOnNicheJob({ title: "Software Engineer" }), false);
  assert.equal(
    isListedOnNicheJob({
      title: "GTM Engineer",
      description: "Build the product API and the frontend.",
    }),
    false,
  );
});

test("marketing operations and campaign delivery on that team stay in the niche", () => {
  assert.equal(isOnNicheJob({ title: "Senior Marketing Operations Specialist" }), true);
  assert.equal(isOnNicheJob({ title: "Campaign Operations Manager (Individual Contributor)" }), true);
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
  assert.equal(isOnNicheJob({ title: "Sr. Systems Analyst, Finance, Enterprise Apps" }), true);
  assert.equal(isOnNicheJob({ title: "Security and Threat Operations Engineer" }), false);
  assert.equal(isOnNicheJob({ title: "Security Automation Engineer" }), false);
  assert.equal(isOnNicheJob({ title: "Workflow Automation Engineer" }), true);
  assert.equal(isOnNicheJob({ title: "Marketing Automation Specialist" }), true);
  assert.equal(isOnNicheJob({ title: "Revenue Operations Manager" }), true);
});

test("a clinical title or customer success role does not pass on the word operations", () => {
  assert.equal(isOnNicheJob({ title: "Clinical Product & Operations Lead Pharmacist" }), false);
  assert.equal(isOnNicheJob({ title: "Multi-State ABA Operations Manager" }), false);
  assert.equal(isOnNicheJob({ title: "Enterprise Customer Success/Operations Specialist" }), false);
  assert.equal(isOnNicheJob({ title: "Customer Success Operations Manager" }), true);
});

test("a founder's associate or CEO office title stays in the niche", () => {
  assert.equal(isOnNicheJob({ title: "Founder's Associate" }), true);
  assert.equal(isOnNicheJob({ title: "Founder's Associate GTM" }), true);
  assert.equal(isOnNicheJob({ title: "Operating Principal, CEO Office" }), true);
});

test("GTM systems, business systems, and Salesforce admin or developer titles stay in the niche", () => {
  assert.equal(isOnNicheJob({ title: "GTM Systems Engineer" }), true);
  assert.equal(isOnNicheJob({ title: "Staff GTM Systems Engineer" }), true);
  assert.equal(isOnNicheJob({ title: "GTM Systems Developer" }), true);
  assert.equal(isOnNicheJob({ title: "Senior Business Systems Engineer – Product & Engineering Platforms" }), true);
  assert.equal(isOnNicheJob({ title: "AI Business Systems Engineer (HYBRID)" }), true);
  assert.equal(isOnNicheJob({ title: "Senior Software Engineer, Business Systems" }), true);
  assert.equal(isOnNicheJob({ title: "Business Systems Engineer" }), true);
  assert.equal(isOnNicheJob({ title: "Senior Salesforce Administrator" }), true);
  assert.equal(isOnNicheJob({ title: "Junior Salesforce Administrator (temporary position)" }), true);
  assert.equal(isOnNicheJob({ title: "Salesforce Admin" }), true);
  assert.equal(isOnNicheJob({ title: "Senior Salesforce Developer" }), true);
  assert.equal(isOnNicheJob({ title: "Salesforce Developer" }), true);
  assert.equal(isOnNicheJob({ title: "Deal Desk Specialist" }), true);
  assert.equal(isOnNicheJob({ title: "Business Analyst - Salesforce" }), false);
  assert.equal(isOnNicheJob({ title: "Software Engineer" }), false);
});

test("revenue, sales, product and GTM operations stay in the niche", () => {
  assert.equal(isOnNicheJob({ title: "Revenue Operations Manager" }), true);
  assert.equal(isOnNicheJob({ title: "Senior Manager, Sales Operations" }), true);
  assert.equal(isOnNicheJob({ title: "Member of Product Operations & Strategy Staff" }), true);
  assert.equal(isOnNicheJob({ title: "Senior Manager, GTM Operations" }), true);
});
