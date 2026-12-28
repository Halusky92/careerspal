import assert from "node:assert/strict";
import test from "node:test";
import { formatEmployerSalaryForStorage, formatJobSalary, formatSalaryDisplay, hoursPerWeekFromText, jobSalaryBands, listingPayIsZero, listingSalaryText, salaryTextForSourced, splitDisplayedSalaryBands } from "./formatSalary";

test("employer salary in CAD, pounds, or euros keeps that currency", () => {
  assert.match(formatEmployerSalaryForStorage("CAD 80000-120000"), /CA\$80k/);
  assert.match(formatEmployerSalaryForStorage("CAD 80000-120000"), /CA\$120k/);
  assert.match(formatEmployerSalaryForStorage("£70000-90000"), /£70k/);
  assert.match(formatEmployerSalaryForStorage("€65000-85000"), /€65k/);
});

test("employer salary numbers are stored as USD", () => {
  const stored = formatEmployerSalaryForStorage("80000-120000");
  assert.match(stored, /\$80k/);
  assert.match(stored, /\$120k/);
});

test("employer salary already marked in dollars stays dollars", () => {
  const stored = formatEmployerSalaryForStorage("$90k–$110k");
  assert.match(stored, /\$90k/);
});

test("space thousands like 80 000 become $80k", () => {
  const stored = formatEmployerSalaryForStorage("80 000");
  assert.match(stored, /\$80k/);
  assert.equal(stored.includes("$80 a"), false);
});

test("an exact annual band stays exact in storage and rounds only on display", () => {
  const stored = salaryTextForSourced({ currency: "USD", min: 148500, max: 175000, period: "year" });
  assert.equal(stored, "USD 148500–175000 a year");
  const shown = formatSalaryDisplay(stored);
  assert.match(shown, /\$149k/);
  assert.match(shown, /\$175k/);
  assert.equal(shown.includes("148500"), false);
});

test("a stored floor uses the range from the job description", () => {
  const shown = formatSalaryDisplay(
    "$64k a year",
    "The base salary range for this role is $64,000 – $80,000 a year.",
  );
  assert.match(shown, /\$64k/);
  assert.match(shown, /\$80k/);
  assert.equal(shown.includes("/ month"), false);
});

test("a long Checkr about section still yields the base salary range", () => {
  const shown = formatSalaryDisplay(
    "$64k a year",
    "Checkr has over 100,000 customers. On-target Earnings OR Base Salary range (Nashville, TN) $64,000 — $80,000 USD What We Offer medical coverage and $25K reimbursement.",
  );
  assert.match(shown, /\$64k/);
  assert.match(shown, /\$80k/);
  assert.match(shown, /a year/);
});

test("a lunch stipend and a home-office amount do not hide the stored salary", () => {
  const shown = formatSalaryDisplay(
    "$135k–$170k a year",
    "A weekly lunch stipend of $75/£75 or equivalent. Everyone receives a $500 home office stipend.",
  );
  assert.match(shown, /\$135k/);
  assert.match(shown, /\$170k/);
  assert.equal(shown, "$135k–$170k a year");
});

test("a dollar range is not shown when the posting also states a Canadian band", () => {
  const shown = formatSalaryDisplay(
    "$109k–$155k a year",
    "United States: $108.5K – $155K base Canada : CA$150.5K - CA$215K base",
  );
  assert.equal(shown, "Salary listed");
});

test("a year marker between two amounts stays one salary range", () => {
  const shown = formatSalaryDisplay(
    "From $180k a year",
    "The typical base pay range for this role across the U.S. is: $180,000/year -$270,000/year + bonus + equity + benefits.",
  );
  assert.match(shown, /\$180k/);
  assert.match(shown, /\$270k/);
  assert.equal(shown.startsWith("From "), false);
});

