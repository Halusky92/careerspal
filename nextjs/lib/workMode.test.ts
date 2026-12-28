import assert from "node:assert/strict";
import test from "node:test";
import { cardPlaceLabel, geographyLabel, inferWorkMode, publicLocationLabel, shownWorkMode, workModeDecision } from "./workMode";

test("office anchor days are Hybrid, and an ATS Remote label does not override them", () => {
  const description =
    "This role is based in our San Francisco office. We work from our offices on Mondays, Tuesdays and Thursdays (our Anchor Days).";
  assert.equal(inferWorkMode({ location: "San Francisco", description }), "Hybrid");
  assert.deepEqual(
    workModeDecision({ remotePolicy: "Remote", location: "San Francisco", description }),
    { mode: "", conflict: true },
  );
});

test("a city with no workplace language is not Onsite", () => {
  assert.equal(inferWorkMode({ location: "Nashville, Tennessee" }), "");
  assert.equal(inferWorkMode({ location: "United States" }), "");
});

test("missing location is not invented as Remote", () => {
  assert.equal(inferWorkMode({}), "");
});

test("explicit remote policy without office days stays Remote", () => {
  assert.equal(inferWorkMode({ remotePolicy: "Remote (Global)", location: "Remote" }), "Remote");
});

test("an in-person title and an ATS Remote label stay in review", () => {
  assert.deepEqual(
    workModeDecision({
      title: "Strategy & Operations Manager, In-person",
      remotePolicy: "Remote",
      description: "At Rula, we are a remote-first company. This role scales in-person psychiatry services.",
    }),
    { mode: "", conflict: true },
  );
  assert.equal(
    inferWorkMode({
      title: "Strategy & Operations Manager, In-person",
      description: "At Rula, we are a remote-first company. This role scales in-person psychiatry services.",
    }),
    "Onsite",
  );
});

test("a required hybrid office schedule is Hybrid, and an ATS Remote label conflicts", () => {
  const description = "This individual will work a hybrid schedule in-office (2 days a week), if within the Bay Area.";
  assert.equal(inferWorkMode({ location: "San Francisco, California", description }), "Hybrid");
  assert.deepEqual(
    workModeDecision({
      remotePolicy: "Remote",
      location: "United States - Remote; United States - San Francisco, California",
      description,
    }),
    { mode: "", conflict: true },
  );
});

test("company hybrid-hub boilerplate does not override a Remote - US location", () => {
  assert.equal(
    inferWorkMode({
      remotePolicy: "Remote",
      location: "Remote - US",
      description: "We have a hybrid-hub model. Whether you are in one of our offices or fully remote, we will support you.",
    }),
    "Remote",
  );
});

test("optional local hybrid stays Remote", () => {
  assert.equal(
    inferWorkMode({
      remotePolicy: "Remote",
      description: "Location: Remote, or hybrid in Cambridge, MA if you're local.",
    }),
    "Remote",
  );
});

test("a required office minimum of two days per week is Hybrid, and an ATS Remote label conflicts", () => {
  const description =
    "Employees are expected to be available to work from one of our office hubs at least two days per week, or eight days per month.";
  assert.equal(inferWorkMode({ description }), "Hybrid");
  assert.deepEqual(
    workModeDecision({ remotePolicy: "Remote", location: "United States (Remote)", description }),
    { mode: "", conflict: true },
  );
});

test("three days each week in the office is Hybrid, and an ATS Remote label conflicts", () => {
  const description = "This role is remote, but you must be in the office three days a week.";
  assert.equal(inferWorkMode({ description }), "Hybrid");
  assert.deepEqual(
    workModeDecision({ remotePolicy: "Remote", location: "Remote - US", description }),
    { mode: "", conflict: true },
  );
});

