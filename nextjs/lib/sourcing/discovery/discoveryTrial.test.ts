import assert from "node:assert/strict";
import test from "node:test";
import { DAILY_SEARCH_CAP, MONTHLY_SEARCH_CAP } from "./jobfirst";
import { discoveryTrialActive, planDiscoveryTrial, SAME_DAY_PUBLISH_CAP, splitTrialQuery, TRIAL_DAILY_SEARCHES } from "./discoveryTrial";

test("the daily plan keeps the United States in the majority and stays inside both caps", () => {
  assert.equal(DAILY_SEARCH_CAP, 30);
  assert.equal(SAME_DAY_PUBLISH_CAP, 12);
  assert.equal(MONTHLY_SEARCH_CAP, 900);
  assert.ok(TRIAL_DAILY_SEARCHES <= DAILY_SEARCH_CAP);
  assert.ok(TRIAL_DAILY_SEARCHES * 31 <= MONTHLY_SEARCH_CAP);
  const first = planDiscoveryTrial(new Date("2026-12-01T00:05:00.000Z"));
  const next = planDiscoveryTrial(new Date("2026-12-02T00:05:00.000Z"));
  assert.equal(first.length, TRIAL_DAILY_SEARCHES);
  assert.equal(new Set(first.map((group) => group.id)).size, TRIAL_DAILY_SEARCHES);
  assert.equal(first.filter((group) => group.id.endsWith("-ashby")).length, 6);
  assert.ok(first.slice(0, 6).every((group) => group.id.endsWith("-ashby")));
  const us = first.filter((group) => /\b(United States|USA)\b/.test(group.phrases[0]));
  const europe = first.filter((group) => group.id.endsWith("-europe"));
  assert.equal(us.length, 23);
  assert.equal(europe.length, 4);
  assert.ok(us.length > first.length / 2);
  assert.equal(first.filter((group) => group.id.endsWith("-smartrecruiters")).length, 4);
  assert.equal(first.filter((group) => group.id.endsWith("-workable")).length, 3);
  assert.ok(first.slice(0, 6).every((group) => group.phrases[0].startsWith("ats:ashby ") && group.phrases[0].endsWith(" remote United States")));
  assert.ok(next[0].phrases[0].endsWith(" hybrid USA"));
  assert.notEqual(first[0].phrases[0], next[0].phrases[0]);
  assert.equal(discoveryTrialActive(new Date("2026-11-30T16:00:00.000Z")), false);
  assert.equal(discoveryTrialActive(new Date("2026-12-08T00:05:00.000Z")), true);
  assert.equal(discoveryTrialActive(new Date("2026-12-31T00:05:00.000Z")), true);
});

test("RevOps rotates the requested synonyms and each search stays on one ATS", () => {
  const seen = new Set<string>();
  for (let offset = 0; offset < 7; offset += 1) {
    const when = new Date(Date.UTC(2026, 11, 1 + offset, 0, 5));
    const planned = planDiscoveryTrial(when);
    assert.equal(new Set(planned.map((group) => group.id)).size, planned.length);
    const revops = planned.find((group) => group.id === "revops-ashby");
    const phrase = revops?.phrases[0] || "";
    seen.add(phrase.replace(/^ats:ashby /, "").replace(/ (remote|hybrid)( .*)?$/, ""));
    for (const group of planned) {
      const split = splitTrialQuery(group.phrases[0]);
      assert.equal(split.domains.length > 0, true);
      assert.equal(/^ats:/.test(split.query), false);
      if (group.id.endsWith("-ashby")) assert.deepEqual(split.domains, ["jobs.ashbyhq.com"]);
      if (group.id.endsWith("-lever") || group.id.endsWith("-lever-europe")) assert.deepEqual(split.domains, ["jobs.lever.co"]);
      if (group.id.endsWith("-smartrecruiters")) assert.deepEqual(split.domains, ["jobs.smartrecruiters.com"]);
      if (group.id.endsWith("-workable")) assert.deepEqual(split.domains, ["apply.workable.com"]);
    }
  }
  assert.deepEqual([...seen].sort(), ["Deal Desk", "GTM Operations", "RevOps", "Revenue Operations", "Sales Operations"]);
  assert.equal([...seen].some((name) => name === "Revenue Systems" || name === "GTM Systems"), false);
});
