import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { HERO_COMPANY_FACES } from "./heroCompanies";
import { heroCompanyLine } from "./heroProof";

const PINNED = [
  { name: "Microsoft", slug: "microsoft", logo: "/hero-companies/microsoft.png" },
  { name: "Stripe", slug: "stripe", logo: "/hero-companies/stripe.png" },
  { name: "Airbnb", slug: "airbnb", logo: "/hero-companies/airbnb.png" },
  { name: "DoorDash USA", slug: "doordash-usa", logo: "/hero-companies/doordash-usa.png" },
  { name: "Dropbox", slug: "dropbox", logo: "/hero-companies/dropbox.png" },
  { name: "GitLab", slug: "gitlab", logo: "/hero-companies/gitlab.png" },
];

test("the hero count stays at the real number until 300 companies", () => {
  assert.equal(heroCompanyLine(0), null);
  assert.equal(heroCompanyLine(1), "1 company");
  assert.equal(heroCompanyLine(299), "299 companies");
  assert.equal(heroCompanyLine(300), "300+ companies");
  assert.equal(heroCompanyLine(318), "300+ companies");
  assert.equal(heroCompanyLine(300)?.includes("verified"), false);
  assert.equal(heroCompanyLine(529)?.includes("verified"), false);
});

test("the hero logos are six pinned files in a fixed order", () => {
  assert.deepEqual(HERO_COMPANY_FACES, PINNED);
  for (const face of HERO_COMPANY_FACES) {
    const bytes = fs.readFileSync(new URL(`../public${face.logo}`, import.meta.url));
    assert.equal(bytes[0], 0x89);
    assert.equal(bytes[1], 0x50);
    assert.equal(bytes[2], 0x4e);
    assert.equal(bytes[3], 0x47);
    assert.ok(bytes.length > 500);
  }

  const hero = fs.readFileSync(new URL("../components/Hero.tsx", import.meta.url), "utf8");
  const sticker = fs.readFileSync(new URL("../components/HeroCompanyProof.tsx", import.meta.url), "utf8");
  const page = fs.readFileSync(new URL("../app/(home)/page.tsx", import.meta.url), "utf8");
  const homeHero = fs.readFileSync(new URL("../components/HomeHero.tsx", import.meta.url), "utf8");
  const proof = fs.readFileSync(new URL("./heroProof.ts", import.meta.url), "utf8");
  assert.match(sticker, /HERO_COMPANY_FACES\.map/);
  assert.match(hero, /<HeroCompanyProof/);
  assert.equal(hero.includes("lockedHeroFaces"), false);
  assert.equal(sticker.includes("lockedHeroFaces"), false);
  assert.equal(hero.includes("onError"), false);
  assert.equal(sticker.includes("onError"), false);
  assert.equal(hero.includes("fetch("), false);
  assert.equal(sticker.includes("fetch("), false);
  assert.equal(page.includes("heroFaces"), false);
  assert.equal(page.includes("faces="), false);
  assert.equal(homeHero.includes("faces"), false);
  assert.equal(proof.includes("heroFaces"), false);
  assert.equal(proof.includes("fetch("), false);
  assert.equal(proof.includes("unstable_cache"), false);
});

test("the hero puts logos under the button, then the chips", () => {
  const hero = fs.readFileSync(new URL("../components/Hero.tsx", import.meta.url), "utf8");
  const button = hero.indexOf("Find my next role");
  const faces = hero.indexOf("<HeroCompanyProof");
  const reviewed = hero.indexOf("Reviewed before publish");
  const junk = hero.indexOf("No scams, no junk");
  assert.ok(button > 0 && faces > button && reviewed > faces && junk > reviewed);
  assert.equal(hero.includes("Verified jobs only"), false);
  assert.equal(hero.includes("Loved by"), false);
  assert.equal(hero.includes("sm:grid-cols"), false);
  assert.equal(/\bstar\b/i.test(hero), false);
});

test("pricing copies the homepage sticker above the cards", () => {
  const page = fs.readFileSync(new URL("../app/pricing/page.tsx", import.meta.url), "utf8");
  const pricing = fs.readFileSync(new URL("../components/Pricing.tsx", import.meta.url), "utf8");
  const sticker = fs.readFileSync(new URL("../components/HeroCompanyProof.tsx", import.meta.url), "utf8");
  assert.equal(page.includes("loadHomeBoardSnapshot"), false);
  assert.equal(page.includes("header?.companies"), false);
  assert.equal(pricing.includes("loadHomeBoardSnapshot"), false);
  assert.match(pricing, /line="300\+ companies"/);
  assert.equal(pricing.includes("verified companies"), false);
  assert.equal(pricing.includes("300+ verified"), false);
  assert.match(sticker, /HERO_COMPANY_FACES\.map/);
  assert.match(sticker, /src=\{face\.logo\}/);
  const proof = pricing.indexOf("<HeroCompanyProof");
  const cards = pricing.indexOf("cp-plan-free");
  assert.ok(proof > 0 && cards > proof);
});

test("homepage marketing copy does not claim verified jobs or verified companies", () => {
  const files = [
    "../components/Hero.tsx",
    "../components/Pricing.tsx",
    "../components/HeroCompanyProof.tsx",
    "./heroProof.ts",
  ];
  for (const file of files) {
    const source = fs.readFileSync(new URL(file, import.meta.url), "utf8");
    assert.equal(source.includes("Verified jobs only"), false, file);
    assert.equal(source.includes("verified companies"), false, file);
    assert.equal(source.includes("300+ verified"), false, file);
  }
  for (const count of [1, 2, 299, 300, 318, 529]) {
    const line = heroCompanyLine(count);
    assert.ok(line);
    assert.equal(/verified/i.test(line), false, line);
  }
});

test("the Verified badge stays gated on company.verified", () => {
  const companyPage = fs.readFileSync(new URL("../app/companies/[slug]/page.tsx", import.meta.url), "utf8");
  const jobPage = fs.readFileSync(new URL("../app/jobs/[slug]/page.tsx", import.meta.url), "utf8");
  const jobCard = fs.readFileSync(new URL("../components/JobCard.tsx", import.meta.url), "utf8");
  assert.match(companyPage, /const showVerified = Boolean\(company\.verified\)/);
  assert.match(companyPage, /\{showVerified \? \(/);
  assert.match(jobPage, /\{job\.companyVerified \? \(/);
  assert.match(jobCard, /\{job\.companyVerified && \(/);
});
