import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { premiumFogHeadline } from "../components/PremiumFogCards";
import { boardStripStats } from "./boardStrip";
import {
  countSnapshotFresh,
  catalogWindow,
  homeBoardFigures,
  parseHomeCountSnapshot,
  resolveHomeBoard,
  snapshotFromCards,
  stampsFromBoard,
} from "./homeBoardCounts";
import { boardFacets, EMPTY_BOARD_FILTERS } from "./boardListQuery";
import { listingsForViewer } from "./listingWindow";

const now = Date.parse("2026-12-03T12:00:00.000Z");
const hour = 60 * 60 * 1000;
const day = 24 * hour;

const early = {
  company: "Northwind",
  publishedAt: new Date(now - 2 * hour).toISOString(),
  origin: "greenhouse",
  title: "RevOps Lead",
};
const employer = {
  company: "Contoso",
  publishedAt: new Date(now - hour).toISOString(),
  origin: "employer",
  title: "Operations Manager",
};
const older = {
  company: "Northwind",
  publishedAt: new Date(now - 3 * day).toISOString(),
  origin: "greenhouse",
  title: "Systems Ops",
};

test("homepage figures match the viewer-visible board", () => {
  const cards = [early, employer, older];
  const stamps = stampsFromBoard(cards);
  for (const tier of ["guest", "registered", "paid"] as const) {
    const visible = listingsForViewer(cards, tier, now);
    const strip = boardStripStats(visible, now);
    assert.deepEqual(homeBoardFigures(stamps, tier, now), { active: strip.active, companies: strip.companies });
  }
  assert.deepEqual(homeBoardFigures(stamps, "guest", now), { active: 3, companies: 2 });
  assert.deepEqual(homeBoardFigures(stamps, "paid", now), { active: 3, companies: 2 });
});

test("the catalog window is the visitor count against the Premium catalog", () => {
  const stamps = stampsFromBoard([early, employer, older]);
  const counted = snapshotFromCards([early, employer, older], now, null, now);
  assert.equal(counted.earlyByCategory?.revops, 1);
  const legacy = { ...counted } as { earlyByCategory?: unknown };
  delete legacy.earlyByCategory;
  assert.equal(parseHomeCountSnapshot(legacy)?.earlyByCategory, null);
  assert.deepEqual(catalogWindow(stamps, "guest", now), { visible: 3, premium: 3 });
  assert.deepEqual(catalogWindow(stamps, "paid", now), { visible: 3, premium: 3 });
});

test("the stored place menu matches the board and leaves Premium-only roles out of the public menu", () => {
  const austin = {
    company: "Northwind",
    title: "Revenue Operations Manager",
    type: "Full-time",
    location: "Austin, TX",
    remotePolicy: "Remote",
    origin: "greenhouse",
    publishedAt: new Date(now - 3 * day).toISOString(),
  };
  const hidden = {
    company: "Contoso",
    title: "Revenue Operations Manager",
    type: "Full-time",
    location: "New York, NY",
    remotePolicy: "Hybrid",
    origin: "greenhouse",
    publishedAt: new Date(now - 2 * hour).toISOString(),
  };
  const counted = snapshotFromCards([austin, hidden], now, null, now);
  const guest = boardFacets(listingsForViewer([austin, hidden], "guest", now), EMPTY_BOARD_FILTERS, now);
  const paid = boardFacets(listingsForViewer([austin, hidden], "paid", now), EMPTY_BOARD_FILTERS, now);
  assert.deepEqual(counted.places?.guest.locations, guest.locations);
  assert.deepEqual(counted.places?.guest.locationCounts, guest.locationCounts);
  assert.deepEqual(counted.places?.guest.locationDepth, guest.locationDepth);
  assert.equal(counted.places?.guest.locationTotal, guest.locationTotal);
  assert.equal(counted.places?.guest.locationTotal, paid.locationTotal);
  assert.ok((counted.places?.guest.locationTotal || 0) >= 2);
  assert.equal(counted.places?.guest.locations[0], "North America");
  assert.equal(counted.places?.guest.locationDepth["United States"], 1);
  assert.equal(counted.places?.guest.locationDepth.Austin, 2);
  assert.equal(JSON.stringify(counted.places?.guest).includes("hidden"), false);

  const legacy = { ...counted } as { places?: unknown };
  delete legacy.places;
  assert.equal(parseHomeCountSnapshot(legacy)?.places, null);
  const restored = parseHomeCountSnapshot(counted);
  assert.deepEqual(restored?.places?.guest.locations, counted.places?.guest.locations);
  assert.equal(restored?.places?.guest.locationCounts.Austin, counted.places?.guest.locationCounts.Austin);

  const page = fs.readFileSync(new URL("../app/(home)/page.tsx", import.meta.url), "utf8");
  const client = fs.readFileSync(new URL("../app/HomeClient.tsx", import.meta.url), "utf8");
  assert.equal(page.includes("getBoardCatalog"), false);
  assert.match(page, /initialLocationMenu=\{initialLocationMenu\}/);
  assert.match(client, /useState<BoardFacets \| null>\(\(\) => facetsFromLocationMenu\(initialLocationMenu\)\)/);
  const jobs = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.match(jobs, /serverPlaceMenuIsCurrent/);
  assert.equal(jobs.includes("boardFacets(facetCatalog, draftBoardFilters).tools"), false);
});

