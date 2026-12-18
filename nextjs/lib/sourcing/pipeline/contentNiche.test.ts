import assert from "node:assert/strict";
import test from "node:test";
import { assessContentNiche } from "./contentNiche";
import { sourcedPublishBlockers } from "./syncPublishedJobs";
import { scoreCandidate } from "../evaluation/scoring";

const published = {
  id: "c1",
  source_id: "s1",
  source_type: "ashby",
  payload_hash: "abc",
  published_job_id: null,
  apply_url: "https://jobs.ashbyhq.com/acme/1",
  location_text: "Remote - United States",
  remote_policy: "Remote",
  posted_at: "2026-10-01T00:00:00.000Z",
  salary_text_raw: "USD 170000–188000",
  salary_amount_min: 170000,
  salary_amount_max: 188000,
  salary_currency: "CAD",
  salary_period: "year",
  salary_present: true,
  publish_status: null,
};

test("the six CareersPal categories pass from the title, including strategy and ops abbreviations", () => {
  const cases: Array<[string, string]> = [
    ["Revenue Operations Manager", "revops"],
    ["Senior Manager, Sales Operations", "revops"],
    ["Marketing Operations Manager", "revops"],
    ["Deal Desk Manager", "revops"],
    ["GTM - Strategy, Operations and Analytics, Lead", "revops"],
    ["Product Operations Manager", "product-ops"],
    ["Chief of Staff", "chief-of-staff"],
    ["Founder's Associate", "chief-of-staff"],
    ["Operating Principal, CEO Office", "chief-of-staff"],
    ["Workflow Automation Engineer", "automation"],
    ["Marketing Automation Specialist", "automation"],
    ["Sr. Systems Analyst, Finance, Enterprise Apps", "systems"],
    ["Strategy & Ops Lead, Applied AI", "operations"],
    ["Enablement Operations Manager", "operations"],
    ["Director, Business Operations", "operations"],
    ["GTM Systems Engineer", "systems"],
    ["Senior Salesforce Administrator", "systems"],
    ["Senior Manager, Salesforce Administration", "systems"],
    ["Salesforce Developer", "systems"],
  ];
  for (const [title, category] of cases) {
    const result = assessContentNiche(title, "The team owns the operating process.");
    assert.equal(result.result, "pass", title);
    assert.equal(result.category, category, title);
  }
});

test("trust, safety, and fraud inside a RevOps role do not fail the content gate", () => {
  const result = assessContentNiche(
    "Senior Sales Operations Manager",
    "About the role: build trust with sellers, partner with the safety team, and keep the Salesforce forecast accurate.",
  );
  assert.equal(result.result, "pass");
  assert.equal(result.category, "revops");
});

test("User Operations passes when the main work is Salesforce and revenue operations", () => {
  const result = assessContentNiche(
    "Technical Systems Program Manager, User Operations",
    "About the role: partner with Revenue Operations to operationalize Salesforce CRM workflows and the top of funnel.",
  );
  assert.equal(result.result, "pass");
  assert.equal(result.category, "revops");
});

test("strategy and operations is an operations title even without a niche keyword in the description", () => {
  const generic = "The team owns planning and reports to the director. ".repeat(4);
  for (const title of [
    "Creative Strategy and Operations Manager",
    "Strategy & Operations Lead, Care Delivery BPO",
    "Forward Deployment Strategy and Operations",
    "Director, Customer Success Strategy & Operations",
  ]) {
    const result = assessContentNiche(title, generic);
    assert.equal(result.result, "pass", title);
    assert.equal(result.category, "operations", title);
    assert.equal(result.reason, "family_title", title);
  }
});

test("strategy and operations and platform integrations are not IT administration", () => {
  assert.equal(
    assessContentNiche(
      "Creative Strategy and Operations Manager",
      "About the role: shape how the creative organization operates and partner with Marketing Operations.",
    ).category,
    "operations",
  );
  const platform = assessContentNiche(
    "Platform Operations Program Manager",
    "About the role: design the operating models and integrations that let developers ship plugins and MCP apps.",
  );
  assert.equal(platform.result, "pass");
  assert.equal(platform.category, "systems");
});

test("business systems administration is not business systems work", () => {
  const result = assessContentNiche(
    "Senior Systems Administrator, Business Systems",
    "About the role: you are the operational owner of ERP and NetSuite. Administer access and controls, resolve user issues, and keep production systems healthy.",
  );
  assert.equal(result.result, "fail");
  assert.equal(result.reason, "it_administration");
});

test("safety, fraud, clinical, and payment functions fail even when the score would be 100", () => {
  const titles = [
    "Program Manager, Critical Harm Operations - Toronto",
    "Device Safety & Risk Operations Fraud Specialist - Toronto",
    "Safety Response Operations Lead",
    "Fraud Operations Manager",
    "Senior Operations Lead, Fraud",
    "Associate Risk Operations Analyst",
    "Program Manager, Risk Ops Enablement",
    "Risk Operations Analyst",
    "Financial Crime Operations Manager, Anti-Money Laundering",
    "Senior Clinical/Operations Internal Monitoring Manager",
    "Multi-State ABA Operations Manager",
    "Payment Operations Analyst",
    "Senior TA Operations Specialist",
    "Staff Program Manager, Human & LLM Data Annotation Operations",
  ];
  for (const title of titles) {
    const description = "You will build operating models, workflows, and automation. Evaluate merchants and identify suspicious activity. ".repeat(6);
    assert.equal(assessContentNiche(title, description).result, "fail", title);
    const blockers = sourcedPublishBlockers(
      { ...published, title, description_clean: description },
      100,
      "auto_publish_candidate",
    );
    assert.equal(blockers.includes("content_off_niche"), true, title);
  }
});

