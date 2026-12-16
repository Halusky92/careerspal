import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { heroCompanyLine, heroFaces, heroFacesThatLoad, looksLikeImage } from "./heroProof";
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
  assert.equal(page.includes("heroFacesThatLoad"), false);
  assert.match(hero, /lockedHeroFaces === null && faces\.length > 0\) lockedHeroFaces = faces/);
  assert.match(hero, /source\.filter\(\(face\) => !broken\.includes\(face\.slug\)\)/);
  assert.match(hero, /onError=\{\(\) => drop\(face\.slug\)\}/);
  assert.equal(hero.includes("employers.filter"), false);
  assert.equal(hero.includes("setGone"), false);
  assert.equal(hero.includes("onLoad"), false);
  assert.equal(hero.includes("fetch("), false);
});

test("a hero logo stays out when its file is missing", async () => {
  const employer = (slug: string, logo: string): HiringEmployer => ({
    name: slug,
    slug,
    logo,
    website: "",
    roles: 1,
  });
  const loads = async (url: string) => url.includes("coco") || url.includes("delta");
  const faces = await heroFacesThatLoad(
    [
      employer("acme", "https://acme.example/missing.png"),
      employer("beta", "https://beta.example/favicon.ico"),
      employer("coco", "https://cdn.example/coco.png"),
      employer("delta", "https://cdn.example/delta.png"),
    ],
    loads,
  );
  assert.deepEqual(
    faces.map((face) => face.slug),
    ["coco", "delta"],
  );
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(looksLikeImage(png, "application/octet-stream"), true);
  assert.equal(looksLikeImage(Uint8Array.from([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e, 0x00, 0x00]), "text/html"), false);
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
