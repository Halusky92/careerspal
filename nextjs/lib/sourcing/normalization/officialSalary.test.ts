import assert from "node:assert/strict";
import test from "node:test";
import { chooseOfficialSalary, parseSalaryFromText, parsedSalaryFromStructured } from "./salary";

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

test("a dollar sign without a named currency stays unconfirmed", () => {
  const parsed = chooseOfficialSalary("$108,500 - $155,000 a year", "Remote");
  assert.equal(parsed.salary_present, false);
  assert.equal(parsed.salary_currency, null);
  assert.ok(parsed.salary_parse_notes.includes("currency_unconfirmed"));
  assert.equal(parsed.salary_parse_notes.includes("no_salary_pattern_match"), false);
});

test("a bare dollar range uses a clear United States or Canada location", () => {
  const unitedStates = chooseOfficialSalary("$150,000 - $180,000 a year", "United States");
  assert.equal(unitedStates.salary_present, true);
  assert.equal(unitedStates.salary_currency, "USD");
  assert.equal(unitedStates.salary_amount_min, 150000);
  assert.equal(unitedStates.salary_amount_max, 180000);
  const remoteUs = chooseOfficialSalary("$75,000 - $90,000 a year", "Remote, United States");
  assert.equal(remoteUs.salary_present, true);
  assert.equal(remoteUs.salary_currency, "USD");
  const canada = chooseOfficialSalary("$150,500 - $215,000 a year", "Toronto, Canada");
  assert.equal(canada.salary_present, true);
  assert.equal(canada.salary_currency, "CAD");
  assert.equal(canada.salary_amount_min, 150500);
  assert.equal(canada.salary_amount_max, 215000);
});

test("a bare dollar sign stays unconfirmed when the location is not one country", () => {
  for (const location of ["Remote", "Remote - USA or Canada", "London, United Kingdom", ""]) {
    const parsed = chooseOfficialSalary("$108,500 - $155,000 a year", location);
    assert.equal(parsed.salary_present, false, location);
    assert.equal(parsed.salary_currency, null);
    assert.ok(parsed.salary_parse_notes.includes("currency_unconfirmed"));
  }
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
