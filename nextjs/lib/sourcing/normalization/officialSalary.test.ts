import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseOfficialSalary,
  parseSalaryFromText,
  parsedSalaryFromStructured,
  perkSalaryRejectReason,
  storedPayLooksLikePerk,
} from "./salary";

test("a structured zero range is not pay", () => {
  const parsed = parsedSalaryFromStructured({ min: 0, max: 0, currency: "EUR", period: "YEARLY" });
  assert.equal(parsed.salary_present, false);
  assert.equal(parsed.salary_amount_min, 0);
  assert.equal(parsed.salary_amount_max, 0);
  assert.ok(parsed.salary_parse_notes.includes("zero_not_pay"));
});

test("a structured Canadian band stays pay", () => {
  const parsed = parsedSalaryFromStructured({ min: 90000, max: 120000, currency: "CAD", period: "YEARLY" });
  assert.equal(parsed.salary_present, true);
  assert.equal(parsed.salary_amount_min, 90000);
  assert.equal(parsed.salary_amount_max, 120000);
  assert.equal(parsed.salary_currency, "CAD");
});

test("a structured Ashby band keeps the exact dollars", () => {
  const parsed = parsedSalaryFromStructured({ min: 148500, max: 175000, currency: "USD", period: "1 YEAR" });
  assert.equal(parsed.salary_present, true);
  assert.equal(parsed.salary_amount_min, 148500);
  assert.equal(parsed.salary_amount_max, 175000);
  assert.equal(parsed.salary_parse_notes.includes("rounded_for_storage"), false);
});

test("the same band written twice is not a second band", () => {
  const parsed = chooseOfficialSalary(
    "Compensation: $55,000 - $72,000 per year. Salary Range: 55,000 - 72,000 USD (gross, annually).",
  );
  assert.equal(parsed.salary_present, true);
  assert.equal(parsed.salary_amount_min, 55000);
  assert.equal(parsed.salary_amount_max, 72000);
  assert.equal(parsed.salary_currency, "USD");
});

test("a single range keeps both bounds, currency, and year", () => {
  const parsed = chooseOfficialSalary("Base salary £91,400 &mdash; £123,600 GBP per year.");
  assert.equal(parsed.salary_present, true);
  assert.equal(parsed.salary_currency, "GBP");
  assert.equal(parsed.salary_period, "year");
  assert.equal(parsed.salary_amount_min, 91400);
  assert.equal(parsed.salary_amount_max, 123600);
});

test("European thousands keep both euro bounds", () => {
  const parsed = parseSalaryFromText("Ireland Pay Range €93.500 - €126.500 EUR per year");
  assert.equal(parsed.salary_currency, "EUR");
  assert.equal(parsed.salary_period, "year");
  assert.equal(parsed.salary_amount_min, 93500);
  assert.equal(parsed.salary_amount_max, 126500);
});

test("Toast zones, Twilio bands, and Dropbox currencies are not collapsed", () => {
  for (const text of [
    "Zone A $115,000 &mdash; $184,000 USD Zone B $100,000 &mdash; $160,000 USD Zone C $90,000 &mdash; $144,000 USD",
    "Colorado $106,320 - $132,900. New York $112,560 - $140,700.",
    "United Kingdom Pay Range £91,400 - £123,600 GBP. Ireland Pay Range €93.500 - €126.500 EUR.",
  ]) {
    const parsed = chooseOfficialSalary(text);
    assert.equal(parsed.salary_present, false);
    assert.equal(parsed.salary_amount_min, null);
    assert.equal(parsed.salary_amount_max, null);
    assert.ok(parsed.salary_parse_notes.includes("multiple_salary_bands"));
  }
});

test("a bare dollar range is dollars on Remote and in every country", () => {
  for (const location of ["Remote", "Remote - USA or Canada", "United States", "Toronto, Canada", "London, United Kingdom", "Singapore", ""]) {
    const parsed = chooseOfficialSalary("$108,500 - $155,000 a year", location);
    assert.equal(parsed.salary_present, true, location);
    assert.equal(parsed.salary_currency, "USD", location);
    assert.equal(parsed.salary_amount_min, 108500, location);
    assert.equal(parsed.salary_amount_max, 155000, location);
    assert.equal(parsed.salary_parse_notes.includes("currency_unconfirmed"), false, location);
  }
});