test("EUR 0 is not shown as pay, and CAD 90–120k stays a range", () => {
  assert.equal(formatSalaryDisplay("EUR 0 a year"), "Salary listed");
  assert.equal(formatSalaryDisplay("EUR 0–0 a year"), "Salary listed");
  assert.equal(formatJobSalary({ salary: "EUR 0 a year", description: "Rémunération compétitive." }), "Salary listed");
  assert.equal(salaryTextForSourced({ currency: "EUR", min: 0, max: 0, period: "year" }), "");
  assert.equal(listingPayIsZero({ salary: "EUR 0 a year" }), true);
  const canada = formatSalaryDisplay("CAD 90000–120000 a year");
  assert.match(canada, /CA\$90k/);
  assert.match(canada, /CA\$120k/);
  assert.equal(listingPayIsZero({ salary: "CAD 90000–120000 a year", salaryMin: 90000, salaryMax: 120000 }), false);
  assert.equal(salaryTextForSourced({ currency: "CAD", min: 90000, max: 120000, period: "year" }), "CAD 90000–120000 a year");
});

test("a Workable yearly range stays yearly pay when the posting does not call it OTE", () => {
  const shown = formatJobSalary({
    salary: "USD 300000–450000 a year",
    salaryMin: 300000,
    salaryMax: 450000,
    description:
      "You will have real authority, real accountability, and real upside. Compensation is competitive with the role's scope and accountability. Details are confirmed during the process.",
  });
  assert.equal(shown, "$300k–$450k a year");
  assert.equal(listingPayIsZero({ salary: "USD 300000–450000 a year" }), false);
});

test("a stored floor without a range is labeled From", () => {
  const shown = formatSalaryDisplay("$95k a year");
  assert.match(shown, /^From \$95k a year$/);
});

test("a Canada role that writes dollars keeps the dollar sign", () => {
  const shown = formatSalaryDisplay(
    "$150k–$180k a year",
    "The base salary for this Toronto role is $150,000 - $180,000 a year.",
    "Toronto, Canada",
  );
  assert.match(shown, /\$150k/);
  assert.match(shown, /\$180k/);
  assert.equal(shown.includes("CA$"), false);
});

test("a Canada role shows the Canadian band instead of the US band", () => {
  const shown = formatSalaryDisplay(
    "$109k–$155k a year",
    "United States: $108.5K – $155K base\nCanada : CA$150.5K\nCA$215K base",
    "Remote Canada",
  );
  assert.match(shown, /CA\$151k/);
  assert.match(shown, /CA\$215k/);
  assert.equal(shown.includes("$109k"), false);
});

test("the same Canada role shows the Canadian band from the card and the detail", () => {
  const job = {
    salary: "$109k–$155k a year",
    location: "Remote",
    remotePolicy: "Remote",
    description: "This role is based in Canada. United States: $108.5K – $155K base. Canada: CA$150.5K – CA$215K base.",
  };
  const shown = formatJobSalary(job);
  assert.match(shown, /CA\$151k/);
  assert.match(shown, /CA\$215k/);
  assert.equal(shown.includes("$109k"), false);
});

test("a stored dollar string yields to SGD named in the posting", () => {
  const shown = formatSalaryDisplay("$239k a year", "The annual base salary for this role is 239,000 SGD.");
  assert.match(shown, /SGD 239k/);
  assert.equal(shown.includes("$"), false);
});

test("Checkr Greenhouse copy is annual even when later benefits mention months", () => {
  const description =
    "On-target Earnings OR Base Salary range (Nashville, TN) $80,000 — $100,000 USD What We Offer A fast-paced environment 100% medical coverage Up to 3 months parental leave and $25K reimbursement.";
  const shown = formatSalaryDisplay("$80k a year", description);
  assert.match(shown, /\$80k/);
  assert.match(shown, /\$100k/);
  assert.match(shown, /a year/);
  assert.equal(shown.includes("/ month"), false);
});

test("a repeated compensation line stays one band on the job and the company card", () => {
  const description =
    "Compensation: $55,000 - $72,000 per year. Salary Range: 55,000 - 72,000 USD (gross, annually).";
  const job = { salary: "USD 72000 a year", description, location: "Remote", remotePolicy: "Remote" };
  const exact = listingSalaryText(job);
  assert.match(exact, /55000/);
  assert.match(exact, /72000/);
  assert.equal(formatJobSalary(job), "$55k–$72k a year");
  assert.equal(formatSalaryDisplay(exact), "$55k–$72k a year");
});

