import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { jobIsUnitedStatesMarket } from "./unitedStatesMarket";
import {
  isUnitedStatesSalaryRoleSlug,
  unitedStatesSalaryRoleIsDistinct,
} from "./unitedStatesSalary";

test("United States salary matching uses place rules and a remote US-only posting", () => {
  assert.equal(jobIsUnitedStatesMarket({ location: "Remote • United States", remotePolicy: "Remote" }), true);
  assert.equal(jobIsUnitedStatesMarket({ location: "San Francisco, CA", remotePolicy: "Hybrid" }), true);
  assert.equal(jobIsUnitedStatesMarket({ location: "Remote • Germany", remotePolicy: "Remote" }), false);
  assert.equal(
    jobIsUnitedStatesMarket({
      location: "Remote",
      remotePolicy: "Remote",
      description: "This role is remote in the United States.",
    }),
    true,
  );
  assert.equal(
    jobIsUnitedStatesMarket({
      location: "Remote",
      remotePolicy: "Remote",
      description: "Remote in the United States or Canada.",
    }),
    true,
  );
  assert.equal(
    jobIsUnitedStatesMarket({
      location: "Remote • Germany",
      remotePolicy: "Remote",
      description: "This role supports United States customers.",
    }),
    false,
  );
  assert.equal(
    jobIsUnitedStatesMarket({
      location: "Remote",
      remotePolicy: "Remote",
      description: "Hiring in Canada.",
    }),
    false,
  );
});

test("a US salary role ships only when the US list is at least three listings smaller", () => {
  assert.equal(isUnitedStatesSalaryRoleSlug("product-operations-manager"), true);
  assert.equal(isUnitedStatesSalaryRoleSlug("revenue-operations-analyst"), true);
  assert.equal(isUnitedStatesSalaryRoleSlug("gtm-engineer"), false);
  assert.equal(unitedStatesSalaryRoleIsDistinct(19, 15), true);
  assert.equal(unitedStatesSalaryRoleIsDistinct(12, 9), true);
  assert.equal(unitedStatesSalaryRoleIsDistinct(19, 17), false);
  assert.equal(unitedStatesSalaryRoleIsDistinct(4, 2), false);
});

test("US salary routes, sitemap, and index links stay wired", () => {
  const index = fs.readFileSync(new URL("../app/salary-insights/united-states/page.tsx", import.meta.url), "utf8");
  const role = fs.readFileSync(new URL("../app/salary-insights/united-states/[slug]/page.tsx", import.meta.url), "utf8");
  const sitemap = fs.readFileSync(new URL("../app/sitemap.ts", import.meta.url), "utf8");
  const global = fs.readFileSync(new URL("../app/salary-insights/page.tsx", import.meta.url), "utf8");
  assert.match(index, /revalidate = 300/);
  assert.match(role, /revalidate = 300/);
  assert.match(sitemap, /salary-insights\/united-states/);
  assert.match(global, /\/salary-insights\/united-states/);
  assert.equal(index.includes("force-dynamic"), false);
  assert.equal(role.includes("force-dynamic"), false);
  const cache = fs.readFileSync(new URL("./salaryBoardCache.ts", import.meta.url), "utf8");
  assert.match(cache, /origin/);
  assert.match(cache, /isLiveBoardJob\(row\)/);
  assert.match(cache, /salary-board-v6/);
  assert.equal(cache.includes("id,title,description,salary"), false);
  assert.match(cache, /SALARY_BOARD_SELECT/);
});
