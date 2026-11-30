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
