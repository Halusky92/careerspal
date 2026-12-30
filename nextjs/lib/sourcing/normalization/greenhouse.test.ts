import assert from "node:assert/strict";
import test from "node:test";
import { normalizeGreenhouseRawPayload } from "./greenhouse";

test("Greenhouse keeps every listed hybrid city, including cities outside the short catalog", () => {
  const row = normalizeGreenhouseRawPayload({
    sourceUrl: "https://boards.greenhouse.io/tanium",
    externalJobId: "8415330",
    rawPayload: {
      id: 8415330,
      title: "Senior Sales Operations Manager",
      absolute_url: "https://job-boards.greenhouse.io/tanium/jobs/8415330",
      location: {
        name: "Addison, TX (Hybrid); Bellevue, WA (Hybrid); Durham, NC (Hybrid); Reston, VA (Hybrid); Walnut Creek, CA (Hybrid)",
      },
      content: "<p>This hybrid sales operations role supports the revenue team across the listed offices.</p>",
    },
  });
  assert.match(String(row.location_text), /Addison/);
  assert.match(String(row.location_text), /Bellevue/);
  assert.match(String(row.location_text), /Durham/);
  assert.match(String(row.location_text), /Reston/);
  assert.match(String(row.location_text), /Walnut Creek/);
});

test("Atlas Air uses the cities the posting names as the work base", () => {
  const row = normalizeGreenhouseRawPayload({
    sourceUrl: "https://boards.greenhouse.io/atlasair",
    externalJobId: "4264689009",
    rawPayload: {
      id: 4264689009,
      title: "Senior Enterprise Automation Engineer",
      absolute_url: "https://boards.greenhouse.io/atlasair/jobs/4264689009",
      location: { name: "Erlanger, KY, USA; Miami, FL, USA" },
      content:
        "<p>This is a hybrid role that does require a minimum of 3 days per week in the office. Position is flexible to be based in Erlanger, KY (preference) or Dania Beach, Florida.</p>",
    },
  });
  assert.equal(row.location_text, "Erlanger, KY or Dania Beach, Florida");
  assert.equal(String(row.location_text).includes("Miami"), false);
});

test("Greenhouse does not store an AI-tool budget as salary", () => {
  const row = normalizeGreenhouseRawPayload({
    sourceUrl: "https://boards.greenhouse.io/upvest",
    externalJobId: "ai-budget",
    rawPayload: {
      id: 1,
      title: "Senior RevOps Manager",
      absolute_url: "https://boards.greenhouse.io/upvest/jobs/1",
      location: { name: "Remote" },
      content: "<p>Every employee has €20,000 per year to spend on the best AI tools available.</p>",
    },
  });
  assert.equal(row.salary_present, false);
  assert.equal(row.salary_amount_min, null);
});