test("a business operations team label does not make denials work on-niche", () => {
  const denials = assessContentNiche(
    "Senior Operations Manager, Billing/Denials",
    "About the role: own high-impact processes within our Business Operations team, specifically focused on denials management and claims optimization.",
  );
  assert.equal(denials.result, "uncertain");
  const real = assessContentNiche(
    "Operations Manager",
    "About the role: you will own business operations, including the planning cadence and handoffs.",
  );
  assert.equal(real.result, "pass");
  assert.equal(real.category, "operations");
  const teamPlusSystem = assessContentNiche(
    "Operations Manager",
    "About the role: sit with the Business Operations team and own the Salesforce forecast.",
  );
  assert.equal(teamPlusSystem.result, "pass");
  assert.equal(teamPlusSystem.category, "revops");
});

test("enterprise applications passes only when the posting is that systems work", () => {
  const clear = assessContentNiche(
    "Senior Enterprise Applications Engineer",
    "The role: own the enterprise application portfolio, including Slack, from procurement through renewal.",
  );
  assert.equal(clear.result, "pass");
  assert.equal(clear.category, "systems");
  const product = assessContentNiche(
    "Senior Enterprise Applications Engineer",
    "The role: build the customer-facing API and the frontend for the product.",
  );
  assert.equal(product.result, "fail");
  assert.equal(product.reason, "off_title");
});

test("a GTM Engineer posting passes only when the work is GTM systems or process automation", () => {
  const clear = assessContentNiche(
    "Founding GTM Engineer",
    "The role: design the go-to-market systems and the automations across HubSpot, Clay, and internal tools.",
  );
  assert.equal(clear.result, "pass");
  assert.equal(clear.category, "revops");
  const content = assessContentNiche(
    "GTM Engineer, Content",
    "About the role: build the content machine, programmatic SEO, and the pages that turn search demand into signups.",
  );
  assert.equal(content.result, "fail");
  assert.equal(content.reason, "off_title");
});

test("an operations analyst whose main work is fraud review fails, and a generic operations title stays unconfirmed", () => {
  const fraud = assessContentNiche(
    "Operations Analyst",
    "What you'll do: review account activity and identify suspicious activity and fraud patterns.",
  );
  assert.equal(fraud.result, "fail");
  const generic = assessContentNiche("Operations Lead (Midwest Remote)", "You will own the midwest region and report to the director.");
  assert.equal(generic.result, "uncertain");
  assert.equal(
    sourcedPublishBlockers(
      { ...published, title: generic ? "Operations Lead (Midwest Remote)" : "", description_clean: "You will own the midwest region and report to the director." },
      100,
      "auto_publish_candidate",
    ).includes("content_unconfirmed"),
    true,
  );
});

test("explicit hybrid does not receive REMOTE_UNCLEAR unless the posting contradicts it", () => {
  const clear = scoreCandidate({
    title: "Associate Manager, Sales Operations - NY",
    company_name: "NerdWallet",
    apply_url: "https://jobs.ashbyhq.com/nerdwallet/1",
    job_url: "https://jobs.ashbyhq.com/nerdwallet/1",
    location_text: "New York, NY",
    remote_policy: "Hybrid",
    description_clean: "This is a hybrid sales operations role. Salesforce forecasting and pipeline reviews. ".repeat(8),
    salary_present: true,
    source_type: "ashby",
    source_validation_state: "allowed",
    source_enabled: true,
  });
  assert.equal(clear.reasons.includes("REMOTE_UNCLEAR"), false);
  assert.equal(clear.reasons.includes("ONSITE_ONLY"), false);
  const conflict = scoreCandidate({
    ...{
      title: "Associate Manager, Sales Operations - NY",
      company_name: "NerdWallet",
      apply_url: "https://jobs.ashbyhq.com/nerdwallet/1",
      job_url: "https://jobs.ashbyhq.com/nerdwallet/1",
      location_text: "New York, NY",
      remote_policy: "Hybrid",
      description_clean: "This role is fully remote.",
      salary_present: true,
      source_type: "ashby",
      source_validation_state: "allowed",
      source_enabled: true,
    },
  });
  assert.equal(conflict.reasons.includes("REMOTE_UNCLEAR"), true);
  const onsite = scoreCandidate({
    title: "Senior Manager, GTM & Sales Ops",
    company_name: "Quantcast",
    apply_url: "https://jobs.ashbyhq.com/quantcast/1",
    job_url: "https://jobs.ashbyhq.com/quantcast/1",
    location_text: "San Francisco, CA",
    remote_policy: "Onsite",
    description_clean: "This role is in the office. ".repeat(8),
    salary_present: true,
    source_type: "ashby",
    source_validation_state: "allowed",
    source_enabled: true,
  });
  assert.equal(onsite.reasons.includes("ONSITE_ONLY"), true);
});
