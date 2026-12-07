import assert from "node:assert/strict";
import test from "node:test";
import { selectUnambiguousAshbyBand, type AshbyCompensationTier } from "./ashbySalaryBand";
import { normalizeAshbyRawPayload } from "./ashby";

const wrapbook: AshbyCompensationTier[] = [
  { title: "Zone US1: San Francisco, Los Angeles, Seattle, New York City, Boston, San Diego, Washington DC", components: [{ compensationType: "Salary", currencyCode: "USD", minValue: 216000, maxValue: 297000, interval: "1 YEAR" }] },
  { title: "Zone US2: Austin, Chicago, Miami, California Outside of Zone 1", components: [{ compensationType: "Salary", currencyCode: "USD", minValue: 205000, maxValue: 282000, interval: "1 YEAR" }] },
  { title: "Zone US3: All Other US Locations", components: [{ compensationType: "Salary", currencyCode: "USD", minValue: 183500, maxValue: 252500, interval: "1 YEAR" }] },
  { title: "Zone C: All Locations in Canada", components: [{ compensationType: "Salary", currencyCode: "CAD", minValue: 183500, maxValue: 252500, interval: "1 YEAR" }] },
];

test("a remote US and Canada posting does not mix zones or currencies", () => {
  assert.equal(selectUnambiguousAshbyBand("Remote - US & Canada", wrapbook), null);
});

test("one named city selects only that zone", () => {
  assert.deepEqual(selectUnambiguousAshbyBand("San Francisco", wrapbook), {
    label: wrapbook[0].title,
    currency: "USD",
    min: 216000,
    max: 297000,
    period: "1 YEAR",
  });
  assert.equal(selectUnambiguousAshbyBand("Austin", wrapbook)?.min, 205000);
  assert.equal(selectUnambiguousAshbyBand("Denver", wrapbook)?.min, 183500);
  assert.equal(selectUnambiguousAshbyBand("Toronto", wrapbook)?.currency, "CAD");
});

test("a state that is carved across zones stays unpublished", () => {
  assert.equal(selectUnambiguousAshbyBand("California", wrapbook), null);
  assert.equal(selectUnambiguousAshbyBand("Remote - US", wrapbook), null);
});

test("New York hybrid keeps the New York band and leaves the remote band", () => {
  const tiers: AshbyCompensationTier[] = [
    { title: "New York City", components: [{ compensationType: "Salary", currencyCode: "USD", minValue: 148500, maxValue: 175000, interval: "1 YEAR" }] },
    { title: "Remote", components: [{ compensationType: "Salary", currencyCode: "USD", minValue: 135000, maxValue: 159500, interval: "1 YEAR" }] },
  ];
  const picked = selectUnambiguousAshbyBand("New York (Hybrid)", tiers);
  assert.equal(picked?.min, 148500);
  assert.equal(picked?.max, 175000);
  assert.equal(picked?.currency, "USD");
});

test("an onsite Ashby workplace stays onsite, and an unambiguous zone becomes the salary", () => {
  const onsite = normalizeAshbyRawPayload({
    sourceUrl: "https://jobs.ashbyhq.com/homebase",
    externalJobId: "1",
    companyName: "Homebase",
    rawPayload: {
      id: "1",
      title: "Lead Revenue Operations Specialist",
      location: "Denver",
      workplaceType: "OnSite",
      descriptionPlain: "Our Hybrid Rhythm means Monday through Thursday are in-office days.",
      applyUrl: "https://jobs.ashbyhq.com/homebase/1",
    },
  });
  assert.equal(onsite.remote_policy, "Onsite");

  const zoned = normalizeAshbyRawPayload({
    sourceUrl: "https://jobs.ashbyhq.com/wrapbook",
    externalJobId: "2",
    companyName: "Wrapbook",
    rawPayload: {
      id: "2",
      title: "Senior Director, Revenue Operations",
      location: "San Francisco",
      workplaceType: "Hybrid",
      descriptionPlain: "This is a hybrid revenue operations role.",
      applyUrl: "https://jobs.ashbyhq.com/wrapbook/2",
      compensation: { compensationTierSummary: "$183.5K – $297K • Multiple Ranges", compensationTiers: wrapbook },
    },
  });
  assert.equal(zoned.remote_policy, "Hybrid");
  assert.equal(zoned.salary_present, true);
  assert.equal(zoned.salary_currency, "USD");
  assert.equal(zoned.salary_amount_min, 216000);
  assert.equal(zoned.salary_amount_max, 297000);
  assert.ok(zoned.salary_parse_notes.includes("matched_zone_band"));
  assert.equal(zoned.salary_parse_notes.includes("multiple_salary_bands"), false);
});
