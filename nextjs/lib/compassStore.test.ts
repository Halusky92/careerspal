import assert from "node:assert/strict";
import test from "node:test";
import { serializeCompassAnswers } from "./compass";
import {
  COMPASS_ANON_TTL_MS,
  COMPASS_ANSWERS_COOKIE,
  COMPASS_PROGRESS_COOKIE,
  COMPASS_PROGRESS_KEY,
  allowCompassIntro,
  applyCompassAccountState,
  compassOnboardResumePath,
  compassProgressExpired,
  consumeCompassIntroAllow,
  memoryCompassStore,
  parseCompassAccount,
  parseCompassProgress,
  readCompassAccountPayload,
  readCompassProgress,
  readStoredCompassAnswers,
  rememberCompassName,
  rememberCompassStep,
  setCompassStoreForTests,
  writeStoredCompassAnswers,
} from "./compassStore";
import { COMPASS_STORAGE_KEY } from "./compass";

function cookies() {
  const data = new Map<string, string>();
  return {
    data,
    read: (name: string) => data.get(name) || "",
    write: (name: string, value: string) => {
      data.set(name, value);
    },
    clear: (name: string) => {
      data.delete(name);
    },
  };
}

test("anonymous Compass progress expires after about 90 days", () => {
  const now = 1_800_000_000_000;
  assert.equal(compassProgressExpired(now, now + COMPASS_ANON_TTL_MS), false);
  assert.equal(compassProgressExpired(now, now + COMPASS_ANON_TTL_MS + 1), true);
  assert.equal(parseCompassProgress({ v: 1, step: "salary", savedAt: now }, now + COMPASS_ANON_TTL_MS + 1), null);
});

test("progress keeps the last step, name, completion, and Premium offer visit", () => {
  const store = memoryCompassStore();
  const jar = cookies();
  const session = memoryCompassStore();
  setCompassStoreForTests(store, jar, session);
  const now = 1_800_000_000_000;
  writeStoredCompassAnswers(serializeCompassAnswers({ work: ["remote"], salaryMin: 80000 }), now);
  rememberCompassStep("salary", now);
  rememberCompassName("Marek", now);
  const unfinished = readCompassProgress(now);
  assert.equal(unfinished?.step, "salary");
  assert.equal(unfinished?.complete, false);
  assert.equal(unfinished?.name, "Marek");
  rememberCompassStep("account", now);
  assert.equal(readCompassProgress(now)?.complete, true);
  rememberCompassStep("premium", now);
  const seen = readCompassProgress(now);
  assert.equal(seen?.complete, true);
  assert.equal(seen?.premiumSeen, true);
  rememberCompassStep("work", now);
  assert.equal(readCompassProgress(now)?.complete, false);
  assert.equal(readCompassProgress(now)?.premiumSeen, true);
  setCompassStoreForTests(null);
});

test("resume routing follows first visit, unfinished, complete, offer, and Premium", () => {
  const base = { v: 1 as const, name: "", savedAt: 1, premiumSeen: false, complete: false, step: "open" as const };
  assert.equal(compassOnboardResumePath({ progress: null, paid: false, answersRaw: "" }), "/onboard");
  assert.equal(
    compassOnboardResumePath({ progress: { ...base, step: "location" }, paid: false, answersRaw: "" }),
    "/onboard/location",
  );
  assert.equal(
    compassOnboardResumePath({ progress: { ...base, step: "account", complete: true }, paid: false, answersRaw: "" }),
    "/onboard/premium",
  );
  assert.equal(
    compassOnboardResumePath({
      progress: { ...base, step: "premium", complete: true, premiumSeen: true },
      paid: false,
      answersRaw: "",
    }),
    "/onboard/premium",
  );
  assert.equal(
    compassOnboardResumePath({
      progress: { ...base, step: "premium", complete: true, premiumSeen: true },
      paid: true,
      answersRaw: "",
    }),
    "/onboard/matches",
  );
  assert.equal(
    compassOnboardResumePath({
      progress: { ...base, step: "salary" },
      paid: false,
      answersRaw: "",
      allowIntro: true,
    }),
    "/onboard",
  );
});

test("expired anonymous answers are cleared and a cookie can restore a live visit", () => {
  const store = memoryCompassStore();
  const jar = cookies();
  setCompassStoreForTests(store, jar, memoryCompassStore());
  const now = 1_800_000_000_000;
  writeStoredCompassAnswers(serializeCompassAnswers({ roles: ["revops"] }), now);
  rememberCompassStep("role", now);
  store.removeItem(COMPASS_STORAGE_KEY);
  store.removeItem(COMPASS_PROGRESS_KEY);
  assert.match(readStoredCompassAnswers(now), /revops/);
  assert.equal(readCompassProgress(now)?.step, "role");
  const later = now + COMPASS_ANON_TTL_MS + 5;
  assert.equal(readStoredCompassAnswers(later), "");
  assert.equal(readCompassProgress(later), null);
  assert.equal(jar.read(COMPASS_PROGRESS_COOKIE), "");
  assert.equal(jar.read(COMPASS_ANSWERS_COOKIE), "");
  setCompassStoreForTests(null);
});

test("account copies keep answers and progress for another device", () => {
  const store = memoryCompassStore();
  setCompassStoreForTests(store, cookies(), memoryCompassStore());
  const now = 1_800_000_000_000;
  writeStoredCompassAnswers(serializeCompassAnswers({ work: ["hybrid"], roles: ["revops"] }), now);
  rememberCompassStep("salary", now);
  rememberCompassName("Marek", now);
  const payload = readCompassAccountPayload(now);
  const parsed = parseCompassAccount(payload);
  assert.deepEqual(parsed.answers.work, ["hybrid"]);
  assert.equal(parsed.progress?.step, "salary");
  assert.equal(parsed.progress?.name, "Marek");
  store.removeItem(COMPASS_STORAGE_KEY);
  store.removeItem(COMPASS_PROGRESS_KEY);
  applyCompassAccountState(payload, now);
  assert.equal(readCompassProgress(now)?.step, "salary");
  assert.match(readStoredCompassAnswers(now), /revops/);
  const legacy = parseCompassAccount(serializeCompassAnswers({ salaryMin: 100000 }));
  assert.equal(legacy.progress?.complete, true);
  assert.equal(compassOnboardResumePath({ progress: legacy.progress, paid: false, answersRaw: serializeCompassAnswers(legacy.answers) }), "/onboard/premium");
  assert.ok(payload.length < 8000);
  setCompassStoreForTests(null);
});

test("Back from the start step can keep the intro for that click", () => {
  setCompassStoreForTests(memoryCompassStore(), cookies(), memoryCompassStore());
  allowCompassIntro();
  assert.equal(consumeCompassIntroAllow(), true);
  assert.equal(consumeCompassIntroAllow(), false);
  setCompassStoreForTests(null);
});
