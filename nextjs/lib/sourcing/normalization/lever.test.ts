import assert from "node:assert/strict";
import test from "node:test";
import { normalizeLeverRawPayload } from "./lever";

test("Lever header keeps the role place and full-time, not the office paragraph", () => {
  const row = normalizeLeverRawPayload({
    sourceUrl: "https://jobs.lever.co/bazaarvoice",
    externalJobId: "aa1f75d3-d3db-49a8-9cca-acb1bc88d4cf",
    companyName: "Bazaarvoice",
    rawPayload: {
      text: "Director, Product Operations",
      categories: {
        commitment: "Full-time",
        department: "Product Management",
        location: "Austin",
        team: "R&D",
        allLocations: ["Austin", "Remote, United States"],
      },
      workplaceType: "remote",
      country: "US",
      descriptionPlain:
        "Our brand promise: closing the gap. Bazaarvoice is headquartered in Austin, Texas with offices in North America, Europe, Asia and Australia. Great Place to Work in the US, Australia, India, Lithuania, France, Germany and the UK.",
    },
  });
  assert.equal(row.location_text, "Austin, United States");
  assert.equal(row.remote_policy, "Remote");
  assert.equal(row.provenance.employment_type, "Full-time");
  assert.equal(String(row.location_text).includes("India"), false);
  assert.equal(String(row.location_text).includes("Germany"), false);
});

test("a remote label inside parentheses does not leave an empty pair", () => {
  const row = normalizeLeverRawPayload({
    sourceUrl: "https://jobs.lever.co/example",
    externalJobId: "2",
    rawPayload: {
      categories: { location: "United States (Remote)", allLocations: ["United States (Remote)"] },
      workplaceType: "remote",
      country: "US",
    },
  });
  assert.equal(row.location_text, "United States");
  assert.equal(row.remote_policy, "Remote");
});

test("a country code in parentheses becomes the country once", () => {
  const row = normalizeLeverRawPayload({
    sourceUrl: "https://jobs.lever.co/example",
    externalJobId: "3",
    rawPayload: {
      categories: { allLocations: ["Remote (USA)"] },
      workplaceType: "remote",
      country: "US",
    },
  });
  assert.equal(row.location_text, "United States");
  assert.equal(row.remote_policy, "Remote");
});

test("Lever country codes and written full-time labels stay readable", () => {
  const remoteUs = normalizeLeverRawPayload({
    sourceUrl: "https://jobs.lever.co/example",
    externalJobId: "4",
    rawPayload: {
      categories: { allLocations: ["Remote - US"], commitment: "Full-Time (FTE)" },
      workplaceType: "remote",
      country: "US",
    },
  });
  assert.equal(remoteUs.location_text, "United States");
  assert.equal(remoteUs.provenance.employment_type, "Full-time");

  const canada = normalizeLeverRawPayload({
    sourceUrl: "https://jobs.lever.co/example",
    externalJobId: "5",
    rawPayload: {
      categories: { allLocations: ["Remote CA"], commitment: "Permanent - Regular Full-time" },
      workplaceType: "remote",
      country: "CA",
    },
  });
  assert.equal(canada.location_text, "Canada");
  assert.equal(canada.provenance.employment_type, "Full-time");

  const texas = normalizeLeverRawPayload({
    sourceUrl: "https://jobs.lever.co/example",
    externalJobId: "6",
    rawPayload: {
      categories: { allLocations: ["Texas, United States"], commitment: "Mid-Senior Level" },
      workplaceType: "remote",
      country: "US",
    },
  });
  assert.equal(texas.location_text, "Texas, United States");
  assert.equal(texas.provenance.employment_type, undefined);

  const vienna = normalizeLeverRawPayload({
    sourceUrl: "https://jobs.lever.co/example",
    externalJobId: "7",
    rawPayload: {
      categories: { location: "Vienna - Virginia - United States", commitment: "Employee: Full Time" },
      workplaceType: "remote",
      country: "US",
    },
  });
  assert.equal(vienna.location_text, "Vienna, Virginia, United States");
  assert.equal(vienna.provenance.employment_type, "Full-time");
});

test("a remote Lever role that lists allowed states keeps that limit on the location", () => {
  const row = normalizeLeverRawPayload({
    sourceUrl: "https://jobs.lever.co/patchmypc",
    externalJobId: "01bfe5ae-38c9-4cf9-a68c-ec71e1ef8ade",
    rawPayload: {
      text: "Sr. Salesforce Admin, CPQ/Quote to Cash",
      categories: { location: "United States", allLocations: ["United States"] },
      workplaceType: "remote",
      country: "US",
      additionalPlain:
        "Please note: candidates for fully remote positions must reside in one of the following U.S. states:\nAL, AK, AR, AZ, CA, CO, CT, DE, FL, GA, HI, IA, ID, IL, IN, KS, KY, LA, MA, ME, MI, MN, MO, MS, MT, NC, ND, NE, NH, NJ, NM, NV, OH, OK, PA, RI, SC, SD, TN, TX, UT, VA, WA, WI, WV, WY",
    },
  });
  assert.equal(row.location_text, "United States · 46 allowed states");
  assert.equal(row.remote_policy, "Remote");
});

test("a Lever city without a country name still uses the country code", () => {
  const row = normalizeLeverRawPayload({
    sourceUrl: "https://jobs.lever.co/example",
    externalJobId: "1",
    rawPayload: {
      categories: { location: "London", commitment: "Contract" },
      country: "GB",
      workplaceType: "hybrid",
    },
  });
  assert.equal(row.location_text, "London, United Kingdom");
  assert.equal(row.remote_policy, "Hybrid");
  assert.equal(row.provenance.employment_type, "Contract");
});

test("Lever text fallback does not store a workspace stipend as salary", () => {
  const row = normalizeLeverRawPayload({
    sourceUrl: "https://jobs.lever.co/sprinto",
    externalJobId: "dac47af7-e54d-4f0d-ac5e-0694617f9146",
    rawPayload: {
      text: "Senior Marketing Operations Specialist",
      categories: { location: "Bengaluru, India", commitment: "Full-time" },
      workplaceType: "remote",
      country: "IN",
      descriptionPlain: "We chip in INR 35,000 to help you build a setup that works for you.",
    },
  });
  assert.equal(row.salary_present, false);
  assert.equal(row.salary_amount_min, null);
});

test("Lever reads a shortened $115–155K range as thousands", () => {
  const row = normalizeLeverRawPayload({
    sourceUrl: "https://jobs.lever.co/example",
    externalJobId: "k-range",
    rawPayload: {
      text: "Business Operations Lead",
      categories: { location: "Remote, United States", commitment: "Full-time" },
      workplaceType: "remote",
      country: "US",
      descriptionPlain: "This remote business operations role owns the operating cadence. Base salary $115–155K USD.",
    },
  });
  assert.equal(row.salary_present, true);
  assert.equal(row.salary_amount_min, 115000);
  assert.equal(row.salary_amount_max, 155000);
  assert.equal(row.salary_currency, "USD");
});