test("a Canada dollar range stays dollars unless the posting names CAD", () => {
  const dollars = chooseOfficialSalary("$150,500 - $215,000 a year", "Toronto, Canada");
  assert.equal(dollars.salary_present, true);
  assert.equal(dollars.salary_currency, "USD");
  assert.equal(dollars.salary_amount_min, 150500);
  assert.equal(dollars.salary_amount_max, 215000);
  const named = chooseOfficialSalary("CA$150,500 - CA$215,000 a year", "Toronto, Canada");
  assert.equal(named.salary_present, true);
  assert.equal(named.salary_currency, "CAD");
});

test("a posting with no pay stays missing pay when the location is the United States", () => {
  const parsed = chooseOfficialSalary("Revenue operations and Salesforce.", "Remote, United States");
  assert.equal(parsed.salary_present, false);
  assert.equal(parsed.salary_currency, null);
  assert.equal(parsed.salary_amount_min, null);
  assert.ok(parsed.salary_parse_notes.includes("no_salary_pattern_match"));
  assert.equal(parsed.salary_parse_notes.includes("currency_unconfirmed"), false);
});

test("pound, euro, US$, and C$ do not depend on the location", () => {
  const pounds = chooseOfficialSalary("Base salary £91,400 - £123,600 a year.", "United States");
  assert.equal(pounds.salary_present, true);
  assert.equal(pounds.salary_currency, "GBP");
  const euros = chooseOfficialSalary("Pay range €93,500 - €126,500 a year.", "Canada");
  assert.equal(euros.salary_present, true);
  assert.equal(euros.salary_currency, "EUR");
  const us = chooseOfficialSalary("Base pay US$108,500 - US$155,000 a year.", "Canada");
  assert.equal(us.salary_present, true);
  assert.equal(us.salary_currency, "USD");
  const canadian = chooseOfficialSalary("Base pay C$150,500 - C$215,000 a year.", "United States");
  assert.equal(canadian.salary_present, true);
  assert.equal(canadian.salary_currency, "CAD");
  assert.equal(canadian.salary_amount_min, 150500);
  assert.equal(canadian.salary_amount_max, 215000);
});

test("an explicit USD code confirms the dollar range", () => {
  const parsed = chooseOfficialSalary("Base salary $108,500 - $155,000 USD a year", "Canada");
  assert.equal(parsed.salary_present, true);
  assert.equal(parsed.salary_currency, "USD");
});

test("a CA$ range is Canadian dollars, and a second country band is not merged into it", () => {
  const canada = chooseOfficialSalary("Canada : CA$150.5K - CA$215K base a year");
  assert.equal(canada.salary_present, true);
  assert.equal(canada.salary_currency, "CAD");
  assert.equal(canada.salary_amount_min, 150500);
  assert.equal(canada.salary_amount_max, 215000);
  const both = chooseOfficialSalary("United States: $108.5K – $155K base Canada : CA$150.5K - CA$215K base");
  assert.equal(both.salary_present, false);
  assert.ok(both.salary_parse_notes.includes("multiple_salary_bands"));
});

test("Canada dollars stay CAD and are not stored as USD", () => {
  const parsed = chooseOfficialSalary("Canada: $150,500 - $215,000 CAD a year");
  assert.equal(parsed.salary_present, true);
  assert.equal(parsed.salary_currency, "CAD");
  assert.equal(parsed.salary_amount_min, 150500);
  assert.equal(parsed.salary_amount_max, 215000);
});

test("US and Canada bands stay separate instead of being merged", () => {
  const parsed = chooseOfficialSalary(
    "USA: $108,500 - $155,000 USD a year. Canada: $150,500 - $215,000 CAD a year.",
  );
  assert.equal(parsed.salary_present, false);
  assert.equal(parsed.salary_amount_min, null);
  assert.ok(parsed.salary_parse_notes.includes("multiple_salary_bands"));
});

test("a Canada listing keeps the Canadian band when the posting also lists a US band", () => {
  const text = "United States: $108.5K – $155K base\n\nCanada : CA$150.5K\nCA$215K base";
  const canada = chooseOfficialSalary(text, "Remote Canada");
  assert.equal(canada.salary_present, true);
  assert.equal(canada.salary_currency, "CAD");
  assert.equal(canada.salary_amount_min, 150500);
  assert.equal(canada.salary_amount_max, 215000);
  const unnamed = chooseOfficialSalary(text, "Remote");
  assert.equal(unnamed.salary_present, false);
  assert.ok(unnamed.salary_parse_notes.includes("multiple_salary_bands"));
});

