import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  COMPASS_POPUP_ACTIVE_MS,
  COMPASS_POPUP_BUTTON,
  COMPASS_POPUP_COPY,
  COMPASS_POPUP_FACES,
  COMPASS_POPUP_TRUST,
  compassPopupCompletionPath,
  compassPopupMayShow,
  compassPopupPage,
  compassPopupScrollReached,
  compassPopupSeenRecently,
} from "./compassPopup";

test("the popup is limited to job and company detail pages", () => {
  assert.equal(compassPopupPage("/jobs/revenue-operations-manager--abc"), "job");
  assert.equal(compassPopupPage("/companies/acme"), "company");
  assert.equal(compassPopupPage("/jobs"), null);
  assert.equal(compassPopupPage("/companies"), null);
  assert.equal(compassPopupPage("/jobs/notion"), null);
  assert.equal(compassPopupPage("/onboard"), null);
  assert.equal(compassPopupPage("/"), null);
});

test("signed-in visitors and unfinished auth checks never see the popup", () => {
  const ready = {
    page: "job" as const,
    authLoading: false,
    signedIn: false,
    signupPromptOpen: false,
    seenRecently: false,
    activeMs: COMPASS_POPUP_ACTIVE_MS,
    scrolledEnough: false,
  };
  assert.equal(compassPopupMayShow(ready), true);
  assert.equal(compassPopupMayShow({ ...ready, authLoading: true }), false);
  assert.equal(compassPopupMayShow({ ...ready, signedIn: true }), false);
  assert.equal(compassPopupMayShow({ ...ready, signupPromptOpen: true }), false);
  assert.equal(compassPopupMayShow({ ...ready, seenRecently: true }), false);
  assert.equal(compassPopupMayShow({ ...ready, activeMs: COMPASS_POPUP_ACTIVE_MS - 1 }), false);
  assert.equal(compassPopupMayShow({ ...ready, activeMs: 0, scrolledEnough: true }), true);
});

test("the 24-hour limit is site-wide and 60 percent scroll ignores a short page", () => {
  const now = Date.parse("2026-12-30T08:00:00.000Z");
  assert.equal(compassPopupSeenRecently(now - 60_000, now), true);
  assert.equal(compassPopupSeenRecently(now - 24 * 60 * 60 * 1000, now), false);
  assert.equal(compassPopupSeenRecently(null, now), false);
  assert.equal(compassPopupScrollReached({ scrollY: 0, innerHeight: 900, scrollHeight: 900 }), false);
  assert.equal(compassPopupScrollReached({ scrollY: 540, innerHeight: 900, scrollHeight: 1800 }), true);
  assert.equal(compassPopupScrollReached({ scrollY: 500, innerHeight: 900, scrollHeight: 1800 }), false);
});

test("copy, faces, and tracking stay on the existing Compass assets", () => {
  assert.equal(COMPASS_POPUP_COPY.job.title, "Is this the right role for you?");
  assert.equal(COMPASS_POPUP_COPY.company.title, "Looking for more companies like this?");
  assert.equal(COMPASS_POPUP_BUTTON, "Find my matches");
  assert.equal(COMPASS_POPUP_TRUST, "Built for Operations professionals worldwide.");
  assert.deepEqual([...COMPASS_POPUP_FACES], [
    "/upgrade-faces/woman-glasses.jpg",
    "/upgrade-faces/woman.jpg",
    "/upgrade-faces/man.jpg",
    "/upgrade-faces/woman-blonde-glasses.jpg",
  ]);
  assert.equal(compassPopupCompletionPath("/onboard/account"), true);
  assert.equal(compassPopupCompletionPath("/onboard/matches"), true);
  assert.equal(compassPopupCompletionPath("/onboard/start"), false);
  const popup = fs.readFileSync(new URL("../components/CompassPopup.tsx", import.meta.url), "utf8");
  const host = fs.readFileSync(new URL("../components/CompassPopupHost.tsx", import.meta.url), "utf8");
  const layout = fs.readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.match(popup, /\/upgrade-faces\/woman-glasses\.jpg|COMPASS_POPUP_FACES/);
  assert.equal(popup.includes("22c55e"), false);
  assert.equal(popup.includes("Stars"), false);
  assert.match(popup, /#C4B5FD/);
  assert.match(popup, /#0F766E/);
  assert.match(popup, /lg:items-center lg:justify-center/);
  assert.match(popup, /lg:w-\[350px\]/);
  assert.match(popup, /lg:flex-col lg:items-center/);
  assert.equal(popup.includes("lg:bottom-4 lg:right-4"), false);
  assert.match(host, /compass_popup_view/);
  assert.match(host, /compass_popup_close/);
  assert.match(host, /compass_popup_click/);
  assert.match(host, /compass_popup_complete/);
  assert.match(host, /authLoading: loading/);
  assert.match(layout, /CompassPopupHost/);
  const modal = fs.readFileSync(new URL("../components/HomeCardModal.tsx", import.meta.url), "utf8");
  assert.equal(modal.includes("compass_popup"), false);
});
