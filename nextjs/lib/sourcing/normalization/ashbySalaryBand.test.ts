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

test("Ashby secondary offices and countries stay on the location line", () => {
  const plaid = normalizeAshbyRawPayload({
    sourceUrl: "https://jobs.ashbyhq.com/plaid",
    externalJobId: "7afacfa6-14ac-4c37-ab68-461accd29d07",
    rawPayload: {
      id: "7afacfa6-14ac-4c37-ab68-461accd29d07",
      title: "Integrations Operations Engineer",
      location: "San Francisco HQ",
      secondaryLocations: [{ location: "Seattle Office" }],
      workplaceType: "Hybrid",
      descriptionPlain: "This is a hybrid operations role.",
      applyUrl: "https://jobs.ashbyhq.com/plaid/7afacfa6-14ac-4c37-ab68-461accd29d07",
    },
  });
  assert.equal(plaid.location_text, "San Francisco HQ; Seattle Office");

  const augur = normalizeAshbyRawPayload({
    sourceUrl: "https://jobs.ashbyhq.com/augurai",
    externalJobId: "ea330db5-68bc-43cf-a8f0-6278b5e76094",
    rawPayload: {
      id: "ea330db5-68bc-43cf-a8f0-6278b5e76094",
      title: "Research Strategy & Operations Lead",
      location: "United States",
      secondaryLocations: [
        { location: "New Zealand" },
        { location: "Australia" },
        { location: "Canada" },
        { location: "United Kingdom" },
      ],
      workplaceType: "Remote",
      descriptionPlain: "This is a remote strategy role.",
      applyUrl: "https://jobs.ashbyhq.com/augurai/ea330db5-68bc-43cf-a8f0-6278b5e76094",
    },
  });
  assert.equal(augur.location_text, "United States; New Zealand; Australia; Canada; United Kingdom");
});

test("an Ashby remote role with two US bands keeps both regional ranges", () => {
  const deepgram = normalizeAshbyRawPayload({
    sourceUrl: "https://jobs.ashbyhq.com/Deepgram",
    externalJobId: "56d0068b-a787-4682-983c-3ae900ec8692",
    rawPayload: {
      id: "56d0068b-a787-4682-983c-3ae900ec8692",
      title: "Revenue Operations Analyst",
      location: "USA - Remote",
      workplaceType: "Remote",
      descriptionPlain: "This is a remote revenue operations role.",
      applyUrl: "https://jobs.ashbyhq.com/Deepgram/56d0068b-a787-4682-983c-3ae900ec8692",
      compensation: {
        compensationTierSummary: "$110K – $148K • Offers Equity • Offers Bonus • Multiple Ranges",
        compensationTiers: [
          {
            title: "San Francisco, NYC & Seattle",
            components: [{ compensationType: "Salary", currencyCode: "USD", minValue: 120000, maxValue: 148000, interval: "1 YEAR" }],
          },
          {
            title: "Everywhere else in the U.S.",
            components: [{ compensationType: "Salary", currencyCode: "USD", minValue: 110000, maxValue: 137000, interval: "1 YEAR" }],
          },
        ],
      },
    },
  });
  assert.equal(deepgram.salary_present, true);
  assert.match(String(deepgram.salary_text_raw), /San Francisco, NYC & Seattle/);
  assert.match(String(deepgram.salary_text_raw), /Everywhere else in the U.S./);
  assert.equal(deepgram.salary_amount_min, 110000);
  assert.equal(deepgram.salary_amount_max, 148000);
});

test("an Ashby OTE salary component is stored as OTE", () => {
  const permit = normalizeAshbyRawPayload({
    sourceUrl: "https://jobs.ashbyhq.com/permitflow",
    externalJobId: "8a4f2835-e2f1-4d7b-8f92-6f4bf639be7e",
    rawPayload: {
      id: "8a4f2835-e2f1-4d7b-8f92-6f4bf639be7e",
      title: "Operations Lead (Midwest Remote)",
      location: "USA",
      workplaceType: "Remote",
      descriptionPlain: "This is a remote operations role.",
      applyUrl: "https://jobs.ashbyhq.com/permitflow/8a4f2835-e2f1-4d7b-8f92-6f4bf639be7e",
      compensation: {
        compensationTierSummary: "$70K – $100K • Offers Equity • Offers Bonus",
        compensationTiers: [
          {
            tierSummary: "On Target Earnings $70K – $100K • Offers Equity • Offers Bonus",
            components: [
              { compensationType: "Salary", currencyCode: "USD", minValue: 70000, maxValue: 100000, interval: "1 YEAR", summary: "On Target Earnings $70K – $100K" },
            ],
          },
        ],
      },
    },
  });
  assert.equal(permit.salary_present, true);
  assert.match(String(permit.salary_text_raw), /OTE/);
});

test("an Ashby on-site description stays onsite when workplace type is empty", () => {
  const reducto = normalizeAshbyRawPayload({
    sourceUrl: "https://jobs.ashbyhq.com/reducto",
    externalJobId: "848ae0d5-6d5c-4e6a-ad11-e5dee073dd6c",
    rawPayload: {
      id: "848ae0d5-6d5c-4e6a-ad11-e5dee073dd6c",
      title: "Deal Desk Lead",
      location: "San Francisco Office",
      workplaceType: null,
      descriptionPlain: "This is an on-site role based in our San Francisco Office 5 days a week.",
      applyUrl: "https://jobs.ashbyhq.com/reducto/848ae0d5-6d5c-4e6a-ad11-e5dee073dd6c",
    },
  });
  assert.equal(reducto.remote_policy, "Onsite");
});

test("Ashby text fallback does not store an AI-tool budget as salary", () => {
  const row = normalizeAshbyRawPayload({
    sourceUrl: "https://jobs.ashbyhq.com/upvest",
    externalJobId: "42a4eef5-62c6-4517-822d-90968d356d65",
    rawPayload: {
      id: "42a4eef5-62c6-4517-822d-90968d356d65",
      title: "Senior RevOps Manager",
      location: "Remote",
      workplaceType: "Remote",
      descriptionPlain: "Every Upvenger has €20,000 per year to spend on the best AI tools available.",
      applyUrl: "https://jobs.ashbyhq.com/upvest/42a4eef5-62c6-4517-822d-90968d356d65",
    },
  });
  assert.equal(row.salary_present, false);
  assert.equal(row.salary_amount_min, null);
});

test("Ashby reads a shortened $115-155k range as thousands", () => {
  const row = normalizeAshbyRawPayload({
    sourceUrl: "https://jobs.ashbyhq.com/example",
    externalJobId: "k-range",
    rawPayload: {
      id: "k-range",
      title: "Founding Business Operations Lead",
      location: "New York City",
      descriptionPlain:
        "Able to work in person in New York City at least 3 days a week. Compensation: $115-155k USD base salary.",
      applyUrl: "https://jobs.ashbyhq.com/example/k-range",
    },
  });
  assert.equal(row.salary_present, true);
  assert.equal(row.salary_amount_min, 115000);
  assert.equal(row.salary_amount_max, 155000);
  assert.equal(row.salary_currency, "USD");
});
