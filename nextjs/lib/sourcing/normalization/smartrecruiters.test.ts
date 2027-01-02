import assert from "node:assert/strict";
import test from "node:test";
import { discoveryMarketBlockers } from "../pipeline/discoveryPublishGate";
import { scoreCandidate } from "../evaluation/scoring";
import { normalizeSmartRecruitersRawPayload } from "./smartrecruiters";

const duties = "Product operations owns the release process, internal workflows, and the operating model for the product teams. ".repeat(8);

test("a structured SmartRecruiters salary and remote flag stay as the board sent them", () => {
  const row = normalizeSmartRecruitersRawPayload({
    sourceUrl: "https://jobs.smartrecruiters.com/Xplor",
    externalJobId: "744000159941074",
    rawPayload: {
      id: "744000159941074",
      name: "Product Operations Leader",
      releasedDate: "2026-11-02T15:00:00.000Z",
      applyUrl: "https://jobs.smartrecruiters.com/Xplor/744000159941074-product-operations-leader",
      postingUrl: "https://jobs.smartrecruiters.com/Xplor/744000159941074-product-operations-leader",
      company: { identifier: "Xplor", name: "Xplor" },
      location: {
        city: "Remote",
        region: "OR",
        country: "us",
        remote: true,
        hybrid: false,
        fullLocation: "Remote, OR, United States",
      },
      typeOfEmployment: { id: "permanent", label: "Full-time" },
      compensation: { min: 179000, max: 187000, currency: "USD", period: "YEARLY" },
      department: { label: "Product" },
      jobAd: {
        sections: {
          companyDescription: { text: "<p>About the company.</p>" },
          jobDescription: { text: `<p>${duties}</p>` },
          qualifications: { text: "<p>Experience in product operations.</p>" },
          additionalInformation: { text: "<p>Full-time.</p>" },
        },
      },
    },
  });

  assert.equal(row.source_type, "smartrecruiters");
  assert.equal(row.title, "Product Operations Leader");
  assert.equal(row.company_name, "Xplor");
  assert.equal(row.location_text, "Remote, OR, United States");
  assert.equal(row.remote_policy, "Remote");
  assert.equal(row.salary_present, true);
  assert.equal(row.salary_currency, "USD");
  assert.equal(row.salary_period, "year");
  assert.equal(row.salary_amount_min, 179000);
  assert.equal(row.salary_amount_max, 187000);
  assert.equal(row.salary_detected_from, "ats_structured");
  assert.equal(row.provenance.employment_type, "Full-time");
  assert.equal(String(row.description_clean).includes("About the company"), false);
  assert.equal(discoveryMarketBlockers(row).length, 0);

  const scored = scoreCandidate({
    title: row.title,
    company_name: row.company_name,
    apply_url: row.apply_url,
    job_url: row.job_url,
    location_text: row.location_text,
    remote_policy: row.remote_policy,
    description_clean: row.description_clean,
    salary_present: row.salary_present,
    source_type: row.source_type,
    source_validation_state: "allowed",
    source_enabled: true,
  });
  assert.ok(scored.total >= 85, `score ${scored.total}`);
});

test("EUR 0–0 from SmartRecruiters is not pay, even when the posting names other figures", () => {
  const row = normalizeSmartRecruitersRawPayload({
    sourceUrl: "https://jobs.smartrecruiters.com/Quadient1/744000163456200",
    externalJobId: "744000163456200",
    companyName: "Quadient",
    rawPayload: {
      name: "Deal Desk Manager - Europe H/F",
      location: { city: "Rueil-Malmaison", country: "fr", remote: false, hybrid: true, fullLocation: "Rueil-Malmaison, France" },
      compensation: { min: 0, max: 0, currency: "EUR", period: "YEARLY" },
      jobAd: {
        sections: {
          jobDescription: { text: `<p>${duties} The team reviews ARR and discount levels. A sample deal of €80,000 is not this role's pay.</p>` },
        },
      },
    },
  });
  assert.equal(row.salary_present, false);
  assert.equal(row.salary_amount_min, 0);
  assert.equal(row.salary_amount_max, 0);
  assert.ok(row.salary_parse_notes.includes("zero_not_pay"));
});

