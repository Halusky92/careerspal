import assert from "node:assert/strict";
import test from "node:test";
import {
  absoluteJobUrl,
  jobReportFromSearch,
  jobReportMessage,
  jobReportScamHref,
  jobReportSupportHref,
} from "./jobReport";

test("a job report prefills the id, url, company, and reason", () => {
  const report = jobReportFromSearch({
    jobId: "job-1",
    jobUrl: "/jobs/role--job-1",
    company: "Wing",
    reason: "This listing looks wrong.",
  });
  assert.ok(report);
  assert.equal(jobReportSupportHref(report).includes("jobId=job-1"), true);
  assert.equal(jobReportSupportHref(report).includes("company=Wing"), true);
  assert.equal(jobReportScamHref(report).startsWith("/scam-alert?"), true);
  const message = jobReportMessage(
    { ...report, jobUrl: absoluteJobUrl(report.jobUrl, "https://www.careerspal.com") },
    "https://www.careerspal.com",
  );
  assert.match(message, /Job id: job-1/);
  assert.match(message, /https:\/\/www\.careerspal\.com\/jobs\/role--job-1/);
  assert.match(message, /Company: Wing/);
  assert.match(message, /Reason: This listing looks wrong\./);
  assert.equal(jobReportFromSearch({ jobId: "  " }), null);
});
