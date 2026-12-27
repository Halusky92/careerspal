import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const HULL = "M22 3.6C11 3.6-2 7.2-20 6.8L-12 0-20-6.8C-2-7.2 11-3.6 22-3.6Z";
const SAIL = "M-3 -2 L-3 -24 L14 -2.4 Z";

test("the alerts corner boat is the homepage boat and the flag follows the sheet", () => {
  const home = fs.readFileSync(new URL("../components/HeroMapBoat.tsx", import.meta.url), "utf8");
  const boat = fs.readFileSync(new URL("../components/FloatingBoat.tsx", import.meta.url), "utf8");
  const alerts = fs.readFileSync(new URL("../app/alerts/AlertsClient.tsx", import.meta.url), "utf8");
  const page = fs.readFileSync(new URL("../app/alerts/page.tsx", import.meta.url), "utf8");
  const corner = fs.readFileSync(new URL("../components/AlertsSheet.tsx", import.meta.url), "utf8");
  const css = fs.readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

  assert.equal(home.includes(HULL), true);
  assert.equal(home.includes(SAIL), true);
  assert.equal(boat.includes(HULL), true);
  assert.equal(boat.includes(SAIL), true);
  assert.match(boat, /fill="#0D9488" stroke="#083344"/);
  assert.match(boat, /fill="#99f6e4"/);
  assert.match(corner, /label=\{sheet === "companies" \? "COMPANIES" : "JOBS"\}/);
  assert.match(corner, /className="cp-alerts-boat"/);
  assert.match(page, /relative bg-\[#282241\]/);
  assert.match(page, /relative mx-auto flex w-full max-w-\[560px\]/);
  assert.equal(page.includes("AlertsCornerBoat"), false);
  assert.match(boat, /fontSize="13"/);
  assert.match(boat, /scale\(0\.9155\)/);
  assert.match(alerts, /alertsSheet\?\.setSheet\(sheet\)/);
  assert.match(alerts, /shrink-0 pb-5 pt-6 text-center text-white/);
  assert.match(css, /@keyframes cp-boat-float/);
  assert.match(css, /\.cp-alerts-boat \{[\s\S]*?position:\s*absolute/);
  assert.match(
    css,
    /@media \(prefers-reduced-motion: reduce\) \{\s*\.cp-floating-boat-craft,\s*\.cp-floating-boat-wave,\s*\.cp-floating-boat-label \{\s*animation:\s*none;/,
  );
});