test("a bare dollar range in the United States is USD when SmartRecruiters sends no currency code", () => {
  const row = normalizeSmartRecruitersRawPayload({
    sourceUrl: "https://jobs.smartrecruiters.com/Example",
    externalJobId: "1",
    rawPayload: {
      name: "Revenue Operations Manager",
      location: { city: "Austin", region: "TX", country: "us", remote: true, hybrid: false, fullLocation: "Austin, TX, United States" },
      jobAd: { sections: { jobDescription: { text: "<p>Salary: $100,000 - $115,000 based on experience. Remote role with product operations workflows.</p>" } } },
    },
  });
  assert.equal(row.salary_present, true);
  assert.equal(row.salary_currency, "USD");
  assert.equal(row.salary_amount_min, 100000);
  assert.equal(row.salary_amount_max, 115000);
  assert.equal(row.remote_policy, "Remote");
  assert.equal(row.salary_detected_from, "text_comp_section");
});

test("hybrid in France stays hybrid and is not dropped for the country", () => {
  const row = normalizeSmartRecruitersRawPayload({
    sourceUrl: "https://jobs.smartrecruiters.com/Example",
    externalJobId: "2",
    rawPayload: {
      name: "Sales Operations Manager",
      location: { city: "Paris", country: "fr", remote: false, hybrid: true, fullLocation: "Paris, France" },
      compensation: { min: 80000, max: 90000, currency: "EUR", period: "YEARLY" },
      jobAd: { sections: { jobDescription: { text: `<p>${duties}</p>` } } },
    },
  });
  assert.equal(row.remote_policy, "Hybrid");
  assert.equal(discoveryMarketBlockers(row).includes("outside_us"), false);
  assert.equal(discoveryMarketBlockers(row).includes("geo_unconfirmed"), false);
  assert.equal(discoveryMarketBlockers(row).includes("onsite_only"), false);
});

test("an on-site role is not marked remote", () => {
  const row = normalizeSmartRecruitersRawPayload({
    sourceUrl: "https://jobs.smartrecruiters.com/Example",
    externalJobId: "3",
    rawPayload: {
      name: "Business Systems Analyst",
      location: { city: "Nashville", region: "TN", country: "us", remote: false, hybrid: false, fullLocation: "Nashville, TN, United States" },
    },
  });
  assert.equal(row.remote_policy, "Onsite");
  assert.equal(row.location_text, "Nashville, TN, United States");
});

test("SmartRecruiters text fallback does not store an education budget as salary", () => {
  const row = normalizeSmartRecruitersRawPayload({
    sourceUrl: "https://jobs.smartrecruiters.com/Example",
    externalJobId: "edu-budget",
    rawPayload: {
      name: "Revenue Operations Manager",
      location: { city: "Remote", region: "CA", country: "us", remote: true, hybrid: false, fullLocation: "Remote, United States" },
      jobAd: {
        sections: {
          jobDescription: { text: `<p>${duties} Education budget of €25,000 per year for courses.</p>` },
        },
      },
    },
  });
  assert.equal(row.salary_present, false);
  assert.equal(row.salary_amount_min, null);
});

test("SmartRecruiters reads a shortened $115k–155k range as thousands", () => {
  const row = normalizeSmartRecruitersRawPayload({
    sourceUrl: "https://jobs.smartrecruiters.com/Example",
    externalJobId: "k-range",
    rawPayload: {
      name: "Revenue Operations Manager",
      location: { city: "Remote", region: "CA", country: "us", remote: true, hybrid: false, fullLocation: "Remote, United States" },
      jobAd: {
        sections: {
          jobDescription: { text: `<p>${duties} Base salary $115k–155k USD.</p>` },
        },
      },
    },
  });
  assert.equal(row.salary_present, true);
  assert.equal(row.salary_amount_min, 115000);
  assert.equal(row.salary_amount_max, 155000);
  assert.equal(row.salary_currency, "USD");
});