test("Singapore dollars stay SGD when the amount is written after the code or the dollar sign", () => {
  for (const text of ["The base salary is 239,000 SGD per year.", "Base pay $239,000 SGD per year."]) {
    const parsed = chooseOfficialSalary(text, "Remote Singapore");
    assert.equal(parsed.salary_present, true, text);
    assert.equal(parsed.salary_currency, "SGD");
    assert.equal(parsed.salary_amount_min, 239000);
  }
});

test("a dollar range with USD only after the ceiling keeps both bounds", () => {
  const parsed = chooseOfficialSalary("The expected base salary range for this position is $160,000-180,000 USD.");
  assert.equal(parsed.salary_present, true);
  assert.equal(parsed.salary_amount_min, 160000);
  assert.equal(parsed.salary_amount_max, 180000);
  assert.equal(parsed.salary_currency, "USD");
});

test("PandaDoc OTE is not a guaranteed base salary", () => {
  const parsed = chooseOfficialSalary("The annual OTE is up to $255,000.");
  assert.equal(parsed.salary_present, false);
  assert.equal(parsed.salary_amount_min, null);
  assert.ok(parsed.salary_parse_notes.includes("ote_not_base"));
});

test("Upvest AI-tool budget is not base pay", () => {
  const text =
    "Best-in-class AI tools: Every Upvenger has €20,000 per year to spend on the best AI tools available. Compensation and equity: competitive, above-market salary.";
  for (const parsed of [chooseOfficialSalary(text), parseSalaryFromText(text)]) {
    assert.equal(parsed.salary_present, false);
    assert.equal(parsed.salary_amount_min, null);
    assert.ok(parsed.salary_parse_notes.includes("perk_not_base"));
  }
});

test("Sprinto workspace stipend is not base pay", () => {
  const text =
    "Life insurance worth 3x your annual salary. Workspace setup of your dreams: We chip in INR 35,000 to help you build a setup that works for you.";
  for (const parsed of [chooseOfficialSalary(text, "Bengaluru, India"), parseSalaryFromText(text)]) {
    assert.equal(parsed.salary_present, false);
    assert.equal(parsed.salary_amount_min, null);
    assert.ok(parsed.salary_parse_notes.includes("perk_not_base"));
  }
});

test("an education budget is not base pay", () => {
  const text = "Learning and development: Education budget of €25,000 per year for courses and conferences.";
  const parsed = chooseOfficialSalary(text);
  assert.equal(parsed.salary_present, false);
  assert.equal(parsed.salary_amount_min, null);
  assert.ok(parsed.salary_parse_notes.includes("perk_not_base"));
});

test("a bonus amount is not base pay, and a real band plus bonus still parses", () => {
  const bonusOnly = chooseOfficialSalary("Annual performance bonus of $25,000.");
  assert.equal(bonusOnly.salary_present, false);
  assert.ok(bonusOnly.salary_parse_notes.includes("perk_not_base"));
  const withBase = chooseOfficialSalary("Base salary $120,000 - $150,000 a year plus bonus.");
  assert.equal(withBase.salary_present, true);
  assert.equal(withBase.salary_amount_min, 120000);
  assert.equal(withBase.salary_amount_max, 150000);
});

test("an insurance cap is not base pay", () => {
  const text = "Health insurance with coverage up to $50,000 per year for you and your family.";
  for (const parsed of [chooseOfficialSalary(text), parseSalaryFromText(text)]) {
    assert.equal(parsed.salary_present, false);
    assert.equal(parsed.salary_amount_min, null);
  }
});

test("a funding total is not base pay", () => {
  const text = "The company has raised $500,000 in seed funding to fuel our mission.";
  const parsed = chooseOfficialSalary(text);
  assert.equal(parsed.salary_present, false);
  assert.equal(parsed.salary_amount_min, null);
  assert.ok(parsed.salary_parse_notes.includes("perk_not_base"));
});

test("a real euro salary range still parses", () => {
  const parsed = chooseOfficialSalary("The base salary range for this role is €55,000 - €70,000 a year.");
  assert.equal(parsed.salary_present, true);
  assert.equal(parsed.salary_currency, "EUR");
  assert.equal(parsed.salary_amount_min, 55000);
  assert.equal(parsed.salary_amount_max, 70000);
});

