import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { COMPASS_AUTH_LANDING, alertsReturnPath, authHandoffBootSource, authLandingUrl } from "./authHandoff";

function runBoot(input: { pathname: string; search?: string; hash?: string; stored?: string | null }) {
  const replaced: string[] = [];
  const store = new Map<string, string>();
  if (input.stored) store.set("cp_auth_from", input.stored);
  const storage = {
    getItem: (key: string) => store.get(key) || "",
    removeItem: (key: string) => store.delete(key),
  };
  const sandbox = {
    window: {
      location: {
        pathname: input.pathname,
        search: input.search || "",
        hash: input.hash || "",
        replace: (url: string) => replaced.push(url),
      },
    },
    sessionStorage: storage,
    localStorage: storage,
    document: { documentElement: { style: { visibility: "" } } },
    URLSearchParams,
  };
  vm.createContext(sandbox);
  vm.runInContext(authHandoffBootSource(), sandbox);
  return { replaced, hidden: sandbox.document.documentElement.style.visibility, stored: store.get("cp_auth_from") || "" };
}

test("compass sign-in lands on the matches page", () => {
  assert.equal(COMPASS_AUTH_LANDING, "/onboard/matches");
  assert.equal(
    authLandingUrl("https://www.careerspal.com", "/onboard/matches", "candidate"),
    "https://www.careerspal.com/onboard/matches",
  );
  assert.equal(
    authLandingUrl("https://www.careerspal.com", "/jobs", "candidate"),
    "https://www.careerspal.com/auth?role=candidate&from=%2Fjobs",
  );
  const providers = readFileSync(new URL("../components/Providers.tsx", import.meta.url), "utf8");
  assert.match(providers, /authLandingUrl\(window\.location\.origin, options\?\.from, options\?\.role\)/);
  assert.equal(providers.includes("document.cookie"), false);
  const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /authHandoffBootSource\(\)/);
});

test("an auth return on the homepage continues to matches before paint", () => {
  const home = runBoot({
    pathname: "/",
    hash: "#access_token=token&refresh_token=refresh&expires_in=3600&token_type=bearer",
    stored: "/onboard/matches",
  });
  assert.deepEqual(home.replaced, [
    "/onboard/matches#access_token=token&refresh_token=refresh&expires_in=3600&token_type=bearer",
  ]);
  assert.equal(home.hidden, "hidden");
  assert.equal(home.stored, "");

  const auth = runBoot({
    pathname: "/auth",
    search: "?role=candidate&from=%2Fonboard%2Fmatches",
    hash: "#access_token=token&refresh_token=refresh",
  });
  assert.deepEqual(auth.replaced, ["/onboard/matches#access_token=token&refresh_token=refresh"]);

  const board = runBoot({
    pathname: "/",
    hash: "#access_token=token&refresh_token=refresh",
    stored: "/jobs",
  });
  assert.deepEqual(board.replaced, []);
  assert.equal(board.hidden, "");

  const plain = runBoot({ pathname: "/", stored: "/onboard/matches" });
  assert.deepEqual(plain.replaced, []);
});

test("an alerts sign-in returns to /alerts before the homepage paints", () => {
  assert.equal(alertsReturnPath("/alerts"), "/alerts");
  assert.equal(alertsReturnPath("/alerts?sheet=companies"), "/alerts?sheet=companies");
  assert.equal(
    alertsReturnPath("/alerts?category=revops&location=United+States&workMode=remote"),
    "/alerts?category=revops&location=United+States&workMode=remote",
  );
  assert.equal(alertsReturnPath("/jobs"), "");
  assert.equal(alertsReturnPath("//alerts"), "");

  const home = runBoot({
    pathname: "/",
    hash: "#access_token=token&refresh_token=refresh",
    stored: "/alerts",
  });
  assert.deepEqual(home.replaced, ["/alerts#access_token=token&refresh_token=refresh"]);
  assert.equal(home.hidden, "hidden");
  assert.equal(home.stored, "");

  const companies = runBoot({
    pathname: "/",
    search: "?code=abc",
    stored: "/alerts?sheet=companies",
  });
  assert.deepEqual(companies.replaced, ["/alerts?sheet=companies&code=abc"]);
  assert.equal(companies.hidden, "hidden");

  const auth = runBoot({
    pathname: "/auth",
    search: "?role=candidate&from=%2Falerts",
    hash: "#access_token=token&refresh_token=refresh",
  });
  assert.deepEqual(auth.replaced, ["/alerts#access_token=token&refresh_token=refresh"]);
  assert.equal(auth.hidden, "hidden");

  const filtered = runBoot({
    pathname: "/auth",
    search: "?role=candidate&from=%2Falerts%3Fcategory%3Drevops%26location%3DUnited%2BStates%26workMode%3Dremote",
    hash: "#access_token=token&refresh_token=refresh",
  });
  assert.deepEqual(filtered.replaced, [
    "/alerts?category=revops&location=United+States&workMode=remote#access_token=token&refresh_token=refresh",
  ]);
  assert.equal(filtered.hidden, "hidden");
});
