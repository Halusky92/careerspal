import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { applyDestinationUrl, armApplyTab, closeApplyTab, openApplyInNewTab } from "./applyTab";

function fakeTab() {
  const tab = {
    closed: false,
    opener: {} as unknown,
    location: { href: "about:blank" },
    focused: false,
    focus() {
      this.focused = true;
    },
    close() {
      this.closed = true;
    },
    document: {
      open() {},
      write() {},
      close() {},
    },
  };
  return tab;
}

test("apply destinations stay on CareersPal or the employer, never as a same-tab assign", () => {
  const source = readFileSync(new URL("./candidateApply.ts", import.meta.url), "utf8");
  const tab = readFileSync(new URL("./applyTab.ts", import.meta.url), "utf8");
  const button = readFileSync(new URL("../components/ApplyRoleButton.tsx", import.meta.url), "utf8");
  assert.equal(source.includes("window.location.assign"), false);
  assert.match(source, /openApplyInNewTab/);
  assert.match(source, /armApplyTab/);
  assert.match(source, /upgradeHref/);
  assert.match(source, /next === "plan"/);
  assert.match(source, /data\.url/);
  assert.match(tab, /about:blank/);
  assert.match(button, /Opening…/);
  assert.match(button, /active:scale-\[0\.96\]/);
  assert.match(button, /aria-busy=\{busy\}/);
  assert.equal(button.includes("disabled={busy}"), false);
});

test("guest and free Apply keep the plan path, Premium keeps the employer URL", () => {
  assert.equal(
    applyDestinationUrl("/upgrade?jobId=role-1&feature=apply", "https://www.careerspal.com"),
    "https://www.careerspal.com/upgrade?jobId=role-1&feature=apply",
  );
  assert.equal(applyDestinationUrl("https://jobs.example/apply", "https://www.careerspal.com"), "https://jobs.example/apply");
});

test("an armed Apply tab opens the destination and leaves the CareersPal page", () => {
  const tab = fakeTab();
  const opened = armApplyTab(() => tab as unknown as Window);
  assert.equal(opened, tab);
  const sent = openApplyInNewTab("https://jobs.example/apply", tab, "https://www.careerspal.com", () => null);
  assert.equal(sent, true);
  assert.equal(tab.location.href, "https://jobs.example/apply");
  assert.equal(tab.opener, null);
  assert.equal(tab.focused, true);
});

test("a blocked Apply tab reports failure and can be closed", () => {
  const sent = openApplyInNewTab("/upgrade?jobId=role-1&feature=apply", null, "https://www.careerspal.com", () => null);
  assert.equal(sent, false);
  const tab = fakeTab();
  closeApplyTab(tab);
  assert.equal(tab.closed, true);
});