test("a compensation range still parses when the same line mentions education or bonus", () => {
  const education = chooseOfficialSalary(
    "Compensation Range $204,000 - $242,000 USD A candidate's final salary offer will be based on their skills, education, work location.",
  );
  assert.equal(education.salary_present, true);
  assert.equal(education.salary_amount_min, 204000);
  assert.equal(education.salary_amount_max, 242000);
  const bonus = chooseOfficialSalary("Compensation Range: $147,000 to $157,000 base plus bonus and equity");
  assert.equal(bonus.salary_present, true);
  assert.equal(bonus.salary_amount_min, 147000);
  assert.equal(bonus.salary_amount_max, 157000);
});

test("a life-insurance policy amount is not base pay", () => {
  const parsed = chooseOfficialSalary("Life insurance: $100,000 policy fully covered.");
  assert.equal(parsed.salary_present, false);
  assert.ok(parsed.salary_parse_notes.includes("perk_not_base"));
});

test("a real low euro salary is not dropped by the perk filter", () => {
  const parsed = chooseOfficialSalary("Salary: €20,000 - €24,000 a year.");
  assert.equal(parsed.salary_present, true);
  assert.equal(parsed.salary_currency, "EUR");
  assert.equal(parsed.salary_amount_min, 20000);
  assert.equal(parsed.salary_amount_max, 24000);
  assert.equal(
    storedPayLooksLikePerk({
      description: "Salary: €20,000 - €24,000 a year.",
      salary_amount_min: 20000,
      salary_amount_max: 24000,
    }),
    false,
  );
  assert.equal(
    storedPayLooksLikePerk({
      description: "Every Upvenger has €20,000 per year to spend on the best AI tools available.",
      salary_amount_min: 20000,
      salary_amount_max: null,
    }),
    true,
  );
});

test("each confirmed perk salary type gets its own reject reason", () => {
  assert.equal(
    perkSalaryRejectReason({
      description: "Every Upvenger has €20,000 per year to spend on the best AI tools available.",
      salary_amount_min: 20000,
    }),
    "salary_ai_budget",
  );
  assert.equal(
    perkSalaryRejectReason({
      description: "We chip in INR 35,000 to help you build a setup that works for you.",
      salary_amount_min: 35000,
    }),
    "salary_stipend",
  );
  assert.equal(
    perkSalaryRejectReason({
      description: "Life insurance: $100,000 policy fully covered. We also give people an AI tool login.",
      salary_amount_min: 100000,
    }),
    "salary_insurance",
  );
  assert.equal(
    perkSalaryRejectReason({
      description: "Learning and development: Education budget of €25,000 per year for courses and conferences.",
      salary_amount_min: 25000,
    }),
    "salary_education_budget",
  );
  assert.equal(
    perkSalaryRejectReason({
      description: "Annual performance bonus of $25,000.",
      salary_amount_min: 25000,
    }),
    "salary_bonus",
  );
  assert.equal(
    perkSalaryRejectReason({
      description: "The company has raised $500,000 in seed funding to fuel our mission.",
      salary_amount_min: 500000,
    }),
    "salary_funding",
  );
  assert.equal(
    perkSalaryRejectReason({
      description: "Health insurance with coverage up to $50,000 per year for you and your family.",
      salary_amount_min: 50000,
    }),
    "salary_insurance",
  );
});

test("a re-normalized perk posting with cleared amounts is still rejected from the description", () => {
  assert.equal(
    perkSalaryRejectReason({
      description: "Every Upvenger has €20,000 per year to spend on the best AI tools available.",
      salary_amount_min: null,
      salary_amount_max: null,
    }),
    "salary_ai_budget",
  );
});

test("the four confirmed listings are planned for reject from current posting data", async () => {
  const { planPerkSalaryReject } = await import("../../../scripts/prepare-perk-salary-rejects");
  assert.equal(
    planPerkSalaryReject({
      jobId: "31573afd-fdd0-4a68-9950-cb46e1ffb4bf",
      status: "published",
      description: "Every Upvenger has €20,000 per year to spend on the best AI tools available.",
      salary_amount_min: 20000,
    }).reason,
    "salary_ai_budget",
  );
  assert.equal(
    planPerkSalaryReject({
      jobId: "e3e95e04-8127-4623-993c-53e6ee555c7a",
      status: "published",
      description: "Life insurance: $100,000 policy fully covered.",
      salary_amount_min: 100000,
    }).action,
    "reject",
  );
});

