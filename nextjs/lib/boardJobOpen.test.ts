import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { boardJobHref, boardJobIdFromSearch, isJobsBoardPath } from "./boardJobOpen";

test("job selection stays on the existing jobId query", () => {
  assert.equal(boardJobHref("role-1"), "/jobs?jobId=role-1");
  assert.equal(boardJobHref("role-1", "category=revops&sort=newest"), "/jobs?category=revops&sort=newest&jobId=role-1");
  assert.equal(boardJobHref("role-2", "category=revops&jobId=role-1&alert=new"), "/jobs?category=revops&jobId=role-2");
  assert.equal(boardJobIdFromSearch("?category=revops&jobId=role-1"), "role-1");
  assert.equal(isJobsBoardPath("/jobs"), true);
  assert.equal(isJobsBoardPath("/jobs/revenue-operations-manager--role-1"), false);
});

test("notification open uses jobId and does not add a parallel job query", () => {
  const bell = readFileSync(new URL("../components/AlertJobsBell.tsx", import.meta.url), "utf8");
  const open = readFileSync(new URL("./boardJobOpen.ts", import.meta.url), "utf8");
  const board = readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.match(open, /jobId/);
  assert.equal(open.includes('params.set("job"'), false);
  assert.match(bell, /openBoardJob/);
  assert.equal(bell.includes("NewJobsTable"), false);
  assert.equal(bell.includes("/jobs?job="), false);
  assert.match(board, /BOARD_JOB_EVENT/);
  assert.match(board, /catalogSettled/);
  assert.match(board, /popstate/);
  assert.match(board, /setAppliedPanel/);
  assert.equal(bell.includes("history.pushState"), false);
  assert.equal(bell.includes("history.replaceState"), false);
  const header = readFileSync(new URL("../components/HeaderBell.tsx", import.meta.url), "utf8");
  assert.equal(header.includes("cp_bell_preview"), false);
  assert.match(header, /onMarkRead=\{markRoleRead\}/);
  assert.match(header, /onMarkSeen=\{markRolesSeen\}/);
  assert.match(header, /onClear=\{clearRoles\}/);
});

test("desktop detail close sits below the sticky header", () => {
  const panel = readFileSync(new URL("../components/JobDetailPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /lg:top-\[calc\(3\.5rem\+1px\)\]/);
  assert.equal(panel.includes("lg:inset-y-0"), false);
  assert.match(panel, /aria-label="Close"/);
});

test("header Jobs closes an open board detail", () => {
  const nav = readFileSync(new URL("../components/Navbar.tsx", import.meta.url), "utf8");
  const board = readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.match(nav, /BOARD_JOB_CLOSE_EVENT/);
  assert.match(nav, /window\.location\.pathname === "\/jobs"/);
  assert.match(board, /BOARD_JOB_CLOSE_EVENT/);
  assert.match(board, /closeJobInfoRef/);
});
