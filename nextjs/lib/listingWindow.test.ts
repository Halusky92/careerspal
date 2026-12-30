import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isEarlyAccessListing, isNewListing, isPriorityListing, listingAgeBadge, listingsForViewer, relevanceLead } from "./listingWindow";

const now = Date.parse("2026-11-16T12:00:00.000Z");

test("a role published today stays on the board and a current card date stays priority", () => {
  const job = { publishedAt: "2026-11-16T02:00:00.000Z", timestamp: Date.parse("2026-11-16T02:00:00.000Z") };
  assert.equal(isEarlyAccessListing(job, now), true);
  assert.equal(isNewListing(job, now), true);
  assert.equal(isPriorityListing(job, now), true);
  assert.equal(listingsForViewer([job], "guest", now).length, 1);
  assert.equal(listingsForViewer([job], "registered", now).length, 1);
  assert.equal(listingsForViewer([job], "paid", now).length, 1);
  const stale = { publishedAt: "2026-11-16T02:00:00.000Z", timestamp: Date.parse("2026-11-01T00:00:00.000Z") };
  assert.equal(isEarlyAccessListing(stale, now), true);
  assert.equal(isPriorityListing(stale, now), false);
  assert.equal(listingsForViewer([stale], "paid", now).length, 1);
});

test("a role listed from 11 December 2026 stays on Premium for 72 hours", () => {
  const job = { publishedAt: "2026-12-11T00:30:00+01:00" };
  assert.equal(isEarlyAccessListing(job, Date.parse("2026-12-13T12:00:00+01:00")), true);
  assert.equal(isEarlyAccessListing(job, Date.parse("2026-12-14T01:00:00+01:00")), false);
  assert.equal(isNewListing(job, Date.parse("2026-12-14T12:00:00+01:00")), false);
  const legacy = { publishedAt: "2026-12-10T12:00:00+01:00" };
  assert.equal(isEarlyAccessListing(legacy, Date.parse("2026-12-11T18:00:00+01:00")), false);
});

test("New lasts three days from the posted date and stops when that date is older", () => {
  const publishedAt = "2026-12-11T00:30:00+01:00";
  const listed = Date.parse(publishedAt);
  const job = {
    publishedAt,
    timestamp: listed,
    origin: "greenhouse",
  };
  const hour = 60 * 60 * 1000;
  assert.equal(listingAgeBadge(job, listed + 71 * hour), "premium");
  assert.equal(isEarlyAccessListing(job, listed + 72 * hour), false);
  assert.equal(isNewListing(job, listed + 71 * hour), true);
  assert.equal(isNewListing(job, listed + 72 * hour), false);
  assert.equal(listingAgeBadge(job, listed + 72 * hour), null);
  assert.equal(listingsForViewer([job], "guest", listed + 72 * hour).length, 1);
  const olderSource = { ...job, timestamp: Date.parse("2026-12-01T00:00:00+01:00") };
  assert.equal(isNewListing(olderSource, listed + hour), false);
  assert.equal(listingAgeBadge(olderSource, listed + 72 * hour), null);
});

test("a role published before 11 December 2026 keeps the 24-hour window", () => {
  const publishedAt = "2026-12-10T22:00:00+01:00";
  const listed = Date.parse(publishedAt);
  const job = { publishedAt, timestamp: listed };
  const hour = 60 * 60 * 1000;
  assert.equal(isEarlyAccessListing(job, listed + 23 * hour), true);
  assert.equal(listingAgeBadge(job, listed + 23 * hour), "premium");
  assert.equal(isEarlyAccessListing(job, listed + 24 * hour), false);
  assert.equal(listingAgeBadge(job, listed + 25 * hour), "new");
  assert.equal(isNewListing(job, listed + 71 * hour), true);
  assert.equal(isNewListing(job, listed + 72 * hour), false);
  assert.equal(listingAgeBadge(job, listed + 72 * hour), null);
});

