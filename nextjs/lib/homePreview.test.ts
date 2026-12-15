import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { selectHomeCards } from "./homePreview";
import type { Job } from "../types";

const now = Date.parse("2026-11-30T18:00:00.000Z");

function role(partial: Pick<Job, "id" | "title" | "planType" | "timestamp" | "publishedAt">): Job {
  return {
    ...partial,
    company: "Acme",
    location: "Remote",
    type: "Full-time",
    salary: "$100k",
    postedAt: "",
    category: "RevOps",
    description: "",
    tags: [],
    status: "published",
    views: 0,
    matches: 0,
  };
}

const jobs = [
  role({ id: "elite", title: "Revenue Operations Manager", planType: "Elite Managed", timestamp: now - 10 * 86_400_000, publishedAt: new Date(now - 10 * 86_400_000).toISOString() }),
  role({ id: "featured", title: "Product Operations Manager", planType: "Featured Pro", timestamp: now - 2 * 86_400_000, publishedAt: new Date(now - 2 * 86_400_000).toISOString() }),
  role({ id: "standard", title: "Business Operations Manager", planType: "Standard", timestamp: now - 3 * 86_400_000, publishedAt: new Date(now - 3 * 86_400_000).toISOString() }),
  role({ id: "early", title: "Sales Operations Manager", planType: "Standard", timestamp: now - 2 * 3_600_000, publishedAt: new Date(now - 2 * 3_600_000).toISOString() }),
];

test("homepage cards keep Elite ahead of Featured and leave the fourth place to a recent role", () => {
  assert.deepEqual(
    selectHomeCards(jobs, "paid", now).map((job) => job.id),
    ["elite", "featured", "early", "standard"],
  );
});

test("the homepage stacks 5 roles when the board has them", () => {
  const many = Array.from({ length: 12 }, (_, index) =>
    role({
      id: `r${index}`,
      title: "Business Operations Manager",
      planType: "Standard",
      timestamp: now - (index + 3) * 86_400_000,
      publishedAt: new Date(now - (index + 3) * 86_400_000).toISOString(),
    }),
  );
  assert.equal(selectHomeCards(many, "guest", now).length, 5);
  assert.equal(selectHomeCards(many, "paid", now).length, 5);
});

test("the homepage peek is five real phone cards, and a guest continues for the rest", () => {
  const home = fs.readFileSync(new URL("../app/HomeClient.tsx", import.meta.url), "utf8");
  const page = fs.readFileSync(new URL("../app/(home)/page.tsx", import.meta.url), "utf8");
  assert.match(home, /layout="phone"/);
  const card = fs.readFileSync(new URL("../components/HomePreviewCard.tsx", import.meta.url), "utf8");
  const row = fs.readFileSync(new URL("../components/JobRow.tsx", import.meta.url), "utf8");
  assert.match(card, /note=\{false\}/);
  assert.match(row, /note=\{false\}/);
  assert.equal(card.includes("mt-2 flex justify-end"), false);
  assert.equal(row.includes("mt-2 flex justify-end"), false);
  assert.equal(home.includes("Sign in to see these roles"), false);
  assert.match(home, /shownJobs\.slice\(0, HOME_STACK_COUNT\)/);
  assert.match(home, /showMatches\(\)/);
  assert.match(home, /openCategory\(hub\.slug\)/);
  assert.match(home, /window\.location\.assign\("\/onboard"\)/);
  const openCategory = home.slice(home.indexOf("const openCategory"), home.indexOf("const signedIn"));
  assert.match(openCategory, /category: slug/);
  assert.equal(openCategory.includes("location.assign"), false);
  const searchForm = home.slice(home.indexOf("<form"), home.indexOf("</form>"));
  assert.match(searchForm, /preventDefault\(\)/);
  assert.equal(searchForm.includes("showMatches"), false);
  assert.match(home, /bg-\[#302943\]/);
  assert.match(home, /data\.jobs\.slice\(0, HOME_STACK_COUNT\)/);
  const css = fs.readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /#home-board \.cp-job-card,\s*\.cp-dark-board \.cp-job-card \{\s*background-color: #F7F5ED;/);
  const jobsPalette = css.slice(css.indexOf("/* /jobs only."));
  assert.ok(jobsPalette.length > 40);
  assert.match(jobsPalette, /\.cp-jobs-board \.cp-job-card \{\s*background-color: #E9E5F0;\s*border-color: #D5CDE3;/);
  assert.match(jobsPalette, /\.cp-jobs-board \.cp-job-card:hover \{\s*background-color: #F1EEF7;/);
  assert.match(jobsPalette, /color: #231F33;/);
  assert.match(jobsPalette, /color: #5F5A6B;/);
  assert.match(jobsPalette, /color: #0F766E;/);
  assert.match(jobsPalette, /background-color: #E5D69E;/);
  assert.match(jobsPalette, /\.cp-jobs-board \.cp-filter-panel \{\s*background-color: #F1EEF7;\s*border-color: #D5CDE3;/);
  assert.match(jobsPalette, /background-color: #F8F7FC;/);
  assert.equal(css.slice(0, css.indexOf("/* /jobs only.")).includes("#E9E5F0"), false);
  const jobsBoard = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.match(jobsBoard, /cp-jobs-board cp-dark-board overflow-x-clip bg-\[#282241\]/);
  assert.equal(css.includes("#home-board.cp-jobs-board"), false);
  assert.match(css, /--cp-soft-teal: 0 0 0 1px rgba\(15, 118, 110, 0\.28\), 0 0 22px rgba\(13, 148, 136, 0\.34\)/);
  assert.match(css, /#home-board \.cp-home-search \{[^}]*box-shadow: var\(--cp-soft-teal\)/);
  assert.match(css, /\.cp-job-card:hover \{[^}]*box-shadow: var\(--cp-soft-teal\)/);
  assert.equal(home.includes("exploreHref"), false);
  assert.equal(home.includes("Testimonials"), false);
  assert.match(page, /const preview = cards/);
  assert.match(page, /initialJobs=\{preview\}/);
  assert.equal(page.includes('tier === "guest" ? [] : cards'), false);
  const hero = fs.readFileSync(new URL("../components/Hero.tsx", import.meta.url), "utf8");
  const filters = fs.readFileSync(new URL("../components/CompactBoardFilters.tsx", import.meta.url), "utf8");
  assert.equal(hero.includes('href="/jobs"'), false);
  assert.equal(hero.includes("Browse all jobs"), false);
  assert.match(home, /Browse all jobs/);
  assert.equal(home.includes('aria-label="Start the search"'), false);
  assert.equal(hero.includes("scrollIntoView"), false);
  assert.equal(hero.includes("cp-home-ground"), false);
  assert.match(page, /cp-home-ground/);
  assert.match(page, /WhyLookHere/);
  assert.match(filters, /Show my matches/);
});

test("a guest sees the same homepage cards, including a role from the last day", () => {
  assert.deepEqual(
    selectHomeCards(jobs, "guest", now).map((job) => job.id),
    ["elite", "featured", "early", "standard"],
  );
});
