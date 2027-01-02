import assert from "node:assert/strict";
import test from "node:test";
import { mergeWorkableDetail } from "../connectors/workable";
import { normalizeWorkableRawPayload } from "./workable";

test("a Workable workplace field is read, and a city alone is not on-site", () => {
  const hybrid = normalizeWorkableRawPayload({
    sourceUrl: "https://apply.workable.com/example",
    externalJobId: "HYBRID",
    companyName: "Example",
    rawPayload: {
      title: "Chief of Staff to the CEO",
      description: "<p>Own the operating cadence.</p>",
      workplace: "hybrid",
      city: "Washington",
      country: "United States",
    },
  });
  assert.equal(hybrid.remote_policy, "Hybrid");
  assert.equal(hybrid.location_text, "Washington, United States");

  const city = normalizeWorkableRawPayload({
    sourceUrl: "https://apply.workable.com/example",
    externalJobId: "CITY",
    companyName: "Example",
    rawPayload: {
      title: "Chief of Staff",
      description: "<p>Own the operating cadence.</p>",
      city: "Washington",
      country: "United States",
    },
  });
  assert.equal(city.remote_policy, null);
});

test("a Workable currency code confirms the posted range", () => {
  const merged = mergeWorkableDetail(
    {
      shortcode: "C9D558F1F6",
      title: "Business Systems Analyst",
      telecommuting: true,
      country: "United States",
    },
    {
      description: "<p>Pay Range: $130,000 - $150,000</p>",
      remote: true,
      salary_currency_iso_code: "USD",
      salary_frequency: "year",
      salary_from: 130000,
      salary_to: 150000,
    },
  );
  const row = normalizeWorkableRawPayload({
    sourceUrl: "https://apply.workable.com/quantify-specialty-care",
    externalJobId: "C9D558F1F6",
    companyName: "Quantify Specialty Care",
    rawPayload: merged,
  });
  assert.equal(row.salary_present, true);
  assert.equal(row.salary_currency, "USD");
  assert.equal(row.salary_amount_min, 130000);
  assert.equal(row.salary_amount_max, 150000);
  assert.equal(row.salary_period, "year");
  assert.equal(row.salary_detected_from, "ats_structured");
});

test("a Workable yearly salary of zero is not a posted salary", () => {
  const row = normalizeWorkableRawPayload({
    sourceUrl: "https://apply.workable.com/example",
    externalJobId: "ZERO",
    companyName: "Example",
    rawPayload: {
      title: "Deal Desk Manager - Europe H/F",
      description: "<p>Rémunération compétitive. Deal desk, Salesforce, and revenue operations.</p>",
      country: "France",
      salary_currency_iso_code: "EUR",
      salary_frequency: "year",
      salary_from: 0,
      salary_to: 0,
    },
  });
  assert.equal(row.salary_present, false);
  assert.ok(row.salary_parse_notes.includes("zero_not_pay"));
  assert.equal(row.salary_amount_min, 0);
  assert.equal(row.salary_amount_max, 0);
});