test("after 24 hours the role is public and still marked new", () => {
  const job = { publishedAt: "2026-11-15T10:00:00.000Z" };
  assert.equal(isEarlyAccessListing(job, now), false);
  assert.equal(isNewListing(job, now), true);
  assert.equal(isPriorityListing(job, now), true);
  assert.equal(listingsForViewer([job], "guest", now).length, 1);
});

test("the new mark ends after three days and the sort boost lasts seven", () => {
  const stillNew = { publishedAt: "2026-11-14T13:00:00.000Z" };
  assert.equal(isNewListing(stillNew, now), true);
  assert.equal(isPriorityListing(stillNew, now), true);
  const sortOnly = { publishedAt: "2026-11-12T10:00:00.000Z" };
  assert.equal(isNewListing(sortOnly, now), false);
  assert.equal(isPriorityListing(sortOnly, now), true);
});

test("the date on the card leads, even when an older posting was added today", () => {
  const addedToday = { publishedAt: "2026-11-16T10:00:00.000Z", timestamp: Date.parse("2026-10-20T00:00:00.000Z") };
  const postedToday = { publishedAt: "2026-11-13T10:00:00.000Z", timestamp: Date.parse("2026-11-16T00:00:00.000Z") };
  assert.equal(isEarlyAccessListing(addedToday, now), true);
  assert.equal(isNewListing(addedToday, now), false);
  assert.equal(isPriorityListing(addedToday, now), false);
  assert.equal(isPriorityListing(postedToday, now), true);
  assert.ok((relevanceLead(addedToday, postedToday, now) ?? 0) > 0);
  assert.equal(relevanceLead(postedToday, addedToday, now), -1 * (relevanceLead(addedToday, postedToday, now) ?? 0));
});

test("an older source date does not stay New after the role is added to the board", () => {
  const job = { publishedAt: "2026-11-16T02:00:00.000Z", timestamp: Date.parse("2026-11-10T00:00:00.000Z") };
  assert.equal(isNewListing(job, now), false);
  assert.equal(isNewListing({ timestamp: Date.parse("2026-11-15T12:00:00.000Z") }, now), true);
});

test("the card mark is Premium, then New, then nothing", () => {
  const premium = { publishedAt: "2026-11-16T02:00:00.000Z", timestamp: Date.parse("2026-11-16T02:00:00.000Z") };
  const fresh = { publishedAt: "2026-11-15T10:00:00.000Z", timestamp: Date.parse("2026-11-15T10:00:00.000Z") };
  const quiet = { publishedAt: "2026-11-12T10:00:00.000Z", timestamp: Date.parse("2026-11-12T10:00:00.000Z") };
  assert.equal(listingAgeBadge(premium, now), "premium");
  assert.equal(listingAgeBadge(fresh, now), "new");
  assert.equal(listingAgeBadge(quiet, now), null);
  assert.equal(listingsForViewer([premium], "guest", now).length, 1);
  assert.equal(listingsForViewer([premium], "paid", now).length, 1);
});

