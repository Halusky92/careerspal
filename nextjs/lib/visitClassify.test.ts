import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyTrafficAgent,
  classifyVisitSource,
  countryFromHeaders,
  isCountedHuman,
  visitorKeyFrom,
} from "./visitClassify";

const chrome =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

test("people, crawlers, and bots stay separate", () => {
  assert.equal(classifyTrafficAgent(chrome), "human");
  assert.equal(classifyTrafficAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), "crawler");
  assert.equal(classifyTrafficAgent("Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)"), "crawler");
  assert.equal(classifyTrafficAgent("curl/8.5.0"), "bot");
  assert.equal(classifyTrafficAgent(""), "bot");
  assert.equal(isCountedHuman(chrome), true);
  assert.equal(isCountedHuman("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), false);
});

test("visit source uses UTM first, then the referrer host", () => {
  assert.equal(classifyVisitSource({ utmSource: "google", referrer: "https://www.linkedin.com/" }), "google");
  assert.equal(classifyVisitSource({ utmSource: "linkedin" }), "linkedin");
  assert.equal(classifyVisitSource({ utmSource: "reddit" }), "reddit");
  assert.equal(classifyVisitSource({ utmSource: "bing" }), "bing");
  assert.equal(classifyVisitSource({ utmSource: "newsletter" }), "other");
  assert.equal(classifyVisitSource({ referrer: "https://www.google.com/search?q=ops" }), "google");
  assert.equal(classifyVisitSource({ referrer: "https://www.linkedin.com/feed/" }), "linkedin");
  assert.equal(classifyVisitSource({ referrer: "https://www.reddit.com/r/jobs/" }), "reddit");
  assert.equal(classifyVisitSource({ referrer: "https://www.bing.com/search?q=ops" }), "bing");
  assert.equal(classifyVisitSource({ referrer: "https://news.ycombinator.com/" }), "referral");
  assert.equal(classifyVisitSource({ referrer: "https://www.careerspal.com/jobs" }), "direct");
  assert.equal(classifyVisitSource({}), "direct");
});

test("visitor keys prefer the first-party session and do not use a user agent", () => {
  const a = visitorKeyFrom("session-aaa", "1.1.1.1");
  const again = visitorKeyFrom("session-aaa", "8.8.8.8");
  const other = visitorKeyFrom("session-bbb", "1.1.1.1");
  const ipOnly = visitorKeyFrom("", "1.1.1.1");
  assert.equal(a, again);
  assert.notEqual(a, other);
  assert.notEqual(a, ipOnly);
  assert.equal(visitorKeyFrom("", ""), "");
});

test("country comes from the hosting header", () => {
  const headers = new Headers({ "x-vercel-ip-country": "sk" });
  assert.equal(countryFromHeaders(headers), "SK");
  assert.equal(countryFromHeaders(new Headers()), "ZZ");
});