test("a bare amount with a currency is not proof of pay", () => {
  for (const text of ["€20,000", "$100,000", "INR 35,000", "The package mentions €20,000 and equity."]) {
    for (const parsed of [chooseOfficialSalary(text), parseSalaryFromText(text)]) {
      assert.equal(parsed.salary_present, false, text);
    }
    assert.equal(chooseOfficialSalary(text).salary_amount_min, null, text);
  }
});

test("a single amount stays pay when the posting names the wage or the period", () => {
  const labeled = chooseOfficialSalary("Salary : $160,000");
  assert.equal(labeled.salary_present, true);
  assert.equal(labeled.salary_amount_min, 160000);
  const period = chooseOfficialSalary("Saxbys | Philadelphia, PA (Hybrid) | $72,000/year + Annual Bonus + Benefits");
  assert.equal(period.salary_present, true);
  assert.equal(period.salary_amount_min, 72000);
  const hourly = chooseOfficialSalary("Compensation: $200 per hour");
  assert.equal(hourly.salary_present, true);
  assert.equal(hourly.salary_amount_min, 200);
  assert.equal(hourly.salary_period, "hour");
  const stored = parseSalaryFromText("USD 160000 a year");
  assert.equal(stored.salary_present, true);
  assert.equal(stored.salary_amount_min, 160000);
});

test("structured ATS pay stays pay without a text wage sentence", () => {
  const parsed = parsedSalaryFromStructured({ min: 90000, max: 90000, currency: "EUR", period: "YEARLY" });
  assert.equal(parsed.salary_present, true);
  assert.equal(parsed.salary_amount_min, 90000);
  assert.equal(parsed.salary_detected_from, "ats_structured");
});

test("an empty description is ambiguous and is not a perk reject", () => {
  assert.equal(perkSalaryRejectReason({ description: "", salary_amount_min: 20000 }), null);
  assert.equal(
    perkSalaryRejectReason({
      description: "Salary: €20,000 - €24,000 a year.",
      salary_amount_min: 20000,
      salary_amount_max: 24000,
    }),
    null,
  );
});

test("trusted ATS structured base pay is not rejected for funding or stipend sentences", () => {
  assert.equal(
    perkSalaryRejectReason({
      description: "Omni raised $217M. The company also offers a home-office stipend.",
      salary_amount_min: 240000,
      salary_amount_max: 300000,
      salary_text_raw: "$240K – $300K • Offers Equity",
      salary_detected_from: "ats_structured",
      salary_present: true,
    }),
    null,
  );
  assert.equal(
    perkSalaryRejectReason({
      description: "Handshake offers a $500 wellness stipend and a $2,000 learning stipend.",
      salary_amount_min: 170200,
      salary_amount_max: 212750,
      salary_detected_from: "ats_structured",
      salary_present: true,
    }),
    null,
  );
});

test("a shortened k range keeps both bounds in thousands", () => {
  const cases = [
    ["$115-155k USD base salary", 115000, 155000, "USD"],
    ["$115–155K", 115000, 155000, "USD"],
    ["$115k–155k", 115000, 155000, "USD"],
    ["$115k-155", 115000, 155000, "USD"],
    ["€90-120k a year", 90000, 120000, "EUR"],
    ["£80 – 110K per year", 80000, 110000, "GBP"],
    ["CA$150-215k a year", 150000, 215000, "CAD"],
    ["$115.5-155.5k USD", 115500, 155500, "USD"],
    ["$115 - 155 k USD", 115000, 155000, "USD"],
  ] as const;
  for (const [text, min, max, currency] of cases) {
    for (const parsed of [chooseOfficialSalary(text), parseSalaryFromText(text)]) {
      assert.equal(parsed.salary_present, true, text);
      assert.equal(parsed.salary_amount_min, min, text);
      assert.equal(parsed.salary_amount_max, max, text);
      assert.equal(parsed.salary_currency, currency, text);
      assert.equal(parsed.salary_period, "year", text);
    }
  }
});

