import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { heroCompanyLine, heroFaces } from "./heroProof";
import type { HiringEmployer } from "./companyBoard";

test("the hero count stays at the real number until 300 companies", () => {
  assert.equal(heroCompanyLine(0), null);
  assert.equal(heroCompanyLine(1), "1 company");
  assert.equal(heroCompanyLine(299), "299 companies");
  assert.equal(heroCompanyLine(300), "300+ verified companies");
  assert.equal(heroCompanyLine(318), "300+ verified companies");
});

test("the hero logos are a fixed set and do not follow a later employer list", () => {
  const employer = (slug: string, logo: string): HiringEmployer => ({
    name: slug,
    slug,
    logo,
    website: "",
    roles: 1,
  });
  const first = heroFaces([
    employer("acme", "https://acme.example/logo.png"),
    employer("beta", "https://beta.example/favicon.ico"),
    employer("coco", "https://cdn.example/coco.png"),
  ]);
  assert.deepEqual(first.map((face) => face.slug), ["acme", "coco"]);
  const hero = fs.readFileSync(new URL("../components/Hero.tsx", import.meta.url), "utf8");
  const page = fs.readFileSync(new URL("../app/(home)/page.tsx", import.meta.url), "utf8");
  assert.match(page, /heroFaces\(employers\)/);
  assert.match(hero, /lockedHeroFaces === null && faces\.length > 0\) lockedHeroFaces = faces/);
  assert.match(hero, /const shown = lockedHeroFaces \?\? faces/);
  assert.equal(hero.includes("employers.filter"), false);
  assert.equal(hero.includes("setGone"), false);
  assert.equal(hero.includes("onLoad"), false);
  assert.equal(hero.includes("fetch("), false);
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