test("company totals use the board's name match", () => {
  const stamps = stampsFromBoard([{ company: "Acme" }, { company: "acme" }, { company: "  " }]);
  assert.deepEqual(homeBoardFigures(stamps, "guest", now), { active: 3, companies: 2 });
});

test("stored stamps still follow the clock after the snapshot is saved", () => {
  const published = new Date(now - 23 * hour).toISOString();
  const stamps = stampsFromBoard([{ company: "A", publishedAt: published, origin: "greenhouse" }]);
  assert.equal(homeBoardFigures(stamps, "guest", now).active, 1);
  assert.equal(homeBoardFigures(stamps, "paid", now).active, 1);
  assert.equal(homeBoardFigures(stamps, "guest", now + 2 * hour).active, 1);
});

test("a fresh snapshot does not load the catalog", async () => {
  const snapshot = snapshotFromCards([early, employer, older], now - 1000, new Date(now - 60_000).toISOString(), now);
  let loaded = false;
  const result = await resolveHomeBoard({
    now,
    sourceUpdatedAt: snapshot.sourceUpdatedAt,
    snapshot,
    tier: "guest",
    loadCards: async () => {
      loaded = true;
      return { cards: [], builtAt: now, sourceUpdatedAt: null };
    },
  });
  assert.equal(loaded, false);
  assert.equal(result.loadedCatalog, false);
  assert.equal(result.active, 3);
  assert.equal(result.companies, 2);
});

test("a stale snapshot loads the catalog once and keeps the new totals", async () => {
  const stale = snapshotFromCards([older], now - 6 * day, new Date(now - 6 * day).toISOString(), now - 6 * day);
  assert.equal(countSnapshotFresh({
    builtAt: stale.builtAt,
    sourceUpdatedAt: stale.sourceUpdatedAt,
    latestSourceUpdatedAt: new Date(now).toISOString(),
    now,
  }), false);
  let calls = 0;
  const result = await resolveHomeBoard({
    now,
    sourceUpdatedAt: new Date(now).toISOString(),
    snapshot: stale,
    tier: "paid",
    loadCards: async () => {
      calls += 1;
      return {
        cards: [early, employer, older],
        builtAt: now,
        sourceUpdatedAt: new Date(now).toISOString(),
      };
    },
  });
  assert.equal(calls, 1);
  assert.equal(result.loadedCatalog, true);
  assert.equal(result.active, 3);
  assert.equal(result.snapshot.stamps.length, 3);
  assert.equal(parseHomeCountSnapshot(result.snapshot)?.stamps.length, 3);
});

test("alerts, salaries, categories, and companies use the same cached public page", () => {
  for (const file of [
    "../app/alerts/page.tsx",
    "../app/salary-insights/page.tsx",
    "../app/salary-insights/[slug]/page.tsx",
    "../app/salary-insights/united-states/page.tsx",
    "../app/salary-insights/united-states/[slug]/page.tsx",
    "../app/categories/page.tsx",
    "../app/categories/[slug]/page.tsx",
    "../app/companies/page.tsx",
  ]) {
    const source = fs.readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(source, /export const revalidate = 300/);
    assert.equal(source.includes("force-dynamic"), false);
    assert.equal(source.includes("viewerTier"), false);
  }
});