test("OTE and option amounts are not stored as base pay after k inheritance", () => {
  for (const parsed of [chooseOfficialSalary("Compensation: $200-240K OTE"), parseSalaryFromText("Compensation: $200-240K OTE")]) {
    assert.equal(parsed.salary_present, false);
    assert.ok(parsed.salary_parse_notes.includes("ote_not_base"));
  }
  const withOptions = chooseOfficialSalary("£75–85K base + £40K+ options");
  assert.equal(withOptions.salary_present, true);
  assert.equal(withOptions.salary_amount_min, 75000);
  assert.equal(withOptions.salary_amount_max, 85000);
  assert.equal(withOptions.salary_currency, "GBP");
  const checkr = chooseOfficialSalary(
    "On-target Earnings OR Base Salary range (Nashville, TN) $64,000 — $80,000 USD",
  );
  assert.equal(checkr.salary_present, true);
  assert.equal(checkr.salary_amount_min, 64000);
  assert.equal(checkr.salary_amount_max, 80000);
});

test("hourly rates, bonuses, and full amounts are not multiplied by a missing k", () => {
  const hourly = chooseOfficialSalary("Compensation: $25-35 per hour");
  assert.equal(hourly.salary_present, true);
  assert.equal(hourly.salary_amount_min, 25);
  assert.equal(hourly.salary_amount_max, 35);
  assert.equal(hourly.salary_period, "hour");
  const hourlyK = chooseOfficialSalary("Compensation: $25-35k per hour");
  assert.equal(hourlyK.salary_present, false);
  assert.ok(hourlyK.salary_parse_notes.includes("implausible_salary_amount"));
  const bonus = chooseOfficialSalary("Annual performance bonus of $10-15k.");
  assert.equal(bonus.salary_present, false);
  assert.ok(bonus.salary_parse_notes.includes("perk_not_base"));
  const mixed = chooseOfficialSalary("Base salary $90,000-120k a year");
  assert.equal(mixed.salary_present, true);
  assert.equal(mixed.salary_amount_min, 90000);
  assert.equal(mixed.salary_amount_max, 120000);
  const bare = chooseOfficialSalary("Salary $115-155 a year");
  assert.equal(bare.salary_present, false);
  assert.equal(bare.salary_amount_min, 115);
  assert.equal(bare.salary_amount_max, 155);
});

test("a shortened European thousands range keeps both bounds", () => {
  const parsed = chooseOfficialSalary("Base salary range: €114.000-€142 a year.");
  assert.equal(parsed.salary_present, true);
  assert.equal(parsed.salary_currency, "EUR");
  assert.equal(parsed.salary_amount_min, 114000);
  assert.equal(parsed.salary_amount_max, 142000);
  const decimal = chooseOfficialSalary("Pay range €40.600-€58 a year");
  assert.equal(decimal.salary_amount_min, 40600);
  assert.equal(decimal.salary_amount_max, 58000);
  for (const parsed of [chooseOfficialSalary("Base salary range: €114.000-€142 a year."), parseSalaryFromText("Base salary range: €114.000-€142 a year.")]) {
    assert.equal(parsed.salary_present, true);
    assert.equal(parsed.salary_amount_min, 114000);
    assert.equal(parsed.salary_amount_max, 142000);
  }
});

test("chooseOfficialSalary and parseSalaryFromText both reject an implausible yearly range", () => {
  for (const parsed of [chooseOfficialSalary("Salary $1-$2 a year"), parseSalaryFromText("Salary $1-$2 a year")]) {
    assert.equal(parsed.salary_present, false);
    assert.equal(parsed.salary_amount_min, 1);
    assert.equal(parsed.salary_amount_max, 2);
    assert.ok(parsed.salary_parse_notes.includes("implausible_salary_amount"));
  }
});

test("a perk-only posting without trusted structured pay is still rejected", () => {
  assert.equal(
    perkSalaryRejectReason({
      description: "The company has raised $500,000 in seed funding to fuel our mission.",
      salary_amount_min: 500000,
      salary_detected_from: "text_body",
      salary_present: true,
    }),
    "salary_funding",
  );
  assert.equal(
    perkSalaryRejectReason({
      description: "Every Upvenger has €20,000 per year to spend on the best AI tools available.",
      salary_amount_min: 20000,
      salary_detected_from: "unknown",
    }),
    "salary_ai_budget",
  );
});
