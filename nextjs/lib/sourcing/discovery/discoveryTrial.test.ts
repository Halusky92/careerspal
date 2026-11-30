import assert from "node:assert/strict";
import test from "node:test";
import { DAILY_SEARCH_CAP, MONTHLY_SEARCH_CAP } from "./jobfirst";
import { discoveryTrialActive, planDiscoveryTrial, splitTrialQuery, TRIAL_DAILY_SEARCHES } from "./discoveryTrial";

const country = (phrase: string) => {
  if (/\b(United States|USA)\b/.test(phrase)) return "us";
  if (/\b(Canada|United Kingdom)\b/.test(phrase)) return "other";
  return "none";
};

test("the seven-day plan is 18 ATS searches with the geo split", () => {
  assert.equal(DAILY_SEARCH_CAP, 30);
  assert.equal(MONTHLY_SEARCH_CAP, 900);
  const first = planDiscoveryTrial(new Date("2026-12-01T00:05:00.000Z"));
  const next = planDiscoveryTrial(new Date("2026-12-02T00:05:00.000Z"));
  assert.equal(first.length, TRIAL_DAILY_SEARCHES);
  assert.equal(new Set(first.map((group) => group.id)).size, 18);
  assert.equal(first.filter((group) => group.id.endsWith("-ashby")).length, 6);
  assert.ok(first.slice(0, 6).every((group) => group.id.endsWith("-ashby")));
  const phrases = first.map((group) => group.phrases[0]);
  assert.equal(phrases.filter((phrase) => country(phrase) === "us").length, 9);
  assert.equal(phrases.filter((phrase) => country(phrase) === "none").length, 6);
  assert.equal(phrases.filter((phrase) => country(phrase) === "other").length, 3);
  assert.ok(phrases.slice(0, 6).every((phrase) => phrase.startsWith("ats:ashby ") && phrase.endsWith(" remote")));
  assert.ok(next[0].phrases[0].endsWith(" hybrid"));
  assert.notEqual(first[0].phrases[0], next[0].phrases[0]);
  assert.equal(discoveryTrialActive(new Date("2026-11-30T16:00:00.000Z")), false);
  assert.equal(discoveryTrialActive(new Date("2026-12-08T00:05:00.000Z")), true);
  assert.equal(discoveryTrialActive(new Date("2026-12-31T00:05:00.000Z")), true);
});

test("RevOps rotates the requested synonyms and each search stays on one ATS", () => {
  const seen = new Set<string>();
  for (let offset = 0; offset < 7; offset += 1) {
    const when = new Date(Date.UTC(2026, 11, 1 + offset, 0, 5));
    const revops = planDiscoveryTrial(when).find((group) => group.id === "revops-ashby");
    const phrase = revops?.phrases[0] || "";
    seen.add(phrase.replace(/^ats:ashby /, "").replace(/ (remote|hybrid)$/, ""));
    for (const group of planDiscoveryTrial(when)) {
      const split = splitTrialQuery(group.phrases[0]);
      assert.equal(split.domains.length > 0, true);
      assert.equal(/^ats:/.test(split.query), false);
      if (group.id.endsWith("-ashby")) assert.deepEqual(split.domains, ["jobs.ashbyhq.com"]);
      if (group.id.endsWith("-lever")) assert.deepEqual(split.domains, ["jobs.lever.co"]);
    }
  }
  assert.deepEqual([...seen].sort(), ["Deal Desk", "GTM Operations", "RevOps", "Revenue Operations", "Sales Operations"]);
  assert.equal([...seen].some((name) => name === "Revenue Systems" || name === "GTM Systems"), false);
});
