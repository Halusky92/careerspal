import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  boardPremiumReturnUrls,
  premiumEntitledNow,
  safePremiumCancelPath,
  rememberWelcomeSession,
  rememberedWelcomeSession,
  welcomeCheckoutState,
  welcomeSessionId,
  welcomeUrlWithoutSecrets,
} from "./welcomeCheckout";

const viewer = "profile-1";

test("a celebration requires this account, a paid board checkout, and an active entitlement", () => {
  assert.deepEqual(
    welcomeCheckoutState({
      sessionProfileId: viewer,
      viewerId: viewer,
      purpose: "board_access",
      paid: true,
      entitled: true,
      returnJobId: "job_1",
    }),
    { state: "ready", returnJobId: "job_1" },
  );
  assert.deepEqual(
    welcomeCheckoutState({
      sessionProfileId: viewer,
      viewerId: viewer,
      purpose: "board_access",
      paid: true,
      entitled: false,
      returnJobId: "",
    }),
    { state: "pending" },
  );
  assert.deepEqual(
    welcomeCheckoutState({
      sessionProfileId: viewer,
      viewerId: viewer,
      purpose: "board_access",
      paid: false,
      entitled: false,
      returnJobId: "",
    }),
    { state: "unpaid" },
  );
  assert.deepEqual(
    welcomeCheckoutState({
      sessionProfileId: viewer,
      viewerId: viewer,
      purpose: "board_access",
      paid: false,
      processing: true,
      entitled: false,
      returnJobId: "",
    }),
    { state: "pending" },
  );
  assert.equal(
    welcomeCheckoutState({
      sessionProfileId: "other",
      viewerId: viewer,
      purpose: "board_access",
      paid: true,
      entitled: true,
      returnJobId: "job_1",
    }).state,
    "foreign",
  );
  assert.equal(
    welcomeCheckoutState({
      sessionProfileId: viewer,
      viewerId: viewer,
      purpose: "listing",
      paid: true,
      entitled: true,
      returnJobId: "",
    }).state,
    "missing",
  );
  const invalidJob = welcomeCheckoutState({
    sessionProfileId: viewer,
    viewerId: viewer,
    purpose: "board_access",
    paid: true,
    entitled: true,
    returnJobId: "not a job",
  });
  assert.equal(invalidJob.state, "ready");
  if (invalidJob.state === "ready") assert.equal(invalidJob.returnJobId, "");
});

test("entitlement is the paid period, not an admin role", () => {
  const now = Date.parse("2026-12-16T12:00:00.000Z");
  assert.equal(premiumEntitledNow({ premiumUntil: "2026-12-20T00:00:00.000Z" }, now), true);
  assert.equal(premiumEntitledNow({ premiumUntil: "2026-12-01T00:00:00.000Z" }, now), false);
  assert.equal(premiumEntitledNow({ subscriptionStatus: "active" }, now), true);
  assert.equal(premiumEntitledNow({ subscriptionStatus: "canceled" }, now), false);
});

