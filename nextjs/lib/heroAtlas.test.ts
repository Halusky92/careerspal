import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const atlas = fs.readFileSync(new URL("../components/HeroAtlas.tsx", import.meta.url), "utf8");
const hero = fs.readFileSync(new URL("../components/Hero.tsx", import.meta.url), "utf8");

test("the homepage map keeps the original city marks and adds more in the USA and Canada", () => {
  for (const mark of [
    '{ name: "San Francisco", x: 159.9, y: 145.1, region: "usa" }',
    '{ name: "New York", x: 294.4, y: 136.9, region: "usa" }',
    '{ name: "Toronto", x: 279.5, y: 128.8, region: "canada" }',
    '{ name: "London", x: 499.6, y: 106.9, region: "other" }',
    '{ name: "Berlin", x: 537.2, y: 104.1, region: "other" }',
    '{ name: "Singapore", x: 788.4, y: 246.3, region: "other" }',
    '{ name: "Sydney", x: 920, y: 344.1, region: "other" }',
    '{ name: "Spain", x: 476.5, y: 129.4, region: "other" }',
    '{ name: "France", x: 496.7, y: 121.7, region: "other" }',
    '{ name: "Norway", x: 514.7, y: 82.1, region: "other" }',
    '{ name: "India", x: 702.7, y: 197.2, region: "other" }',
    '{ name: "Japan", x: 889.1, y: 150.9, region: "other" }',
  ]) {
    assert.equal(atlas.includes(mark), true, mark);
  }
  const regions = [...atlas.matchAll(/region: "(usa|canada|other)"/g)].map((match) => match[1]);
  const northAmerica = regions.filter((region) => region !== "other").length;
  const elsewhere = regions.filter((region) => region === "other").length;
  assert.ok(northAmerica > elsewhere * 2, `${northAmerica} north america vs ${elsewhere} elsewhere`);
  assert.ok(northAmerica >= 20);
});

test("every map dot is a link to jobs in that city", () => {
  assert.match(atlas, /href=\{`\/jobs\?location=\$\{encodeURIComponent\(city\.name\)\}`\}/);
  assert.match(atlas, /aria-label=\{`\$\{city\.name\} jobs`\}/);
  assert.match(atlas, /className="pointer-events-auto"/);
  assert.match(atlas, /r="3\.2" className="cp-city-pulse"/);
  assert.match(atlas, /<HeroMapBoat \/>/);
  const boat = fs.readFileSync(new URL("../components/HeroMapBoat.tsx", import.meta.url), "utf8");
  assert.match(boat, /transform="translate\(956 160\)"/);
  assert.equal(boat.includes("pointermove"), false);
  assert.match(boat, /Math\.sin\(t \* Math\.PI\) \* 16/);
  assert.match(hero, /data-hero-copy/);
  assert.match(hero, /pointer-events-auto max-w-xl/);
  assert.equal(atlas.includes("aria-hidden={true}") || atlas.includes('aria-hidden="true"'), true);
  const heroMap = hero.slice(hero.indexOf("cp-hero-map") - 180, hero.indexOf("<HeroAtlas />") + 20);
  assert.equal(heroMap.includes("pointer-events-none"), true);
  assert.equal(hero.includes("Find your next Ops role"), true);
  assert.equal(hero.includes("Find my next role"), true);
  assert.equal(hero.includes("Reviewed before publish"), true);
  assert.equal(hero.includes("Verified jobs only"), false);
});
