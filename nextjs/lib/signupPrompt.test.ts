import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { emptyCompassAnswers } from "./compass";
import {
  compassNeighborSkipping,
  compassStepIsPrefillSkipped,
  signupPromptEntry,
  signupPromptFromPath,
  signupPromptSkip,
  signupPromptWithFilters,
} from "./signupPrompt";

test("each entry page keeps one modal and changes only the copy", () => {
  assert.equal(signupPromptEntry({ source: "home" }).title, "Personalized job offers");
  assert.equal(signupPromptEntry({ source: "company" }).title, "Similar jobs and companies");
  assert.equal(signupPromptEntry({ source: "job" }).title, "Create an account to keep this role");
  assert.equal(signupPromptEntry({ source: "salary" }).title, "Jobs that match this pay");
  assert.equal(signupPromptEntry({ source: "seo" }).title, "Jobs that match this page");
  assert.equal(signupPromptEntry({ source: "jobs" }).title, "Jobs that match these filters");
  const modal = fs.readFileSync(new URL("../components/HomeCardModal.tsx", import.meta.url), "utf8");
  assert.match(modal, /HOME_CARD_COMPASS_HREF/);
  assert.match(modal, /applySignupPromptPrefill/);
  assert.match(modal, /signup_modal_view/);
  assert.match(modal, /signup_started/);
  assert.match(modal, /signup_modal/);
  assert.match(modal, /viewed\.current/);
  assert.equal(modal.includes("15000"), false);
  assert.equal(modal.includes("15_000"), false);
  const layout = fs.readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /SignupPromptProvider/);
});

test("Remote US RevOps and salary pages prefill category, country, and pay", () => {
  const seo = signupPromptFromPath("/remote-united-states-revenue-operations-jobs");
  assert.equal(seo?.source, "seo");
  assert.equal(seo?.category, "revops");
  assert.equal(seo?.location, "United States");
  assert.equal(seo?.workMode, "Remote");
  const salary = signupPromptFromPath("/salary-insights/united-states/revenue-operations-manager");
  assert.equal(salary?.source, "salary");
  assert.equal(salary?.location, "United States");
  const job = signupPromptFromPath("/jobs/revenue-operations-manager--abc");
  assert.equal(job?.source, "job");
  assert.equal(job?.returnTo, "/jobs/revenue-operations-manager--abc");
  assert.equal(signupPromptFromPath("/jobs")?.source, "jobs");
  assert.equal(signupPromptFromPath("/companies/acme")?.source, "company");
});

test("known category and country skip those Compass questions", () => {
  const entry = signupPromptWithFilters(signupPromptEntry({ source: "jobs" }), {
    category: "revops",
    location: "United States",
    workMode: "Remote",
    salaryMin: 120000,
  });
  const skip = signupPromptSkip(entry);
  assert.equal(skip.role, true);
  assert.equal(skip.location, true);
  assert.equal(skip.work, true);
  assert.equal(skip.salary, true);
  const answers = {
    ...emptyCompassAnswers(),
    work: ["remote" as const],
    salaryMin: 120000 as const,
    locations: ["United States"],
    roles: ["revops" as const],
  };
  assert.equal(compassStepIsPrefillSkipped("location", answers, skip), true);
  assert.equal(compassStepIsPrefillSkipped("role", answers, skip), true);
  assert.equal(compassNeighborSkipping("pay", 1, answers, skip)?.id, "ready");
  const unknown = signupPromptSkip(signupPromptEntry({ source: "home" }));
  assert.equal(unknown.role, false);
  assert.equal(unknown.location, false);
});