test("the homepage reads the count snapshot and leaves the early-access reminder off Premium", () => {
  const page = fs.readFileSync(new URL("../app/(home)/page.tsx", import.meta.url), "utf8");
  assert.equal(page.includes("getBoardCatalog"), false);
  assert.match(page, /loadPublicBoardCountGeneration/);
  assert.match(page, /loadCachedHomeBoard/);
  assert.equal(page.includes("loadHomeBoardSnapshot"), false);
  assert.match(page, /export const revalidate = 300/);
  assert.equal(page.includes("force-dynamic"), false);
  assert.equal(page.includes("viewerTier"), false);

  const catalog = fs.readFileSync(new URL("./publicBoardCatalog.ts", import.meta.url), "utf8");
  assert.match(catalog, /built_at,source_updated_at,counts/);
  assert.equal(catalog.includes('select("payload,built_at,source_updated_at,counts")'), false);
  assert.match(catalog, /The last stored snapshot still has the live headline counts/);
  assert.match(catalog, /loadCachedBoardCatalog\(\)/);
  assert.match(catalog, /A catalog miss must not hide them/);

  const home = fs.readFileSync(new URL("../app/HomeClient.tsx", import.meta.url), "utf8");
  assert.equal(home.includes("You see a new role as soon as it is published."), false);
  assert.equal(home.includes("You see"), false);
  assert.equal(home.includes("CatalogWindowBar"), false);
  assert.match(home, /For candidates/);
  assert.match(home, /Alert for candidates/);
  assert.match(home, /For employers/);
  assert.match(home, /Post a role/);
  assert.match(home, /router\.push\("\/alerts"\)/);
  assert.match(home, /router\.push\("\/hire-talent"\)/);

  const hero = fs.readFileSync(new URL("../components/Hero.tsx", import.meta.url), "utf8");
  const nav = fs.readFileSync(new URL("../components/Navbar.tsx", import.meta.url), "utf8");
  assert.match(hero, /Find my next role/);
  assert.equal(hero.includes("Browse all jobs"), false);
  assert.match(hero, /Compass/);
  assert.equal(hero.includes("Post a job"), false);
  assert.match(nav, /Post a job/);
  assert.match(nav, /href: "\/pricing"/);
  assert.equal(/hidden items-center justify-end[\s\S]{0,400}Post a job/.test(nav), false);
  const sales = fs.readFileSync(new URL("../components/HomeSales.tsx", import.meta.url), "utf8");
  assert.match(sales, /Companies hiring on the board/);
  assert.match(sales, /What CareersPal requires/);
  assert.match(sales, /Strict Operations filter/);
  assert.match(sales, /Click through and fill the compass/);
  const again = sales.slice(sales.indexOf("export function FindRoleAgain"), sales.indexOf("export function HomeFaq"));
  assert.match(again, /text-2xl font-semibold tracking-tight text-white sm:text-3xl/);
  assert.match(again, /cp-teal-halo mt-6 inline-flex h-14/);
  assert.match(again, /href="\/onboard"/);
  assert.match(again, /Find your dream job/);
  assert.equal(again.includes("Find my next role"), false);
  const who = home.slice(home.indexOf('aria-label="Who CareersPal is for"'), home.indexOf("<HomeFaq />"));
  assert.match(who, /cp-teal-halo/);
  assert.match(who, /text-center/);
  assert.match(who, /items-center justify-center/);
  const chip = fs.readFileSync(new URL("../components/HomeCategoryChip.tsx", import.meta.url), "utf8");
  assert.match(chip, /cp-chip-glow/);
  assert.match(sales, /cp-chip-glow/);
  assert.match(sales, /Specialists in their field, hiring for the work you do/);
  assert.match(sales, /grid-cols-5/);
  assert.match(sales, /rotateY\(180deg\)/);
  assert.equal(sales.includes("cp-logo-marquee"), false);
  assert.equal(/other boards/i.test(sales), false);
  assert.match(sales, /A free account gets one email on Tuesday/);
  assert.match(sales, /instant alerts from saved filters/);
  const facts = sales.slice(sales.indexOf("const REQUIREMENTS"), sales.indexOf("function SearchMark"));
  const table = sales.slice(sales.indexOf("export function FactsTable"), sales.indexOf("export function FindRoleAgain"));
  assert.match(facts, /Strict Operations filter/);
  assert.match(facts, /Every role on the board includes the pay the employer published\./);
  assert.match(facts, /Every role is checked through a strict filter before it goes on the board\./);
  assert.match(facts, /Premium gets instant alerts, until the membership ends\. A free account gets one email every Tuesday\./);
  assert.equal(facts.includes("100 positions"), false);
  assert.equal(facts.includes("100%"), false);
  assert.match(table, /CareersPal/);
  assert.match(table, />\s*Other\s*</);
  assert.match(table, /bg-\[#16A34A\]/);
  assert.match(table, /bg-\[#DC2626\]/);
  assert.match(home, /Browse all jobs/);
  assert.equal(home.includes("How we find roles"), false);
  assert.equal(home.includes("We read company boards"), false);
  assert.equal(home.includes("New roles are checked"), false);
  assert.equal(home.includes("You apply first"), false);
  assert.equal(home.includes("Then a short list of Operations roles, with pay."), false);
  assert.equal(sales.includes("Loved by"), false);
  assert.equal(sales.includes("10,000"), false);
  assert.equal(/100% remote/i.test(sales), false);
  const order = [
    'layout="phone"',
    "Browse all jobs",
    "<HowYouFind />",
    "<FactsTable />",
    "<FindRoleAgain />",
    "LogoRow employers",
    "<HomeFaq />",
    "{directory}",
  ];
  let at = -1;
  for (const token of order) {
    const next = home.indexOf(token, at + 1);
    assert.ok(next > at, token);
    at = next;
  }
  assert.equal(home.includes("order-1"), false);
  assert.equal(home.includes("order-2"), false);
  assert.equal(home.includes("PremiumFogCards"), false);
  assert.equal(home.includes("PlanComparison"), false);
  assert.match(sales, /Why look here/);
  assert.match(sales, /Start the compass/);
  assert.match(sales, /Categories and professions with roles on the board/);
  assert.match(sales, /grid grid-cols-2 gap-2/);
  assert.match(sales, /cp-home-offer mt-3 grid grid-cols-2 gap-2/);
  assert.match(sales, /md:grid-cols-2/);
  assert.equal(sales.includes("flex-wrap gap-2"), false);
  assert.match(sales, /bg-\[#282241\] py-16" aria-label="FAQ"/);
  const faq = sales.slice(sales.indexOf("export function HomeFaq"), sales.indexOf("export function StartCompass"));
  assert.equal(faq.includes("Find my next role"), false);
  assert.equal(faq.includes("Find your dream job"), false);
  assert.match(sales, /bg-\[#302943\] px-4 pb-4 pt-16 text-center" aria-label="Start the compass"/);
  assert.match(sales, /bg-\[#302943\] px-4 pb-10" aria-label="Jobs on the board"/);
  assert.match(sales, /bg-\[#282241\] py-16" aria-label="Companies hiring on the board"/);
  assert.match(sales, /bg-\[#302943\] pb-16 pt-6" aria-label="Why look here"/);
  assert.match(sales, /mx-auto max-w-3xl px-4/);
  assert.match(sales, /rounded-md border border-\[#0D9488\] bg-\[#302943\] px-3 py-3/);
  assert.match(sales, /text-\[#6ee7b7\]/);
  assert.match(sales, /Know what it pays\./);
  assert.match(sales, /Built for Ops\./);
  assert.match(sales, /New jobs every day\./);
  const why = sales.slice(sales.indexOf("function WhyLookHere"), sales.indexOf("function HowYouFind"));
  assert.equal(why.includes("Tuesday"), false);
  assert.match(why, /sm:grid-cols-3/);
  assert.match(why, /text-\[#6ee7b7\]/);
  assert.match(why, /shadow-\[0_0_18px_rgba\(13,148,136,0\.35\)\]/);
  assert.match(sales, /border border-\[#e4dff2\] bg-white/);
  assert.match(sales, /border-white\/30 bg-\[#302943\]/);
  const board = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.match(board, /min-w-0 max-w-xl/);
  assert.match(board, /layout="phone"/);
  const footer = fs.readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
  assert.match(footer, /bg-\[#191629\]/);
  assert.match(footer, /lg:grid-cols-4/);
  assert.match(footer, /BrowseColumn title="Role families"/);
  assert.match(footer, /BrowseColumn title="United States"/);
  assert.match(footer, /BrowseColumn title="Professions"/);
  assert.match(footer, /BrowseColumn title="Location, seniority, and pay"/);
  assert.equal(footer.includes("flex flex-wrap gap-x-5 gap-y-2"), false);
  const css = fs.readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.cp-chip-glow:hover/);
  assert.match(css, /\.cp-home-offer \{/);
  assert.match(css, /\.cp-footer-browse \{/);
  const lightText = css.indexOf("#home-board .cp-job-card .text-slate-900");
  const badgeText = css.indexOf("#home-board .cp-job-card .bg-\\[\\#E5D69E\\]");
  assert.ok(lightText > 0 && badgeText > lightText);
  assert.match(css.slice(badgeText, badgeText + 220), /color: #231F33/);
  const directory = fs.readFileSync(new URL("../components/HomeDirectory.tsx", import.meta.url), "utf8");
  assert.match(directory, /\/categories\/\$\{hub\.slug\}/);
  assert.match(directory, /indexableProfessionPages/);
  assert.match(directory, /indexableTitleHubPages/);
  assert.equal(directory.includes("/jobs?"), false);
  assert.match(sales, /How you find a role first/);
  assert.match(sales, /cp-teal-halo/);
  assert.match(sales, /cp-teal-line/);
  const halo = css.indexOf(".cp-teal-halo");
  assert.ok(halo > 0);
  assert.match(css.slice(halo, halo + 320), /#0D9488/);
  assert.match(css.slice(halo, halo + 320), /#0F766E/);
  assert.match(sales, /How does this differ from a general board\?/);
  assert.match(sales, /CareersPal lists Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff\. It is not a general job board\./);
  assert.match(sales, /Where do roles come from\?/);
  assert.match(sales, /From company career boards, and from employers who post a role here\. A listing is checked before it is published\./);
  assert.match(sales, /Are the roles remote\?/);
  assert.match(sales, /Remote and hybrid, as the listing states\. Filter to the one you want\./);
  assert.equal(/onsite/i.test(sales), false);
  assert.match(sales, /What is Premium\?/);
  const premiumAt = sales.indexOf('q: "What is Premium?"');
  const premium = sales.slice(premiumAt, sales.indexOf("] as const;", premiumAt));
  assert.match(premium, /You buy Premium for \$\{formatPremiumUsd\(BOARD_PREMIUM_PRICE\)\} a month or \$\{formatPremiumUsd\(BOARD_PREMIUM_YEARLY_PRICE\)\} a year/);
  assert.match(premium, /instant alerts from saved filters go out until the membership ends/);
  assert.match(premium, /Apply is on the company site/);
  assert.match(premium, /With an upgrade, Apply opens/);
  assert.equal(premium.includes("Apply stays open"), false);
  assert.equal(premium.includes("An upgrade opens the company application"), false);
  assert.equal(premium.includes("What does Apply cost?"), false);
  assert.match(premium, /A free account gets one email on Tuesday/);
  assert.equal(/paid/i.test(premium), false);
  assert.equal(/with Premium/.test(premium), false);
  assert.match(premium, /Every live role stays on the board/);
  assert.equal(/hidden/i.test(premium), false);
  assert.equal(/minutes ago/i.test(sales), false);
  assert.equal(sales.includes("open={index === 0}"), false);
  assert.match(sales, /We search hundreds of companies daily/);
  assert.match(sales, /Each role is checked/);
  assert.match(sales, /Your fast apply alert/);
  assert.equal(/more interviews/i.test(sales), false);
  assert.equal(home.includes('appearance="quiet"'), false);
  assert.match(home, /HOME_STACK_COUNT/);

  const fog = fs.readFileSync(new URL("../components/PremiumFogCards.tsx", import.meta.url), "utf8");
  assert.equal(fog.includes("72 hours"), false);
  assert.equal(premiumFogHeadline(null, null), "Premium sends instant matches from saved filters");
  assert.equal(premiumFogHeadline(3, "RevOps"), "Premium sends instant matches from saved filters");
  assert.equal(premiumFogHeadline(4, "RevOps"), "4 roles in RevOps are on the public board");
  assert.equal(home.includes("earlyCountForCategory"), false);
  assert.equal(fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8").includes("earlyCountForCategory"), false);
  assert.match(fog, /href="\/upgrade"/);
  assert.equal(fog.includes("Tue & Fri"), false);

  const upgrade = fs.readFileSync(new URL("../app/upgrade/page.tsx", import.meta.url), "utf8");
  const premiumFacts = fs.readFileSync(new URL("../components/PremiumFacts.tsx", import.meta.url), "utf8");
  assert.equal(upgrade.includes("Tue & Fri"), false);
  assert.match(upgrade, /Every live role is on the board/);
  assert.match(premiumFacts, /Your membership/);
  assert.match(premiumFacts, /Apply is on the company site/);
  assert.match(premiumFacts, /With an upgrade, Apply opens/);
  assert.equal(premiumFacts.includes("Apply stays the company link"), false);
  assert.equal(premiumFacts.includes("Apply stays open"), false);
  assert.equal(premiumFacts.includes("An upgrade opens the company application"), false);
  assert.equal(premiumFacts.includes("Most members hear back"), false);
  assert.equal(/paid/i.test(premiumFacts), false);
  assert.equal(premiumFacts.includes("one email on Tuesday"), false);
  assert.match(upgrade, /One email on Tuesday/);
  assert.match(upgrade, /instant matches from saved filters/);
  assert.match(upgrade, /layout="upgrade"/);
  assert.match(upgrade, /BOARD_PREMIUM_YEARLY_PRICE/);
  assert.equal(upgrade.includes("After each search"), false);
  assert.equal(upgrade.includes("Before everyone else"), false);
  assert.equal(upgrade.includes("72"), false);
  assert.equal(upgrade.includes("MasterClass"), false);
  assert.match(upgrade, /export const revalidate = 300/);
  assert.equal(upgrade.includes("use client"), false);
  assert.equal(upgrade.includes("Deepgram"), false);
  assert.equal(upgrade.includes("GitLab"), false);
  assert.equal(upgrade.includes("Onebrief"), false);
  assert.equal(upgrade.includes("viewerTier"), false);
  assert.match(upgrade, /checkoutOpen=\{checkoutOpen\}/);

  const choices = fs.readFileSync(new URL("../components/PremiumPlanChoices.tsx", import.meta.url), "utf8");
  assert.match(choices, /const disabled = busy !== null \|\| open === false/);
  assert.equal(choices.includes("loading || open"), false);

  const account = fs.readFileSync(new URL("../app/account/page.tsx", import.meta.url), "utf8");
  assert.equal(account.includes("24 hour early access"), false);
  assert.match(account, /Instant alerts until the membership ends/);
  assert.equal(account.includes("72 hour early access"), false);

  const strip = fs.readFileSync(new URL("../components/BoardStatsStrip.tsx", import.meta.url), "utf8");
  assert.equal(strip.includes("You're seeing new roles first."), false);
  assert.match(strip, /Set alert/);
  assert.match(strip, /Email alert/);

  const bar = fs.readFileSync(new URL("../components/EmailAlertBar.tsx", import.meta.url), "utf8");
  assert.equal(bar.includes("A new match goes to your email right away."), false);
  assert.match(bar, /Set alert/);

  const sql = fs.readFileSync(
    new URL("../supabase/migrations/20261203180000_board_index_counts.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /add column if not exists counts jsonb/);
  const planned = fs.readFileSync(
    new URL("../supabase/migrations/20261230140000_board_index_counts.sql", import.meta.url),
    "utf8",
  );
  assert.match(planned, /add column if not exists counts jsonb/);
  assert.match(planned, /Do not apply/);
});