test("Stripe success opens the celebration and cancel returns to the plan", () => {
  const urls = boardPremiumReturnUrls("https://www.careerspal.com", {
    returnJobId: "job_1",
    cancelTo: "/onboard/premium",
  });
  assert.equal(urls.successUrl, "https://www.careerspal.com/onboard/welcome?session_id={CHECKOUT_SESSION_ID}&job=job_1");
  assert.equal(urls.cancelUrl, "https://www.careerspal.com/onboard/premium");
  assert.equal(urls.successUrl.includes("/jobs"), false);
  assert.equal(urls.successUrl.includes("/checkout/success"), false);
  assert.equal(safePremiumCancelPath("https://evil.example/upgrade"), "/upgrade");
  assert.equal(safePremiumCancelPath("//evil.example"), "/upgrade");
  assert.equal(safePremiumCancelPath("/upgrade?jobId=job_1"), "/upgrade?jobId=job_1");
  assert.equal(safePremiumCancelPath("/upgrade?jobId=job_1&feature=apply"), "/upgrade?jobId=job_1&feature=apply");
  assert.equal(safePremiumCancelPath("/upgrade?feature=alerts"), "/upgrade?feature=alerts");
  const route = readFileSync(new URL("../app/api/stripe/checkout/route.ts", import.meta.url), "utf8");
  const board = route.slice(route.indexOf('body.purpose === "board_access"'), route.indexOf("if (!body?.jobId)"));
  assert.match(board, /boardPremiumReturnUrls/);
  assert.equal(board.includes("/checkout/success"), false);
  assert.equal(board.includes("/jobs?jobId="), false);
  const welcome = readFileSync(new URL("../app/api/stripe/welcome/route.ts", import.meta.url), "utf8");
  assert.equal(welcome.includes("applyBoardSubscription"), false);
  assert.equal(welcome.includes("console."), false);
  assert.equal(welcome.includes('session.status === "complete"'), false);
  assert.match(welcome, /boardCheckoutWelcomePayment/);
});

test("fireworks rise from the boat and stop when the screen closes", () => {
  const source = readFileSync(new URL("../components/compass/WelcomeFireworks.tsx", import.meta.url), "utf8");
  assert.match(source, /420/);
  assert.match(source, /#42ffe1/);
  assert.match(source, /cancelAnimationFrame/);
  assert.match(source, /prefers-reduced-motion/);
  assert.equal(source.includes("Audio"), false);
});

test("the celebration URL drops auth secrets", () => {
  assert.equal(
    welcomeUrlWithoutSecrets("https://www.careerspal.com/onboard/welcome?session_id=cs_test_1&access_token=secret#access_token=secret"),
    "/onboard/welcome?session_id=cs_test_1",
  );
});

test("a paid Compass return stays on the fireworks page until Continue", () => {
  const screen = readFileSync(new URL("../components/compass/CompassScreen.tsx", import.meta.url), "utf8");
  const welcome = screen.slice(screen.indexOf("function WelcomeStep"), screen.indexOf("function PremiumOffer"));
  assert.match(welcome, /data\.state === "ready"/);
  assert.match(welcome, /href=\{jobsHref\}/);
  assert.match(welcome, />\s*Continue\s*</);
  assert.equal(welcome.includes("View my matches"), false);
  assert.equal(welcome.includes("premiumFeatureReturnPath"), false);
  assert.equal(welcome.includes("/onboard/matches"), false);
  assert.equal(welcome.includes("router.replace(next)"), false);
  assert.match(welcome, /welcomeSessionId/);
  assert.match(welcome, /rememberWelcomeSession/);
  assert.match(welcome, /if \(paid\)/);
  assert.equal(screen.includes("router.replace(jobsHref)"), false);
  const urls = boardPremiumReturnUrls("https://www.careerspal.com", { cancelTo: "/onboard/premium?feature=matching" });
  assert.equal(urls.successUrl, "https://www.careerspal.com/onboard/welcome?session_id={CHECKOUT_SESSION_ID}");
  assert.equal(urls.cancelUrl, "https://www.careerspal.com/onboard/premium?feature=matching");
});

test("a paid welcome return can recover the checkout session after the query is dropped", () => {
  const store = new Map<string, string>();
  const previous = globalThis.sessionStorage;
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    },
  });
  try {
    rememberWelcomeSession("cs_test_compass_return");
    assert.equal(rememberedWelcomeSession(), "cs_test_compass_return");
    assert.equal(welcomeSessionId(""), "cs_test_compass_return");
    assert.equal(welcomeSessionId("?session_id=cs_live_1"), "cs_live_1");
    rememberWelcomeSession("not-a-session");
    assert.equal(rememberedWelcomeSession(), "cs_test_compass_return");
  } finally {
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: previous });
  }
});
