import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { HOME_CARD_COMPASS_HREF, homeCardOpensSignupModal, homeRoleBoardHref, homeRoleTapHref } from "./homeCardOpen";
import { homeFilterPool, homeHubsCovered, selectHomeCards } from "./homePreview";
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

test("homepage cards lead with a US role when no location is chosen", () => {
  const germany = role({
    id: "berlin",
    title: "Revenue Operations Manager",
    planType: "Standard",
    timestamp: now - 60 * 60 * 1000,
    publishedAt: new Date(now - 60 * 60 * 1000).toISOString(),
  });
  germany.location = "Remote - Germany";
  const unitedStates = role({
    id: "austin",
    title: "Revenue Operations Manager",
    planType: "Standard",
    timestamp: now - 12 * 86_400_000,
    publishedAt: new Date(now - 12 * 86_400_000).toISOString(),
  });
  unitedStates.location = "Remote • United States";
  assert.equal(selectHomeCards([germany, unitedStates], "guest", now)[0]?.id, "austin");
});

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

test("a homepage card keeps the selected category and opens the guest modal first", () => {
  assert.equal(homeRoleBoardHref("job-1", "All Roles"), "/jobs?jobId=job-1");
  assert.equal(homeRoleBoardHref("job-1", "operations"), "/jobs?jobId=job-1&category=operations");
  assert.equal(homeRoleBoardHref("job-1", ""), "/jobs?jobId=job-1");
  assert.equal(homeCardOpensSignupModal(false), true);
  assert.equal(homeCardOpensSignupModal(true), false);
  assert.equal(HOME_CARD_COMPASS_HREF, "/onboard");
  assert.equal(homeRoleTapHref({ jobId: "job-1", category: "revops", signedIn: false }), "/jobs?jobId=job-1&category=revops");
  assert.equal(homeRoleTapHref({ jobId: "job-1", category: "systems", signedIn: true }), "/jobs?jobId=job-1&category=systems");
  const home = fs.readFileSync(new URL("../app/HomeClient.tsx", import.meta.url), "utf8");
  const modal = fs.readFileSync(new URL("../components/HomeCardModal.tsx", import.meta.url), "utf8");
  assert.match(home, /onOpen=\{\(\) => openHomeCard\(job\.id\)\}/);
  assert.match(home, /homeCardOpensSignupModal\(signedInNow\)/);
  assert.match(home, /openPrompt\(homePrompt\)/);
  assert.match(home, /homeRoleTapHref\(\{ jobId, category: filters\.category, signedIn: signedInNow \}\)/);
  assert.match(home, /<SignupPromptSeed entry=\{homePrompt\}/);
  assert.match(modal, /HOME_CARD_COMPASS_HREF/);
  assert.match(modal, /\/upgrade-faces\/woman-glasses\.jpg/);
  assert.match(modal, /\/upgrade-faces\/woman\.jpg/);
  assert.match(modal, /\/upgrade-faces\/man\.jpg/);
  assert.match(modal, /\/upgrade-faces\/woman-blonde-glasses\.jpg/);
  assert.match(modal, /signupPromptEntry\(\{ source: "home" \}\)/);
  assert.match(modal, /copy\.button/);
  assert.match(modal, /role="dialog"/);
  assert.equal(modal.includes("Loved by"), false);
  assert.equal(modal.includes("10,000"), false);
  assert.equal(modal.includes("Remote Rocketship"), false);
  assert.equal(modal.includes("<form"), false);
  assert.equal(modal.includes("type=\"email\""), false);
  assert.equal(modal.includes("/auth"), false);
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
  assert.match(home, /className="cp-job-stack mt-5"/);
  assert.equal(home.includes("opacity-60"), false);
  assert.equal(home.includes("transition-opacity duration-300"), false);
  assert.match(home, /openCategory\(hub\.slug\)/);
  const actions = home.slice(home.indexOf("mt-6 flex flex-col items-center gap-3"), home.indexOf("<HowYouFind />"));
  assert.match(actions, /showGuestNextRole\(authLoading, hasAccount\)/);
  assert.match(home, /rememberedAccount \|\| signedIn \|\| Boolean\(user \|\| accessToken \|\| profile\?\.email\)/);
  assert.match(actions, /href="\/onboard"/);
  assert.match(actions, /Find your dream job/);
  assert.ok(actions.indexOf("Find your dream job") < actions.indexOf("Browse all jobs"));
  assert.equal(actions.includes("Find my next role"), false);
  assert.match(actions, /href="\/jobs"/);
  assert.equal(actions.includes('signedIn ? "/jobs"'), false);
  assert.equal(home.includes("showMatches"), false);
  assert.equal(home.includes('window.location.assign("/onboard")'), false);
  const openCategory = home.slice(home.indexOf("const openCategory"), home.indexOf("const signedIn"));
  assert.match(openCategory, /category: slug/);
  assert.equal(openCategory.includes("location.assign"), false);
  const searchForm = home.slice(home.indexOf("<form"), home.indexOf("</form>"));
  assert.match(searchForm, /preventDefault\(\)/);
  assert.equal(searchForm.includes("showMatches"), false);
  assert.match(home, /bg-\[#302943\]/);
  assert.match(home, /homeSearchSuggestions\(/);
  assert.match(home, /filterAndSortBoard\(/);
  assert.equal(home.includes("/api/jobs?"), false);
  assert.equal(home.includes("filtersActive ? 280"), false);
  const css = fs.readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /#home-board \.cp-job-card,\s*\.cp-dark-board \.cp-job-card \{\s*background-color: #353050;\s*border-color: #4A4568;/);
  assert.match(css, /#home-board \.cp-job-card:hover,\s*\.cp-dark-board \.cp-job-card:hover,[\s\S]*?background-color: #3C375A;/);
  assert.match(css, /\.cp-filter-panel \{\s*background-color: #221E38;\s*border-color: #3A3554;/);
  assert.match(css, /background-color: #2A2544;/);
  assert.match(css, /background-color: #E5D69E;/);
  assert.match(css, /color: #231F33;/);
  assert.match(css, /color: #C4BED4;/);
  const jobsBoard = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.match(jobsBoard, /cp-jobs-board cp-dark-board overflow-x-clip bg-\[#282241\]/);
  assert.equal(css.includes("#home-board.cp-jobs-board"), false);
  assert.match(css, /--cp-soft-teal: 0 0 0 1px rgba\(15, 118, 110, 0\.28\), 0 0 22px rgba\(13, 148, 136, 0\.34\)/);
  assert.match(css, /#home-board \.cp-home-search,\s*#home-board \.cp-home-search:focus \{[^}]*0 0 18px rgba\(13, 148, 136, 0\.55\)/);
  assert.match(css, /#home-board \.cp-job-card:hover,\s*\.cp-dark-board \.cp-job-card:hover,[\s\S]*?border-color: #0D9488;/);
  assert.match(css, /\.cp-job-card:hover \{[^}]*0 0 0 1px #0F766E/);
  assert.equal(home.includes("exploreHref"), false);
  assert.equal(home.includes("Testimonials"), false);
  assert.match(page, /const preview = cards/);
  assert.match(page, /initialJobs=\{preview\}/);
  assert.equal(page.includes('tier === "guest" ? [] : cards'), false);
  assert.equal(page.includes("HomeFallback"), false);
  assert.equal(page.includes("h-14 rounded-xl bg-slate-100"), false);
  const shell = page.slice(page.indexOf("async function HomeCards"), page.indexOf("export default function HomePage"));
  assert.match(shell, /loadHomeCards\("public"\)/);
  assert.match(shell, /loadCachedHomeBoard\(\)/);
  assert.match(shell, /<Suspense key="home-directory" fallback=\{null\}>\s*<HomeDirectory \/>/);
  assert.match(shell, /<PublishHomeLiveTotal\s+key="home-live-total"/);
  assert.equal(shell.includes("getBoardCatalog"), false);
  assert.equal(shell.includes("<Suspense fallback={<HomeHero"), false);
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

test("homepage cards prefetch the board, and the header does not bulk-prefetch on mount", () => {
  const home = fs.readFileSync(new URL("../app/HomeClient.tsx", import.meta.url), "utf8");
  const nav = fs.readFileSync(new URL("../components/Navbar.tsx", import.meta.url), "utf8");
  const warm = fs.readFileSync(new URL("./warmPage.ts", import.meta.url), "utf8");
  const footer = fs.readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
  assert.match(home, /warmPages\(router, \["\/jobs", HOME_CARD_COMPASS_HREF, \.\.\.ids\.map\(\(id\) => homeRoleBoardHref\(id, filters\.category\)\)\]\)/);
  assert.equal(nav.includes("warmPages"), false);
  assert.equal(nav.includes("HEADER_PREFETCH_HREFS"), false);
  assert.equal(nav.includes("BOARD_PREFETCH_HREFS"), false);
  for (const href of ["/alerts", "/salary-insights", "/jobs", "/categories", "/companies", "/pricing"]) {
    assert.match(warm, new RegExp(`"${href.replace("/", "\\/")}"`));
  }
  assert.match(warm, /PrefetchKind\.FULL/);
  assert.match(footer, /prefetch=\{prefetch\}/);
  assert.equal(footer.includes("prefetch || undefined"), false);
});

test("category chips keep a stack of Systems roles and the other hubs", () => {
  const recent = Array.from({ length: 8 }, (_, index) =>
    role({
      id: `ops-${index}`,
      title: "Business Operations Manager",
      planType: "Standard",
      timestamp: now - index * 86_400_000,
      publishedAt: new Date(now - index * 86_400_000).toISOString(),
    }),
  );
  const systems = Array.from({ length: 6 }, (_, index) => ({
    ...role({
      id: `sys-${index}`,
      title: index % 2 === 0 ? "Business Systems Analyst" : "Sr. Analyst Business Systems",
      planType: "Standard",
      timestamp: now - (40 + index) * 86_400_000,
      publishedAt: new Date(now - (40 + index) * 86_400_000).toISOString(),
    }),
    category: "Systems Design",
  }));
  const others = [
    { id: "deal", title: "Deal Desk Specialist", category: "Marketing & Growth Ops" },
    { id: "auto", title: "Automation Engineer", category: "Automation" },
    { id: "product", title: "Product Operations Manager", category: "Product Management" },
    { id: "chief", title: "Chief of Staff", category: "Executive & Staff" },
  ].map((job, index) => ({
    ...role({
      id: job.id,
      title: job.title,
      planType: "Standard",
      timestamp: now - (80 + index) * 86_400_000,
      publishedAt: new Date(now - (80 + index) * 86_400_000).toISOString(),
    }),
    category: job.category,
  }));
  assert.equal(homeHubsCovered(recent), false);
  assert.equal(
    homeHubsCovered(
      [
        { title: "Business Operations Manager", category: "Operations" },
        { title: "Business Systems Analyst", category: "Systems Design" },
        { title: "Automation Engineer", category: "Automation" },
        { title: "Deal Desk Specialist", category: "Marketing & Growth Ops" },
        { title: "Product Operations Manager", category: "Product Management" },
        { title: "Chief of Staff", category: "Executive & Staff" },
      ],
      1,
    ),
    true,
  );
  const peek = selectHomeCards(recent, "guest", now);
  const pool = homeFilterPool([...recent, ...systems, ...others], peek);
  assert.equal(pool.filter((job) => job.id.startsWith("sys-")).length, 5);
  for (const id of ["deal", "auto", "product", "chief"]) {
    assert.equal(pool.some((job) => job.id === id), true, id);
  }
  for (const card of peek) assert.equal(pool.some((job) => job.id === card.id), true);
  const src = fs.readFileSync(new URL("./homePreview.ts", import.meta.url), "utf8");
  const board = fs.readFileSync(new URL("./publicBoardCatalog.ts", import.meta.url), "utf8");
  assert.match(src, /homeHubsCovered\(pool\)/);
  assert.match(src, /home-cards-v6/);
  assert.match(board, /home-board-shell-v1/);
  assert.match(board, /fillCatalog: false/);
  const shellLoad = board.slice(board.indexOf("fillCatalog = options?.fillCatalog"), board.indexOf("export const loadCachedHomeBoard"));
  assert.match(shellLoad, /if \(!fillCatalog\)/);
  assert.ok(shellLoad.indexOf("if (!fillCatalog)") < shellLoad.indexOf("fillHomeCountSnapshot"));
  assert.equal(src.includes("picked.length >= HOME_STACK_COUNT || batch.length"), false);
});

test("a guest sees the same homepage cards, including a role from the last day", () => {
  assert.deepEqual(
    selectHomeCards(jobs, "guest", now).map((job) => job.id),
    ["elite", "featured", "early", "standard"],
  );
});