test("part-time pay keeps the full-time band and says it is prorated", () => {
  const job = {
    title: "Business Operations Associate",
    type: "Part-time" as const,
    salary: "USD 100000–140000 a year",
    description: "This is a part-time role, about 20 hours a week. Pay is prorated from $100,000 - $140,000 USD per year.",
  };
  assert.equal(hoursPerWeekFromText(job.description), 20);
  const shown = formatJobSalary(job);
  assert.match(shown, /\$100k–\$140k a year/);
  assert.match(shown, /full-time equivalent, prorated for part-time/);
  assert.match(shown, /20 hours a week/);
});

test("Coursedog base pay stays separate from OTE, and the structured currency stays USD", () => {
  const job = {
    salary: "USD 110000–140000 a year",
    salaryCurrency: "USD",
    location: "United States",
    remotePolicy: "Remote",
    description:
      "This position offers a competitive base salary between 110,000 - 130,000, based on experience and qualifications. The role also includes a performance-based variable compensation component, bringing total on-target earnings (OTE) to 120,000 - 140,000 when performance objectives are achieved.",
  };
  assert.equal(listingSalaryText(job), "Base: USD 110000–130000; OTE: USD 120000–140000 a year");
  const shown = formatJobSalary(job);
  assert.match(shown, /Base:/);
  assert.match(shown, /OTE:/);
  assert.match(shown, /\$110k/);
  assert.match(shown, /\$130k/);
  assert.match(shown, /\$120k/);
  assert.match(shown, /\$140k/);
  assert.equal(shown.includes("$110k–$140k"), false);
});

test("a stored floor uses the Credo.AI dollar range that names USD after the ceiling", () => {
  const job = {
    salary: "USD 160000 a year",
    description: "The expected base salary range for this position is $160,000-180,000 USD.",
    location: "USA Remote (Pacific Time Zone Preferred)",
    remotePolicy: "Remote",
  };
  assert.equal(formatJobSalary(job), "$160k–$180k a year");
});

test("regional Ashby bands stay labeled, and OTE stays on the stored band", () => {
  const regional = salaryTextForSourced({
    raw: "San Francisco, NYC & Seattle: USD 120000–148000; Everywhere else in the U.S.: USD 110000–137000",
    currency: "USD",
    min: 110000,
    max: 148000,
    period: "year",
  });
  assert.match(regional, /San Francisco, NYC & Seattle/);
  assert.match(regional, /Everywhere else in the U.S./);
  assert.match(formatSalaryDisplay(regional), /\$120k–\$148k/);
  assert.match(formatSalaryDisplay(regional), /\$110k–\$137k/);
  assert.equal(salaryTextForSourced({ raw: "$70K – $100K OTE", currency: "USD", min: 70000, max: 100000, period: "year" }), "USD 70000–100000 a year OTE");
  assert.equal(formatSalaryDisplay("USD 70000–100000 a year OTE"), "$70k–$100k a year OTE");
});

test("cards round to thousands and the stored band stays exact", () => {
  const exact = salaryTextForSourced({ currency: "USD", min: 121500, max: 130400, period: "year" });
  assert.equal(exact, "USD 121500–130400 a year");
  assert.equal(formatSalaryDisplay(exact), "$122k–$130k a year");
});

test("multi-location pay splits by place and keeps the displayed amounts", () => {
  const shown = formatSalaryDisplay(
    "San Francisco: USD 153408–230112; Washington, DC: USD 127840–191760",
  );
  assert.equal(shown, "San Francisco: $153k–$230k; Washington, DC: $128k–$192k a year");
  assert.deepEqual(splitDisplayedSalaryBands(shown), [
    { location: "San Francisco", pay: "$153k–$230k a year" },
    { location: "Washington, DC", pay: "$128k–$192k a year" },
  ]);
  assert.deepEqual(
    jobSalaryBands({
      salary: "San Francisco: USD 153408–230112; Washington, DC: USD 127840–191760",
    }),
    [
      { location: "San Francisco", pay: "$153k–$230k a year" },
      { location: "Washington, DC", pay: "$128k–$192k a year" },
    ],
  );
});

test("a single salary stays one unlabeled band", () => {
  assert.deepEqual(splitDisplayedSalaryBands("$160k–$180k a year"), [
    { location: null, pay: "$160k–$180k a year" },
  ]);
});
