import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { heroCompanyLine } from "./heroProof";

test("the hero count stays at the real number until 300 companies", () => {
  assert.equal(heroCompanyLine(0), null);
  assert.equal(heroCompanyLine(1), "1 company");
  assert.equal(heroCompanyLine(299), "299 companies");
  assert.equal(heroCompanyLine(300), "300+ verified companies");
  assert.equal(heroCompanyLine(318), "300+ verified companies");
});

test("the hero puts logos under the button, then the chips", () => {
  const hero = fs.readFileSync(new URL("../components/Hero.tsx", import.meta.url), "utf8");
  const button = hero.indexOf("Find my next role");
  const faces = hero.indexOf("<HeroFaces");
  const verified = hero.indexOf("Verified jobs only");
  const junk = hero.indexOf("No scams, no junk");
  assert.ok(button > 0 && faces > button && verified > faces && junk > verified);
  assert.equal(hero.includes("Loved by"), false);
  assert.equal(hero.includes("sm:grid-cols"), false);
  assert.equal(/\bstar\b/i.test(hero), false);
});