test("a bare dollar sign in the United States is USD when Workable sends no currency code", () => {
  const bare = normalizeWorkableRawPayload({
    sourceUrl: "https://apply.workable.com/example",
    externalJobId: "BARE",
    companyName: "Example",
    rawPayload: {
      title: "Business Operations Manager",
      description: "<p>The base annual salary for this position is $90,000-$125,000.</p>",
      telecommuting: true,
      country: "United States",
      salary_from: 90000,
      salary_to: 125000,
    },
  });
  assert.equal(bare.salary_present, true);
  assert.equal(bare.salary_currency, "USD");
  assert.equal(bare.salary_amount_min, 90000);
  assert.equal(bare.salary_amount_max, 125000);
  assert.equal(bare.salary_detected_from, "text_comp_section");

  const symbol = normalizeWorkableRawPayload({
    sourceUrl: "https://apply.workable.com/example",
    externalJobId: "SIGN",
    companyName: "Example",
    rawPayload: {
      title: "Business Operations Manager",
      description: "<p>Pay Range: $90,000-$125,000</p>",
      telecommuting: true,
      country: "United States",
      salary_currency_iso_code: "$",
      salary_frequency: "year",
      salary_from: 90000,
      salary_to: 125000,
    },
  });
  assert.equal(symbol.salary_present, true);
  assert.equal(symbol.salary_currency, "USD");
  assert.notEqual(symbol.salary_detected_from, "ats_structured");

  const remoteDollars = normalizeWorkableRawPayload({
    sourceUrl: "https://apply.workable.com/example",
    externalJobId: "REMOTE",
    companyName: "Example",
    rawPayload: {
      title: "Business Operations Manager",
      description: "<p>Pay Range: $90,000-$125,000</p>",
      telecommuting: true,
      salary_currency_iso_code: "$",
      salary_frequency: "year",
      salary_from: 90000,
      salary_to: 125000,
    },
  });
  assert.equal(remoteDollars.salary_present, true);
  assert.equal(remoteDollars.salary_currency, "USD");
  assert.equal(remoteDollars.salary_amount_min, 90000);
  assert.equal(remoteDollars.salary_amount_max, 125000);
});

test("Workable keeps base pay and OTE separate when the structured range mixes them", () => {
  const row = normalizeWorkableRawPayload({
    sourceUrl: "https://apply.workable.com/coursedog-1",
    externalJobId: "95DF3785FE",
    companyName: "Coursedog",
    rawPayload: {
      title: "GTM Engineer",
      description:
        "<p>This position offers a competitive base salary between 110,000 - 130,000, based on experience and qualifications. The role also includes a performance-based variable compensation component, bringing total on-target earnings (OTE) to 120,000 - 140,000 when performance objectives are achieved.</p>",
      telecommuting: true,
      country: "United States",
      salary_currency_iso_code: "USD",
      salary_frequency: "year",
      salary_from: 110000,
      salary_to: 140000,
    },
  });
  assert.equal(row.salary_currency, "USD");
  assert.equal(row.salary_amount_min, 110000);
  assert.equal(row.salary_amount_max, 130000);
  assert.match(String(row.salary_text_raw), /Base: USD 110000–130000/);
  assert.match(String(row.salary_text_raw), /OTE: USD 120000–140000/);
});

test("an explicit USD code in the description still confirms pay when Workable sends no currency field", () => {
  const row = normalizeWorkableRawPayload({
    sourceUrl: "https://apply.workable.com/example",
    externalJobId: "TEXT",
    companyName: "Example",
    rawPayload: {
      title: "Revenue Operations Manager",
      description: "<p>Base salary $130,000 - $150,000 USD a year.</p>",
      telecommuting: true,
      country: "United States",
    },
  });
  assert.equal(row.salary_present, true);
  assert.equal(row.salary_currency, "USD");
  assert.equal(row.salary_amount_min, 130000);
  assert.equal(row.salary_amount_max, 150000);
});

test("Workable text fallback does not store a life-insurance policy as salary", () => {
  const row = normalizeWorkableRawPayload({
    sourceUrl: "https://apply.workable.com/example",
    externalJobId: "INSURANCE",
    companyName: "Example",
    rawPayload: {
      title: "GTM Engineer",
      description: "<p>Life insurance: $100,000 policy fully covered.</p>",
      telecommuting: true,
      country: "United States",
    },
  });
  assert.equal(row.salary_present, false);
  assert.equal(row.salary_amount_min, null);
});

test("Workable reads a shortened $115-155k range as thousands", () => {
  const row = normalizeWorkableRawPayload({
    sourceUrl: "https://apply.workable.com/example",
    externalJobId: "KRANGE",
    companyName: "Example",
    rawPayload: {
      title: "Deal Desk Manager",
      description: "<p>Own deal desk and revenue operations. Base salary $115-155k USD.</p>",
      telecommuting: true,
      country: "United States",
    },
  });
  assert.equal(row.salary_present, true);
  assert.equal(row.salary_amount_min, 115000);
  assert.equal(row.salary_amount_max, 155000);
  assert.equal(row.salary_currency, "USD");
});
