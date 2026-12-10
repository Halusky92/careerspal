import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { inferSmartRecruitersBoardTokenFromUrl } from "./smartrecruiters";
import { PUBLIC_ATS_SOURCE_TYPES } from "../config";
import { SOURCING_SEED_BOARDS } from "../seedBoards";

test("a SmartRecruiters board URL and API URL keep the company identifier", () => {
  assert.equal(inferSmartRecruitersBoardTokenFromUrl("https://jobs.smartrecruiters.com/Xplor"), "Xplor");
  assert.equal(
    inferSmartRecruitersBoardTokenFromUrl(
      "https://jobs.smartrecruiters.com/Xplor/744000159941074-product-operations-leader?oga=true",
    ),
    "Xplor",
  );
  assert.equal(
    inferSmartRecruitersBoardTokenFromUrl("https://api.smartrecruiters.com/v1/companies/Xplor/postings/744000159941074"),
    "Xplor",
  );
  assert.equal(inferSmartRecruitersBoardTokenFromUrl("https://jobs.smartrecruiters.com/external-referrals/company/Xplor"), null);
  assert.equal(inferSmartRecruitersBoardTokenFromUrl("https://jobs.lever.co/xplor"), null);
});

test("the morning pipeline and seed ingest treat SmartRecruiters like the other public boards", () => {
  assert.ok(PUBLIC_ATS_SOURCE_TYPES.includes("smartrecruiters"));
  const boards = SOURCING_SEED_BOARDS.filter((board) => board.sourceType === "smartrecruiters");
  const identifiers = boards.map((board) => board.atsIdentifier.toLowerCase());
  assert.ok(identifiers.includes("acumatica"));
  assert.ok(identifiers.includes("bertelsmann-jobs"));
  assert.ok(identifiers.includes("sapitbusinesssysteme"));
  assert.ok(SOURCING_SEED_BOARDS.some((board) => board.sourceType === "workable" && board.atsIdentifier === "vatica-health"));
  const workflow = fs.readFileSync(path.join(process.cwd(), "../.github/workflows/careerspal-seed-ingest.yml"), "utf8");
  assert.match(workflow, /run-greenhouse-local\.ts/);
  assert.match(workflow, /SOURCING_ONLY/);
  assert.doesNotMatch(workflow, /smartrecruiters-daily/);
  assert.doesNotMatch(workflow, /workable-daily/);
  const pipeline = fs.readFileSync(path.join(process.cwd(), "lib/sourcing/runGreenhousePipeline.ts"), "utf8");
  const local = fs.readFileSync(path.join(process.cwd(), "scripts/run-greenhouse-local.ts"), "utf8");
  assert.match(pipeline, /ingestSmartRecruitersRawJobs/);
  assert.match(pipeline, /ingestWorkableRawJobs/);
  assert.match(local, /ingestSmartRecruitersRawJobs/);
  assert.match(local, /ingestWorkableRawJobs/);
  assert.match(pipeline, /PUBLIC_ATS_SOURCE_TYPES/);
  assert.match(local, /PUBLIC_ATS_SOURCE_TYPES/);
});