test("a hybrid mix of duties stays Remote when the office is not required", () => {
  assert.equal(
    inferWorkMode({
      remotePolicy: "Remote",
      location: "United States (Remote)",
      description:
        "This hybrid role is roughly half research operations and half researcher enablement. Remote-friendly (US).",
    }),
    "Remote",
  );
  assert.equal(
    geographyLabel({
      location: "Remote",
      remotePolicy: "Remote",
      description:
        "We deliver gift cards worldwide. Fully remote. Work from anywhere in the Americas.",
    }),
    "Not specified",
  );
  assert.equal(
    geographyLabel({
      location: "Remote",
      remotePolicy: "Remote",
      description: "The team supports international sales motions. Candidates must reside in Denver or DC.",
    }),
    "Not specified",
  );
  assert.equal(
    publicLocationLabel({
      location: "Remote",
      remotePolicy: "Remote",
      description: "empowering organizations worldwide with training.",
    }),
    "Remote",
  );
});

test("a fully remote sentence can fill work mode when location is blank", () => {
  assert.equal(
    inferWorkMode({
      description: "This is a fully remote role. You can work from home anywhere in the US.",
    }),
    "Remote",
  );
});

test("unspecified remote geography is Not specified and a named country is kept", () => {
  assert.equal(geographyLabel({ location: "Remote", remotePolicy: "Remote" }), "Not specified");
  assert.equal(geographyLabel({ location: "Remote", remotePolicy: "Remote", description: "We are a global company." }), "Not specified");
  assert.equal(geographyLabel({ location: "Remote (Global)", remotePolicy: "Remote" }), "Global");
  assert.equal(geographyLabel({ location: "Remote", description: "This role is open to international candidates." }), "International");
  assert.equal(geographyLabel({ location: "Remote - US", description: "We also hire international contractors." }), "US");
  assert.equal(geographyLabel({ location: "Worldwide", remotePolicy: "Remote" }), "Worldwide");
  assert.equal(geographyLabel({ location: "Remote - United Kingdom", remotePolicy: "Remote" }), "United Kingdom");
  assert.equal(geographyLabel({ location: "Remote - USA or Canada", remotePolicy: "Remote" }), "USA or Canada");
  assert.equal(geographyLabel({ location: "Remote - US", remotePolicy: "Remote" }), "US");
  assert.equal(
    geographyLabel({
      location: "Remote",
      remotePolicy: "Remote",
      description: "This role is open to any candidates located in the continental US.",
    }),
    "United States",
  );
  assert.equal(
    geographyLabel({
      location: "Hybrid",
      remotePolicy: "Hybrid",
      description:
        "This role can be based in either San Francisco or New York City. We work from our offices on Mondays, Tuesdays and Thursdays (our Anchor Days).",
    }),
    "San Francisco or New York City",
  );
  assert.equal(
    geographyLabel({
      location: "Remote",
      remotePolicy: "Remote",
      description: "Our headquarters is in San Francisco. This role is remote.",
    }),
    "Not specified",
  );
  assert.equal(geographyLabel({ location: "Hybrid - San Francisco - 3 days/week", remotePolicy: "Hybrid" }), "San Francisco 3 days/week");
  assert.equal(geographyLabel({ location: "New York, NY", remotePolicy: "Hybrid" }), "New York, NY");
  assert.equal(publicLocationLabel({ location: "Remote", description: "This role is open to international candidates." }), "Remote • International");
  assert.equal(publicLocationLabel({ location: "Worldwide", remotePolicy: "Remote" }), "Worldwide");
  assert.equal(publicLocationLabel({ location: "Remote", remotePolicy: "Remote" }), "Remote");
  assert.equal(publicLocationLabel({ location: "Remote - US", remotePolicy: "Remote" }), "Remote - US");
  assert.equal(geographyLabel({ location: "Remote • United States", remotePolicy: "Remote" }), "United States");
  assert.equal(publicLocationLabel({ location: "Remote • • United States", remotePolicy: "Remote" }), "Remote • United States");
  assert.equal(
    geographyLabel({ title: "Marketing Operations Manager - US Remote", location: "Remote", remotePolicy: "Remote" }),
    "United States",
  );
  assert.equal(
    publicLocationLabel({ title: "Marketing Operations Manager - US Remote", location: "Remote", remotePolicy: "Remote" }),
    "Remote • United States",
  );
  assert.equal(inferWorkMode({ title: "Marketing Operations Manager - US Remote", location: "Remote" }), "Remote");
  assert.equal(
    geographyLabel({
      location: "Remote",
      remotePolicy: "Remote",
      description: `${"The company builds tools for clinics. ".repeat(200)}100% remote within the United States, with travel for company retreats.`,
    }),
    "United States",
  );
  assert.equal(
    geographyLabel({
      location: "Remote",
      description: "More than 25,000 hospitals across all 50 states rely on the product. Customers in the United States use it daily.",
    }),
    "Not specified",
  );
  assert.deepEqual(
    workModeDecision({
      remotePolicy: "Remote",
      location: "United States (Remote)",
      description:
        "We are a hybrid company. Employees are expected to be available to work from one of our office hubs at least two days per week, or eight days per month.",
    }),
    { mode: "", conflict: true },
  );
  assert.equal(
    inferWorkMode({
      location: "United States",
      description:
        "Employees are expected to be available to work from one of our office hubs at least two days per week, or eight days per month.",
    }),
    "Hybrid",
  );
  assert.equal(
    publicLocationLabel({
      location: "United States",
      description:
        "Employees are expected to be available to work from one of our office hubs at least two days per week, or eight days per month.",
    }),
    "United States",
  );
  assert.equal(cardPlaceLabel({ location: "United States, Remote" }), "United States");
  assert.equal(cardPlaceLabel({ location: "Remote · USA" }), "United States");
  assert.equal(cardPlaceLabel({ location: "USA · Remote" }), "United States");
  assert.equal(cardPlaceLabel({ location: "Remote - US" }), "United States");
  assert.equal(cardPlaceLabel({ location: "London, UK" }), "London, United Kingdom");
  assert.equal(cardPlaceLabel({ location: "Texas, United States" }), "Texas, United States");
  assert.equal(cardPlaceLabel({ location: "United States, Texas" }), "Texas, United States");
  assert.equal(cardPlaceLabel({ location: "Office - San Diego, CA" }), "San Diego, United States");
  assert.equal(cardPlaceLabel({ location: "Austin, TX" }), "Austin, United States");
  assert.equal(cardPlaceLabel({ location: "New York City, NY" }), "New York, United States");
  assert.equal(
    cardPlaceLabel({ location: "New York City, NY; United States - Remote" }),
    "New York, United States",
  );
  assert.equal(cardPlaceLabel({ location: "Seattle, WA" }), "Seattle, United States");
  assert.equal(cardPlaceLabel({ location: "Remote - USA or Canada" }), "United States or Canada");
  assert.equal(
    cardPlaceLabel({
      location: "Addison, TX (Hybrid); Bellevue, WA (Hybrid); Durham, NC (Hybrid); Reston, VA (Hybrid); Walnut Creek, CA (Hybrid)",
    }),
    "Addison, Bellevue, Durham, Reston, Walnut Creek, United States",
  );
  assert.equal(
    cardPlaceLabel({ location: "Erlanger, KY or Dania Beach, Florida" }),
    "Erlanger, Dania Beach, United States",
  );
  assert.equal(cardPlaceLabel({ location: "San Francisco HQ; Seattle Office" }), "San Francisco, Seattle, United States");
  assert.equal(
    cardPlaceLabel({ location: "United States; New Zealand; Australia; Canada; United Kingdom" }),
    "United States or New Zealand or Australia or Canada or United Kingdom",
  );
  assert.equal(cardPlaceLabel({ location: "United States · 46 allowed states" }), "United States · 46 allowed states");
  assert.equal(cardPlaceLabel({ location: "Mountain View, US", remotePolicy: "Hybrid" }), "Mountain View, United States");
  assert.equal(cardPlaceLabel({ location: "Orange County, United States", remotePolicy: "Remote" }), "Orange County, United States");
  assert.equal(
    cardPlaceLabel({
      location: "USA",
      remotePolicy: "Remote",
      description:
        "Juniper Square is not accepting applications for this opportunity from candidates based in Washington, California or New York at this time.",
    }),
    "United States · excluding Washington, California, New York",
  );
  assert.equal(
    cardPlaceLabel({
      location: "Remote, Canada",
      remotePolicy: "Remote",
      description: "Applicants must be based in British Columbia, Alberta, Saskatchewan, Manitoba, or Ontario.",
    }),
    "Canada · British Columbia, Alberta, Saskatchewan, Manitoba, Ontario",
  );
  assert.equal(
    cardPlaceLabel({
      location: "United States · excluding Washington, California, New York",
      remotePolicy: "Remote",
    }),
    "United States · excluding Washington, California, New York",
  );
  assert.equal(
    cardPlaceLabel({
      location: "Remote, Canada",
      remotePolicy: "Remote",
      description:
        "This role is open to candidates located in Canada, excluding Quebec. Applicants must be based in British Columbia, Alberta, Saskatchewan, Manitoba, or Ontario.",
    }),
    "Canada · British Columbia, Alberta, Saskatchewan, Manitoba, Ontario",
  );
  assert.equal(
    cardPlaceLabel({
      location: "Canada · British Columbia, Alberta, Saskatchewan, Manitoba, Ontario",
      remotePolicy: "Remote",
    }),
    "Canada · British Columbia, Alberta, Saskatchewan, Manitoba, Ontario",
  );
  assert.equal(
    shownWorkMode({
      location: "Toronto, ON, Canada",
      remotePolicy: "Remote",
      description:
        "This is a remote-first role, meaning you can primarily work from home, but should expect to join us in the office (Located in the GTA) occasionally for high impact meetings and team events.",
    }),
    "Hybrid",
  );
  assert.equal(
    workModeDecision({
      location: "San Francisco Office",
      description: "This is an on-site role based in our San Francisco Office 5 days a week.",
    }).mode,
    "Onsite",
  );
  assert.equal(
    inferWorkMode({
      location: "Denver, Colorado, United States",
      description:
        "Individuals are expected to work from the office 3+ days a week. In-office perks are provided, such as lunch five times a week.",
    }),
    "Onsite",
  );
  assert.equal(shownWorkMode({ location: "Austin", remotePolicy: "Remote" }), "Remote");
  assert.equal(shownWorkMode({ location: "United States, Remote" }), "Remote");
  assert.equal(shownWorkMode({ location: "Texas, United States" }), "");
  assert.equal(shownWorkMode({ location: "Singapore", title: "On-site operations manager" }), "Onsite");
  assert.equal(shownWorkMode({ remotePolicy: "Hybrid", location: "Paris" }), "Hybrid");
  assert.equal(inferWorkMode({ location: "Austin", description: "This role is on site." }), "Onsite");
  assert.equal(inferWorkMode({ location: "NYC", description: "Our collections studies rely on site staff." }), "");
  assert.equal(
    inferWorkMode({
      location: "Atlanta",
      description: "Location: Remote-friendly with preference for candidates in major tech hubs.",
    }),
    "",
  );
  assert.equal(inferWorkMode({ location: "Atlanta", description: "Location: Remote." }), "Remote");
  assert.equal(inferWorkMode({ location: "Remote-friendly" }), "");
  assert.equal(inferWorkMode({ location: "Remote-first" }), "Remote");
  assert.equal(
    inferWorkMode({
      location: "Distributed",
      description: "Location: Remote, Austin or San Francisco.",
    }),
    "",
  );
  assert.equal(inferWorkMode({ location: "Austin", description: "This role is office-based." }), "Onsite");
  assert.equal(inferWorkMode({ location: "Austin", description: "The team is in the office 3 days in office." }), "Hybrid");
  assert.equal(inferWorkMode({ location: "Austin", description: "Expect 2 days working from home." }), "Hybrid");
  assert.equal(inferWorkMode({ location: "Austin", description: "This is a remote-first role." }), "Remote");
  assert.equal(inferWorkMode({ location: "United States", description: "This is a fully remote role." }), "Remote");
  assert.equal(inferWorkMode({ location: "Denver", description: "Work from home." }), "Remote");
  assert.equal(inferWorkMode({ location: "Berlin", description: "We are a distributed team." }), "Remote");
  assert.equal(inferWorkMode({ title: "Director (Hybrid)", location: "Sunnyvale, CA" }), "Hybrid");
  assert.deepEqual(
    workModeDecision({ remotePolicy: "Hybrid", location: "San Francisco", description: "This role is fully remote." }),
    { mode: "", conflict: true },
  );
  assert.deepEqual(
    workModeDecision({ remotePolicy: "Onsite", location: "Denver", description: "This role is fully remote." }),
    { mode: "", conflict: true },
  );
});