test("a board card stays short and the full role stays in the side panel", () => {
  const row = readFileSync(new URL("../components/JobRow.tsx", import.meta.url), "utf8");
  const home = readFileSync(new URL("../components/HomePreviewCard.tsx", import.meta.url), "utf8");
  const phoneStart = row.indexOf("px-2.5 py-2");
  const desktopStart = row.indexOf('phone ? "hidden"');
  assert.ok(phoneStart >= 0 && desktopStart > phoneStart);
  const phone = row.slice(phoneStart, desktopStart);
  assert.match(phone, /\{apply\(\)\}/);
  assert.match(row, /ApplyRoleButton[\s\S]*>\s*Apply\s*</);
  assert.equal(phone.includes("description"), false);
  assert.equal(phone.includes("preview"), false);
  assert.match(home, /ApplyRoleButton[\s\S]*>\s*Apply\s*</);
  assert.match(home, /px-3 py-3/);
  assert.equal(home.includes("description"), false);
  assert.equal(home.includes("rolePreviewBullets"), false);
  assert.equal(row.includes("rolePreviewBullets"), false);
  const panel = readFileSync(new URL("../components/JobDetailPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /About the role/);
  assert.match(panel, /Posted /);
  const page = readFileSync(new URL("../app/jobs/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(panel, /h-dvh max-h-dvh/);
  assert.match(panel, /lg:right-0/);
  assert.match(panel, /cp-detail-in/);
  assert.equal(panel.includes('body.style.overflow = "hidden"'), false);
  assert.equal(panel.includes("scrollTo(pinX, pinY)"), false);
  assert.equal(panel.includes('addEventListener("scroll", pinScroll)'), false);
  assert.match(panel, /pointer-events-none fixed/);
  assert.match(panel, /note=\{false\}/);
  assert.equal(panel.includes("Premium required"), false);
  assert.match(panel, /lg:max-w-\[34rem\]/);
  assert.match(panel, /label: "Compensation", value: formatJobSalary\(job\), wrap: true/);
  assert.match(panel, /wrap \? "col-span-2"/);
  assert.match(panel, /wrap \? "mt-0\.5 text-sm font-medium leading-5 text-slate-900"/);
  assert.match(page, /min-h-dvh bg-\[#282241\]/);
  const panelText = panel.slice(panel.indexOf("<FormattedDescription"), panel.indexOf("similarJobs.length"));
  assert.match(panelText, /ApplyRoleButton[\s\S]*>\s*Apply\s*</);
  const pageText = page.slice(page.indexOf("roleSections.map"), page.indexOf("<Suspense"));
  assert.match(pageText, /ApplyRoleButton[\s\S]*>\s*Apply now\s*</);
  const formatted = readFileSync(new URL("../components/FormattedDescriptionBlocks.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(formatted, /cp-job-desc/);
  assert.match(formatted, /cp-job-desc-heading/);
  assert.equal(formatted.includes("font-semibold"), false);
  assert.equal(formatted.includes("font-bold"), false);
  assert.equal(formatted.includes("font-medium"), false);
  assert.match(css, /\.cp-job-desc \{[^}]*color: #e2dfeb;[^}]*font-size: 16px;[^}]*font-weight: 400;[^}]*line-height: 1\.65;/);
  assert.match(css, /\.cp-job-desc-heading \{[^}]*color: #f5f3fa;[^}]*font-size: 18px;[^}]*font-weight: 600;/);
  assert.match(panel, /bg-\[#353050\]/);
  assert.match(page, /cp-job-desc-heading/);
});

test("a phone card opens the job info, and back from that info returns to the list", () => {
  const row = readFileSync(new URL("../components/JobRow.tsx", import.meta.url), "utf8");
  const home = readFileSync(new URL("../components/HomePreviewCard.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../components/JobDetailPanel.tsx", import.meta.url), "utf8");
  const board = readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  const back = readFileSync(new URL("../components/BackToBoard.tsx", import.meta.url), "utf8");
  assert.match(home, /href=\{href\}/);
  assert.match(home, /onOpen && hrefOverride \?/);
  assert.match(home, /onOpen \?/);
  assert.match(home, /event\.preventDefault\(\)/);
  assert.match(home, /onOpen\?\.\(\)/);
  assert.doesNotMatch(home, /\/jobs\/\$\{createJobSlug/);
  assert.match(board, /function rolePageHref/);
  assert.match(board, /href=\{rolePageHref\(job\)\}/);
  assert.match(board, /onOpen=\{\(\) => handleSelectJobId\(job\.id\)\}/);
  assert.match(board, /selected=\{job\.id === selectedJobId\}/);
  assert.match(home, /is-selected/);
  assert.match(home, /aria-current=\{selected \? "true" : undefined\}/);
  assert.equal(board.includes("lg:ml-[34rem]"), false);
  const jobsPage = readFileSync(new URL("../app/jobs/(board)/page.tsx", import.meta.url), "utf8");
  assert.match(jobsPage, /href=\{`\/jobs\/\$\{createJobSlug/);
  assert.doesNotMatch(jobsPage, /\/jobs\?jobId=/);
  assert.doesNotMatch(row, /openJobPage|onPhone\(/);
  assert.match(row, /onSelect\(\)/);
  assert.match(panel, /aria-label="Back to jobs"/);
  assert.match(panel, /fixed inset-0 z-\[110\]/);
  assert.match(panel, /h-dvh max-h-dvh/);
  assert.equal(panel.includes("pt-14"), false);
  assert.equal(panel.includes("visualViewport"), false);
  assert.match(panel, /lg:hidden/);
  assert.match(panel, /Full page/);
  assert.match(board, /pushState\(\{ cpJobInfo: true \}/);
  assert.match(board, /popstate/);
  assert.match(board, /history\.back\(\)/);
  assert.match(board, /const closeJobInfo = \(\) => \{[\s\S]*removeItem\(JOBS_RETURN_KEY\)[\s\S]*params\.delete\("jobId"\)/);
  assert.match(board, /onClose=\{closeJobInfo\}/);
  assert.match(board, /\{detailOpen && selectedJobId \?/);
  assert.match(board, /if \(selectedJobId === jobId && detailOpen\)/);
  assert.match(board, /const activeJobId = detailOpen \? \(selectedJobId \|\| initialJobIdRef\.current\) : selectedJobId \? null : initialJobIdRef\.current/);
  assert.match(board, /target\.closest\("\.cp-job-card"\)/);
  assert.match(board, /target\.closest\("\.cp-jobs-board"\)/);
  assert.match(board, /setDetailOpen\(false\)/);
  assert.match(back, /jobsBoardHref/);
  assert.match(back, /router\.push\(next\)/);
  assert.equal(back.includes("history.back()"), false);
  assert.equal(back.includes('router.push("/jobs")'), false);
  assert.match(panel, /onLeaveBoard\?\.\(\)/);
  assert.match(board, /rememberJobsReturn/);
  assert.match(board, /onLeaveBoard=\{rememberBoardPlace\}/);
});

test("premium cards keep the gold treatment and New cards use a lighter tint", () => {
  const badge = readFileSync(new URL("../components/PremiumWindowBadge.tsx", import.meta.url), "utf8");
  const row = readFileSync(new URL("../components/JobRow.tsx", import.meta.url), "utf8");
  const home = readFileSync(new URL("../components/HomePreviewCard.tsx", import.meta.url), "utf8");
  const detail = readFileSync(new URL("../app/jobs/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(badge, /bg-\[#E5D69E\].*text-\[#231F33\]/s);
  assert.match(badge, />\s*Premium\s*</);
  assert.match(row, /bg-\[#E9E5F0\] border-\[#E5D69E\]/);
  assert.match(row, /bg-\[#F8F7FC\] border-\[#D5CDE3\]/);
  assert.match(home, /bg-\[#E9E5F0\]/);
  assert.equal(home.includes("FeaturedBadge"), false);
  assert.match(detail, /early\s*\?\s*"border-\[#E5D69E\] bg-\[#E9E5F0\]"\s*:\s*"border-\[#D5CDE3\] bg-\[#E9E5F0\]"/);
});

test("a company listing is public as soon as it is approved", () => {
  const job = { origin: "employer", publishedAt: "2026-11-16T11:00:00.000Z", timestamp: now };
  assert.equal(isEarlyAccessListing(job, now), false);
  assert.equal(listingsForViewer([job], "guest", now).length, 1);
});

test("an employer listing drops New after three days", () => {
  const publishedAt = "2026-12-11T00:30:00+01:00";
  const listed = Date.parse(publishedAt);
  const job = { origin: "employer", publishedAt, timestamp: listed };
  const hour = 60 * 60 * 1000;
  assert.equal(isEarlyAccessListing(job, listed + hour), false);
  assert.equal(listingAgeBadge(job, listed + 71 * hour), "new");
  assert.equal(isNewListing(job, listed + 71 * hour), true);
  assert.equal(isNewListing(job, listed + 72 * hour), false);
  assert.equal(listingAgeBadge(job, listed + 72 * hour), null);
});

test("after 7 days it is a normal public role", () => {
  const job = { publishedAt: "2026-11-01T00:00:00.000Z" };
  assert.equal(isEarlyAccessListing(job, now), false);
  assert.equal(isNewListing(job, now), false);
  assert.equal(isPriorityListing(job, now), false);
});
