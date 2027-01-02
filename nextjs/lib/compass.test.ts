import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import type { Job } from "../types";
import { placeOnboardMenu } from "../components/compass/onboardMenu";
import { publicBoardHeaderStats } from "./boardStrip";
import { EMPTY_BOARD_FILTERS, boardFacets, boardFiltersFromUrl, boardQueryString, filtersFromSearchParams, matchPublicBoard } from "./boardListQuery";
import { BOARD_TOOL_NAMES } from "./postingTools";
import { locationFacet } from "./locationFilter";
import { publicMatchBoard } from "./boardFilterIndex";
import { placeKindLabel } from "./placeCatalog";
import { professionBySlug } from "./professionPages";
import { parseSearchTabFilters, writeCompassTab, defaultSearchTabs } from "./searchTabs";
import {
  COMPASS_DUTIES,
  COMPASS_EMPLOYMENT,
  COMPASS_FLOW,
  COMPASS_MATCH_CARDS,
  COMPASS_OWNERSHIP,
  COMPASS_SKILLS,
  COMPASS_WORK,
  COMPASS_WORK_NATURE,
  COMPASS_SALARY_BANDS,
  compassBoardFilters,
  compassCheckedTitleIds,
  compassCompanyCallsLine,
  compassPatchFromHomeFilters,
  compassTitlesAfterRoleChange,
  compassTitlesForRoles,
  compassRoleForCategory,
  compassJobsHref,
  compassRoleHref,
  COMPASS_SIGNUP_HANDOFF,
  COMPASS_VALUE_NOTE,
  compassBoardOpenLine,
  compassMatchCountLine,
  compassApplyHeadline,
  compassGivenName,
  compassPersonMatchLine,
  compassWelcomeHeadline,
  compassOpenRoleCount,
  compassOpenRoleLine,
  compassMatchJobs,
  compassMoreLabel,
  compassMatchesMoreLine,
  compassMatchesHeading,
  compassPayCount,
  compassPayLine,
  compassValueHeadline,
  compassValueBenefits,
  compassValuePersonalLine,
  compassAccountCatalogLine,
  COMPASS_VALUE_HEADING,
  COMPASS_VALUE_SUBTITLE,
  COMPASS_BLOCKERS,
  COMPASS_ANY_SENIORITY,
  COMPASS_EVERYWHERE,
  compassPlaces,
  compassPlacesFromJobs,
  compassPlaceChoices,
  peekCompassPlaceChoices,
  compassPlaceChoiceLabel,
  compassSpecificLocations,
  emptyCompassAnswers,
  jobMatchesCompassRole,
  parseCompassAnswers,
  serializeCompassAnswers,
} from "./compass";

const now = Date.parse("2026-12-14T16:00:00.000Z");

function job(partial: Partial<Job> & Pick<Job, "id" | "title">): Job {
  return {
    company: "Acme",
    logo: "",
    location: "Remote • United States",
    type: "Full-time",
    salary: "$100k–$140k",
    postedAt: "",
    category: "Operations",
    description: "",
    tags: [],
    remotePolicy: "Remote",
    applyUrl: `https://example.com/jobs/${partial.id}`,
    origin: "greenhouse",
    publishedAt: "2026-11-01T00:00:00.000Z",
    timestamp: Date.parse("2026-11-01T00:00:00.000Z"),
    ...partial,
  };
}

test("matches line uses the person's count and the live board counts", () => {
  const catalog = [
    job({ id: "1", title: "Ops lead", company: "Acme" }),
    job({ id: "2", title: "RevOps", company: "Beta" }),
    job({ id: "3", title: "Systems", company: "Acme" }),
  ];
  const stats = publicBoardHeaderStats(catalog);
  assert.equal(stats.active, catalog.length);
  assert.equal(stats.companies, 2);
  assert.equal(compassPersonMatchLine("Marek", 24), "Marek, we found 24 matches.");
  assert.equal(compassPersonMatchLine("Marek", 1), "Marek, we found 1 match.");
  assert.equal(compassPersonMatchLine("  ", 24), "We found 24 matches.");
  assert.equal(compassPersonMatchLine("a@b.com", 3), "We found 3 matches.");
  assert.equal(compassPersonMatchLine("Marek Halusky", 222), "Marek, we found 222 matches.");
  assert.equal(compassApplyHeadline(), "Let CareersPal search for you.");
  assert.equal(compassWelcomeHeadline("Marek"), "Congratulations, Marek!");
  assert.equal(compassWelcomeHeadline("Marek@careerspal.com"), "Congratulations!");
  assert.equal(compassGivenName("A".repeat(80)), "A".repeat(80));
  assert.equal(compassPersonMatchLine("Marek", 24).includes("560"), false);
  assert.equal(compassBoardOpenLine(catalog), "The whole board is open: 3 roles and 2 companies to browse.");
  assert.equal(
    compassBoardOpenLine([job({ id: "1", title: "Ops lead", company: "Acme" })]),
    "The whole board is open: 1 role and 1 company to browse.",
  );
  assert.equal(compassBoardOpenLine(catalog).includes("560"), false);
  assert.equal(compassBoardOpenLine(catalog).includes("319"), false);
  assert.equal(COMPASS_VALUE_NOTE, "Every live role is on the board. A free account saves one search.");
  assert.equal(compassValueHeadline(["pay"]), "Let CareersPal search for you.");
  assert.equal(compassValueHeadline([]), "Let CareersPal search for you.");
  assert.equal(COMPASS_VALUE_HEADING, "Let CareersPal search for you.");
  assert.equal(COMPASS_VALUE_SUBTITLE, "Your job search doesn't have to be a full-time job.");
  assert.equal(compassValuePersonalLine(["pay"]), "Know what a role pays before you apply.");
  assert.equal(compassValuePersonalLine([]), null);
  assert.equal(compassValueBenefits(["pay"])[1]?.text, "Know what a role pays before you apply.");
  assert.equal(compassValueBenefits([])[0]?.text, "Discover new roles directly from company career pages.");
  assert.equal(compassAccountCatalogLine(3), "Matching your preferences from 3 active roles.");
  assert.deepEqual(
    COMPASS_BLOCKERS.map((item) => item.label),
    [
      "Too many irrelevant job listings",
      "Salaries are rarely disclosed",
      "Spending hours searching for jobs",
      "Difficulty finding relevant Ops roles",
      "Missing new opportunities",
    ],
  );
  const source = fs.readFileSync(new URL("./compass.ts", import.meta.url), "utf8");
  assert.equal(source.includes("560"), false);
  assert.equal(source.includes("319"), false);
  assert.match(source, /publicBoardHeaderStats\(jobs\)/);
  assert.equal(compassOpenRoleCount(catalog), stats.active);
  assert.equal(compassOpenRoleLine(catalog), "from 3 open roles");
  assert.equal(compassOpenRoleLine(catalog).includes("560"), false);
});

test("each compass step has its own URL", () => {
  const paths = COMPASS_FLOW.map((step) => step.path);
  assert.equal(new Set(paths).size, paths.length);
  assert.equal(COMPASS_FLOW[0].path, "/onboard");
  assert.equal(COMPASS_FLOW.every((step) => step.path === "/onboard" || step.path.startsWith("/onboard/")), true);
  assert.equal(/compass/i.test(COMPASS_FLOW[0].title), false);
  assert.deepEqual(
    COMPASS_WORK.map((item) => item.id),
    ["remote", "hybrid"],
  );
  assert.equal(COMPASS_FLOW.find((step) => step.id === "work")?.description.includes("office"), false);
  assert.equal(COMPASS_FLOW.find((step) => step.id === "start")?.title, "Let's find your dream job");
  assert.equal(COMPASS_FLOW.find((step) => step.id === "location")?.skip, true);
  assert.equal(COMPASS_FLOW.find((step) => step.id === "account")?.skip, false);
  assert.deepEqual(
    COMPASS_FLOW.map((step) => step.id),
    ["open", "start", "work", "seniority", "salary", "pay", "location", "role", "ready", "looking", "applied", "board", "value", "finding", "account", "name", "matches", "benefits", "premium", "welcome"],
  );
});

test("salary bands are the board floors from $60k", () => {
  assert.deepEqual(COMPASS_SALARY_BANDS, [60000, 80000, 100000, 120000]);
  const find = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.match(find, /\$60k\+/);
  assert.match(find, /value: 60000/);
  assert.match(find, /value: 80000/);
  assert.match(find, /value: 100000/);
  assert.match(find, /value: 120000/);
});

test("answers round-trip and drop unknown values", () => {
  const saved = serializeCompassAnswers({
    work: ["remote", "hybrid", "remote"],
    seniority: "senior",
    salaryMin: 80000,
    locations: ["United States", "Austin"],
    roles: ["deal-desk", "revops"],
    looking: "weeks",
    applied: "none",
  });
  assert.deepEqual(parseCompassAnswers(saved), {
    work: ["remote", "hybrid"],
    seniority: "senior",
    salaryMin: 80000,
    locations: ["United States", "Austin"],
    roles: ["deal-desk", "revops"],
    looking: "weeks",
    applied: "none",
    blockers: [],
    tools: [],
    employment: [],
    duties: [],
    skills: [],
    workNature: [],
    ownership: [],
  });
  assert.deepEqual(parseCompassAnswers('{"work":["office","remote"]}').work, ["remote"]);
  assert.deepEqual(parseCompassAnswers('{"salaryMin":70000,"seniority":"forever","roles":["unsure","revops"]}'), {
    work: [],
    seniority: null,
    salaryMin: null,
    locations: [],
    roles: ["unsure"],
    looking: null,
    applied: null,
    blockers: [],
    tools: [],
    employment: [],
    duties: [],
    skills: [],
    workNature: [],
    ownership: [],
  });
  assert.equal(compassPayLine(12, 80000).includes("%"), false);
  assert.equal(parseCompassAnswers('{"seniority":"5-10"}').seniority, "senior");
  assert.equal(parseCompassAnswers('{"seniority":"20-plus"}').seniority, "director");
});

test("the pay line is a count, never a percentage", () => {
  assert.equal(compassPayLine(12, 80000), "12 public roles list a starting salary of $80k or more.");
  assert.equal(compassPayLine(1, 60000), "1 public role lists a starting salary of $60k or more.");
  assert.equal(compassPayLine(0, 120000), "No public roles list a starting salary of $120k or more.");
  assert.equal(compassPayLine(40, null), "40 public roles are on the board.");
  assert.equal(compassMatchCountLine(4), "4 public roles match.");
  assert.equal(compassMoreLabel(9, 3), "+ 6 more");
  assert.equal(compassMoreLabel(3, 3), null);
  assert.equal(compassMatchesMoreLine(22, 4), "+ 18 more matching roles");
  assert.equal(compassMatchesMoreLine(5, 4), "+ 1 more matching role");
  assert.equal(compassMatchesMoreLine(4, 4), null);
  assert.equal(compassMatchesHeading("Marek"), "Marek, your next opportunity is closer.");
  assert.equal(compassMatchesHeading(""), "Your next opportunity is closer.");
});

test("role titles stay on the option that names them", () => {
  assert.equal(jobMatchesCompassRole({ title: "Revenue Operations Manager" }, "revops"), true);
  assert.equal(jobMatchesCompassRole({ title: "Revenue Operations Manager" }, "sales-ops"), false);
  assert.equal(jobMatchesCompassRole({ title: "Deal Desk Analyst" }, "deal-desk"), true);
  assert.equal(jobMatchesCompassRole({ title: "Deal Desk Analyst" }, "revops"), false);
  assert.equal(jobMatchesCompassRole({ title: "Director of Operations" }, "operations"), true);
  assert.equal(jobMatchesCompassRole({ title: "Director of Operations" }, "bizops"), false);
  assert.equal(jobMatchesCompassRole({ title: "Business Operations Manager" }, "bizops"), true);
  assert.equal(jobMatchesCompassRole({ title: "Business Operations Manager" }, "operations"), false);
  assert.equal(jobMatchesCompassRole({ title: "Strategy & Operations Lead" }, "strategy-and-operations"), true);
  assert.equal(jobMatchesCompassRole({ title: "Strategy & Operations Lead" }, "operations"), false);
  assert.equal(jobMatchesCompassRole({ title: "Product Operations Manager" }, "product-ops"), true);
  assert.equal(jobMatchesCompassRole({ title: "Sales Operations Manager" }, "sales-ops"), true);
  assert.equal(jobMatchesCompassRole({ title: "Marketing Ops Lead" }, "marketing-ops"), true);
  assert.equal(jobMatchesCompassRole({ title: "Business Systems Analyst" }, "business-systems"), true);
  assert.equal(jobMatchesCompassRole({ title: "Chief of Staff" }, "chief-of-staff"), true);
});

test("the embedded matches board keeps the same roles as the catalog", () => {
  const jobs = [
    job({ id: "product", title: "Product Operations Manager", salary: "$90k–$120k", company: "Northwind" }),
    job({ id: "rev", title: "Revenue Operations Manager", salary: "$100k–$130k", company: "Contoso", remotePolicy: "Hybrid", location: "Hybrid • United States" }),
    job({ id: "low", title: "Junior Operations Analyst", salary: "$40k–$55k" }),
    job({ id: "dup", title: "Product Operations Manager", salary: "$95k–$125k", company: "Northwind", applyUrl: "https://example.com/jobs/product" }),
    job({
      id: "body",
      title: "Product Operations Lead",
      salary: "$110k–$140k",
      description: "A long posting body that must not change the match.",
      preview: ["Own the weekly review"],
      companyDescription: "Not on the card.",
    }),
  ];
  const answers = parseCompassAnswers({
    work: ["remote", "hybrid"],
    salaryMin: 60000,
    locations: ["North America"],
    roles: ["product-ops", "revops"],
  });
  const embedded = publicMatchBoard(jobs, now);
  assert.equal(embedded.some((item) => item.description), false);
  assert.equal(embedded.some((item) => item.preview?.length), false);
  assert.equal("applyUrl" in (embedded.find((item) => item.id === "product") || {}), false);
  assert.equal(JSON.stringify(embedded).includes("https://example.com/jobs/product"), false);
  assert.deepEqual(
    compassMatchJobs(embedded, answers, now).map((item) => item.id),
    compassMatchJobs(jobs, answers, now).map((item) => item.id),
  );
  const started = Date.now();
  const wide = Array.from({ length: 560 }, (_, index) =>
    job({
      id: `wide-${index}`,
      title: index % 2 === 0 ? "Product Operations Manager" : "Revenue Operations Manager",
      company: `Company ${index % 30}`,
      salary: "$90k–$120k",
      applyUrl: `https://example.com/jobs/wide-${index}`,
    }),
  );
  const matched = compassMatchJobs(publicMatchBoard(wide, now), answers, now);
  const elapsed = Date.now() - started;
  assert.equal(matched.length, 560);
  assert.ok(elapsed < 400, `match took ${elapsed}ms`);
});

test("matches read the cached public board", () => {
  const page = fs.readFileSync(new URL("../app/onboard/[step]/page.tsx", import.meta.url), "utf8");
  const screen = fs.readFileSync(new URL("../components/compass/CompassScreen.tsx", import.meta.url), "utf8");
  assert.match(page, /export const revalidate = 300/);
  assert.equal(page.includes("force-dynamic"), false);
  assert.match(page, /publicMatchBoard/);
  assert.match(page, /step\.id !== "matches"/);
  assert.match(screen, /spinning=\{searching\}/);
  assert.match(screen, /initialBoard === null/);
  assert.match(screen, /mx-auto mt-10 h-16 w-16 text-\[#5eead4\]" spinning/);
  assert.equal(screen.includes("compassPlaceChoices"), true);
  assert.equal(screen.includes("peekCompassPlaceChoices"), true);
  assert.match(screen, /step\.id === "pay"[\s\S]*compassPlaceChoices\(catalog\)/);
});

test("matches use salary, work mode, place, seniority, and role, and skip the 72-hour window", () => {
  const jobs = [
    job({ id: "rev", title: "Senior Revenue Operations Manager", salary: "$120k–$150k" }),
    job({ id: "deal", title: "Deal Desk Analyst", salary: "$90k–$110k", location: "Remote • Canada", remotePolicy: "Remote" }),
    job({ id: "low", title: "Junior Operations Analyst", salary: "$50k–$70k" }),
    job({ id: "office", title: "Operations Manager", location: "Austin, United States", remotePolicy: "", salary: "$110k–$130k" }),
    job({
      id: "early",
      title: "RevOps Manager",
      salary: "$130k–$160k",
      publishedAt: "2026-12-14T14:00:00.000Z",
      timestamp: Date.parse("2026-12-14T14:00:00.000Z"),
    }),
    job({
      id: "employer",
      title: "Director of Operations",
      origin: "employer",
      publishedAt: "2026-12-14T14:00:00.000Z",
      location: "Hybrid • United States",
      remotePolicy: "Hybrid",
      salary: "$140k–$180k",
    }),
  ];

  const seniorRemote = compassMatchJobs(
    jobs,
    { work: ["remote"], seniority: "manager", salaryMin: 80000, locations: ["United States"], roles: ["revops"], looking: null, applied: null },
    now,
  );
  assert.deepEqual(seniorRemote.map((item) => item.id), ["early", "rev"]);

  const pay = compassPayCount(jobs, 80000, now);
  assert.equal(pay, compassMatchJobs(jobs, { ...parseCompassAnswers(null), salaryMin: 80000 }, now).length);
  assert.equal(compassPayCount(jobs, null, now), compassMatchJobs(jobs, parseCompassAnswers(null), now).length);
  assert.ok(pay > 0);
  assert.ok(pay <= compassPayCount(jobs, null, now));

  const officeIgnored = compassMatchJobs(jobs, parseCompassAnswers('{"work":["office"]}'), now);
  assert.equal(officeIgnored.some((item) => item.id === "office"), true);
  assert.equal(officeIgnored.some((item) => item.id === "rev"), true);

  const starting = compassMatchJobs(jobs, { ...parseCompassAnswers(null), roles: ["unsure"] }, now);
  assert.equal(starting[0]?.id, "low");
  assert.equal(starting.some((item) => item.id === "early"), true);

  const everywhere = compassMatchJobs(jobs, { ...parseCompassAnswers(null), locations: [COMPASS_EVERYWHERE] }, now);
  assert.equal(everywhere.some((item) => item.id === "deal"), true);
  assert.equal(everywhere.some((item) => item.id === "rev"), true);
  const everywhereDropped = compassMatchJobs(
    jobs,
    { ...parseCompassAnswers(null), locations: [COMPASS_EVERYWHERE, "Canada"] },
    now,
  );
  assert.equal(everywhereDropped.some((item) => item.id === "deal"), true);
  assert.equal(everywhereDropped.some((item) => item.id === "rev"), false);
  assert.deepEqual(compassSpecificLocations(["Everywhere", "Austin"]), ["Austin"]);
});

test("a homepage search starts Compass with the fields it already asks for", () => {
  const patch = compassPatchFromHomeFilters({
    query: "deal desk",
    location: "United States",
    category: "revops",
    workMode: "Remote",
    seniority: "senior",
    salaryMin: 90000,
  });
  assert.deepEqual(patch.work, ["remote"]);
  assert.equal(patch.seniority, "senior");
  assert.equal(patch.salaryMin, 80000);
  assert.deepEqual(patch.locations, ["United States"]);
  assert.deepEqual(patch.roles, ["revops", "deal-desk"]);
  assert.equal(compassRoleForCategory("systems"), "business-systems");
  assert.equal(compassRoleForCategory("automation"), null);
  const hero = fs.readFileSync(new URL("../components/Hero.tsx", import.meta.url), "utf8");
  assert.equal(hero.includes('href="/jobs"'), false);
});

test("saved answers become the jobs-board filters", () => {
  const href = compassJobsHref({
    work: ["remote"],
    seniority: "senior",
    salaryMin: 100000,
    locations: ["United States"],
    roles: ["deal-desk"],
    looking: null,
    applied: null,
  });
  const params = new URLSearchParams(href.split("?")[1]);
  assert.equal(params.get("workMode"), "Remote");
  assert.equal(params.get("seniority"), "senior");
  assert.equal(params.get("salaryMin"), "100000");
  const allPlaces = compassJobsHref({
    work: [],
    seniority: null,
    salaryMin: null,
    locations: [COMPASS_EVERYWHERE],
    roles: [],
    looking: null,
    applied: null,
  });
  assert.equal(allPlaces.includes("location="), false);
  assert.equal(params.get("location"), "United States");
  assert.equal(params.get("category"), "revops");
  assert.equal(params.get("query"), "deal desk");
  assert.equal(params.get("limit"), null);
  assert.equal(params.get("tab"), "compass");
  const roleHref = compassRoleHref(
    {
      work: ["remote"],
      seniority: "senior",
      salaryMin: 100000,
      locations: ["United States"],
      roles: ["deal-desk"],
      looking: null,
      applied: null,
    },
    "role-1",
  );
  const roleParams = new URLSearchParams(roleHref.split("?")[1]);
  assert.equal(roleParams.get("workMode"), "Remote");
  assert.equal(roleParams.get("query"), "deal desk");
  assert.equal(roleParams.get("jobId"), "role-1");
  assert.equal(compassRoleHref(parseCompassAnswers(null), "role-1"), "/jobs?tab=compass&jobId=role-1");
  assert.equal(compassBoardFilters(parseCompassAnswers(null)).workMode, "All");
  const many = new URLSearchParams(
    compassJobsHref({
      work: ["hybrid", "remote"],
      seniority: "senior",
      salaryMin: 80000,
      locations: ["United States", "Canada"],
      roles: ["deal-desk", "sales-ops"],
      looking: null,
      applied: null,
    }).split("?")[1],
  );
  assert.equal(many.get("workMode"), "Remote,Hybrid");
  assert.equal(many.get("location"), "United States || Canada");
  assert.equal(many.get("category"), "revops");
  assert.equal(many.get("query"), "deal desk || sales op");
  assert.equal(many.get("salaryMin"), "80000");
  const painted = boardFiltersFromUrl(EMPTY_BOARD_FILTERS, many.toString());
  assert.equal(painted?.workMode, "Remote,Hybrid");
  assert.equal(painted?.location, "United States || Canada");
  assert.equal(painted?.category, "revops");
  assert.equal(painted?.query, "deal desk || sales op");
  assert.equal(painted?.salaryMin, 80000);
  assert.equal(painted?.seniority, "senior");
  assert.equal(boardFiltersFromUrl(EMPTY_BOARD_FILTERS, ""), null);
  assert.equal(boardFiltersFromUrl({ ...EMPTY_BOARD_FILTERS, category: "operations" }, "workMode=Remote", "operations")?.category, "operations");
});

test("onboard places match the jobs location filter, in the same order", () => {
  const options = [
    { label: "North America", kind: "region" as const },
    { label: "United States", kind: "country" as const },
    { label: "Canada", kind: "country" as const },
    { label: "Germany", kind: "country" as const },
    { label: "Austin", kind: "city" as const },
    { label: "London", kind: "city" as const },
    { label: "germany", kind: "country" as const },
  ];
  assert.deepEqual(
    compassPlaces(options).map((item) => item.label),
    ["North America", "United States", "Canada", "Germany", "Austin", "London"],
  );
  const jobs = [
    job({ id: "us", title: "Operations Manager", location: "Remote • United States" }),
    job({ id: "city", title: "Operations Manager", location: "Austin, United States", remotePolicy: "" }),
    job({ id: "de", title: "Operations Manager", location: "Berlin, Germany" }),
    job({ id: "ie", title: "Operations Manager", location: "Dublin, Ireland" }),
    job({ id: "fr", title: "Operations Manager", location: "Paris, France" }),
    job({ id: "es", title: "Operations Manager", location: "Madrid, Spain" }),
    job({ id: "se", title: "Operations Manager", location: "Stockholm, Sweden" }),
    job({ id: "pl", title: "Operations Manager", location: "Warsaw, Poland" }),
    job({ id: "in", title: "Operations Manager", location: "Bengaluru, India" }),
    job({ id: "sg", title: "Operations Manager", location: "Singapore" }),
    job({ id: "au", title: "Operations Manager", location: "Sydney, Australia" }),
    job({ id: "nz", title: "Operations Manager", location: "Auckland, New Zealand" }),
  ];
  const menu = locationFacet(jobs);
  const labels = menu.options.map((item) => item.label);
  assert.deepEqual(compassPlacesFromJobs(jobs, now).map((item) => item.label), labels);
  assert.deepEqual(boardFacets(jobs, EMPTY_BOARD_FILTERS, now).locations, labels);
  for (const label of ["Europe", "Ireland", "Germany", "France", "Spain", "Sweden", "Poland", "Asia", "India", "Singapore", "Oceania", "Australia", "New Zealand"]) {
    assert.equal(labels.includes(label), true, label);
  }
  const choices = compassPlaceChoices(jobs, now);
  assert.deepEqual(
    choices.map((item) => item.label),
    labels,
  );
  assert.equal(choices.find((item) => item.label === "Germany")?.count, menu.counts.Germany);
  assert.equal(choices.every((item) => item.value === item.label), true);
  assert.equal(peekCompassPlaceChoices(jobs), choices);
  assert.equal(compassPlaceChoices(jobs, now), choices);
  const twins = compassPlaceChoices(
    [
      job({ id: "cam-us", title: "Operations Manager", location: "Cambridge, United States", remotePolicy: "Hybrid" }),
      job({ id: "cam-uk", title: "Operations Manager", location: "Cambridge, United Kingdom", remotePolicy: "Hybrid" }),
      job({ id: "austin", title: "Operations Manager", location: "Austin, United States", remotePolicy: "Hybrid" }),
    ],
    now,
  );
  assert.equal(twins.some((item) => item.label === "Austin"), true);
  assert.equal(twins.some((item) => item.label === "Cambridge"), false);
  assert.deepEqual(
    twins.filter((item) => item.label.startsWith("Cambridge")).map((item) => item.label).sort(),
    ["Cambridge, United Kingdom", "Cambridge, United States"],
  );
  assert.equal(
    compassPlaceChoiceLabel(
      { label: "Cambridge", kind: "city", country: "United States" },
      [
        { label: "Cambridge", kind: "city", country: "United States" },
        { label: "Cambridge", kind: "city", country: "United Kingdom" },
      ],
    ),
    "Cambridge, United States",
  );
  const filters = fs.readFileSync(new URL("../components/CompactBoardFilters.tsx", import.meta.url), "utf8");
  assert.match(filters, /LOCATION_MENU_ROWS = 6/);
  assert.match(filters, /maxHeight: LOCATION_MENU_ROWS \* LOCATION_ROW_PX/);
  assert.match(filters, /open === "category"[\s\S]*max-h-56/);
});

test("compass copy does not invent a hidden-job market", () => {
  const files = [
    "../lib/compass.ts",
    "../components/compass/CompassScreen.tsx",
    "../app/onboard/page.tsx",
    "../app/onboard/[step]/page.tsx",
  ];
  const banned = [/30%/, /100,000/, /Forbes/i, /Harvard/i, /72%\s*off/i, /14-day/i, /countdown/i, /coupon/i, /testimonial/i];
  for (const file of files) {
    const source = fs.readFileSync(new URL(file, import.meta.url), "utf8");
    for (const pattern of banned) assert.equal(pattern.test(source), false, `${file} ${pattern}`);
  }
  const hero = fs.readFileSync(new URL("../components/Hero.tsx", import.meta.url), "utf8");
  assert.match(hero, /href="\/onboard"/);
  const screen = fs.readFileSync(new URL("../components/compass/CompassScreen.tsx", import.meta.url), "utf8");
  const openPage = fs.readFileSync(new URL("../app/onboard/page.tsx", import.meta.url), "utf8");
  assert.match(openPage, /Find your next role — CareersPal/);
  assert.equal(openPage.includes("Career Compass"), false);
  const globe = fs.readFileSync(new URL("../components/compass/GlobeGround.tsx", import.meta.url), "utf8");
  assert.match(globe, /cp-globe-dot/);
  assert.match(globe, /cp-globe-turn/);
  assert.match(screen, /function HomeBrand/);
  assert.match(screen, /<BrandMark/);
  const footer = fs.readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
  assert.match(footer, /<Link href="\/"[\s\S]*?<BrandMark/);
  const nav = fs.readFileSync(new URL("../components/Navbar.tsx", import.meta.url), "utf8");
  assert.match(nav, /aria-label="CareersPal home"/);
  assert.match(screen, /GlobeGround turn/);
  assert.match(screen, /data-start-phase/);
  assert.match(screen, /data-start-phase/);
  assert.match(screen, /href=\{next\?\.path \|\| "\/onboard\/start"\}/);
  assert.equal(screen.includes("Career Compass"), false);
  assert.match(screen, /GlobeGround/);
  assert.match(screen, /OnboardMultiSelect/);
  assert.match(screen, /placeholderMore="Add another location\.\.\."/);
  assert.match(screen, /COMPASS_EVERYWHERE/);
  assert.match(screen, /name="Role"/);
  assert.equal(screen.includes("popularOnFocus"), false);
  const locationPicker = screen.slice(screen.indexOf('name="Location"'), screen.indexOf('name="Role"'));
  assert.match(locationPicker, /COMPASS_EVERYWHERE/);
  assert.equal(locationPicker.includes("popular:"), false);
  assert.equal(locationPicker.includes("popularCities"), false);
  assert.equal(locationPicker.includes('kind !== "city"'), false);
  assert.equal(locationPicker.includes("placeKindLabel"), false);
  assert.equal(locationPicker.includes("hint:"), false);
  assert.equal(locationPicker.includes("count:"), false);
  assert.equal(screen.includes("placeKindLabel"), false);
  const menu = fs.readFileSync(new URL("../components/compass/OnboardMultiSelect.tsx", import.meta.url), "utf8");
  const menuPlace = fs.readFileSync(new URL("../components/compass/onboardMenu.ts", import.meta.url), "utf8");
  assert.match(menu, /createPortal/);
  assert.match(menuPlace, /ONBOARD_MENU_MAX = 276/);
  assert.match(menu, /maxHeight: box\.maxHeight/);
  assert.match(menu, /Escape/);
  assert.match(menu, /setQuery\(""\)/);
  assert.match(menu, /setOpen\(false\)/);
  assert.match(menu, /!selected\.includes\(item\.id\)/);
  assert.equal(menu.includes("cp-compass-picks"), false);
  assert.equal(screen.includes("absolute inset-x-0 top-full"), false);
  assert.match(screen, /COMPASS_BOARD_HEADING/);
  assert.match(fs.readFileSync(new URL("./compass.ts", import.meta.url), "utf8"), /What makes your job search frustrating\?/);
  assert.equal(screen.includes("flooded with applicants"), false);
  const boardCopy = screen.slice(screen.indexOf('step.id === "board"'), screen.indexOf("matchesOnScreen"));
  assert.equal(boardCopy.includes("11.99"), false);
  assert.equal(boardCopy.includes("formatPremiumUsd"), false);
  assert.equal(boardCopy.includes("CompanyMarks"), false);
  assert.equal(boardCopy.includes("CompanyLogo"), false);
  assert.equal(screen.includes('aria-label="LinkedIn"'), false);
  assert.equal(screen.includes('aria-label="Indeed"'), false);
  assert.equal(screen.includes('aria-label="Notion"'), false);
  assert.equal(screen.includes("NotionMark"), false);
  assert.equal(screen.includes("function CrowdBoards"), false);
  assert.match(menu, /pointerdown/);
  assert.match(screen, /Skip or leave this empty to include every role/);
  assert.match(screen, /step\.id === "location" \? "places"/);
  assert.match(screen, /\[answers, boardQuery, ready, step\.id, initialBoard\]/);
  assert.equal(screen.includes("absolute left-0 right-0 z-20"), false);
  assert.match(screen, /function CompassHeader/);
  assert.match(screen, /<header className="cp-compass-header absolute left-0 top-0 z-40/);
  const flow = screen.slice(screen.indexOf('if (step.id === "open")'), screen.indexOf("function useHoldScroll"));
  assert.equal(flow.includes("HomeBrand"), false);
  assert.equal(flow.includes("cp-compass-panel"), false);
  assert.match(screen, /function OnboardFrame[\s\S]*<CompassHeader \/>/);
  assert.equal(/Under 3 years/.test(fs.readFileSync(new URL("../lib/compass.ts", import.meta.url), "utf8")), false);
  assert.match(screen, /data-hide-site-footer/);
  assert.match(screen, /data-compass-fit/);
  assert.match(screen, /const matchesOnScreen = step.id === "matches" \|\| step.id === "account"/);
  assert.equal(COMPASS_MATCH_CARDS, 4);
  assert.match(screen, /setJobs\(matched\.slice\(0, COMPASS_MATCH_CARDS\)\)/);
  assert.match(screen, /const visibleJobs = jobs;/);
  const moreBlock = screen.slice(screen.indexOf('step.id === "matches" && more'), screen.indexOf('step.id === "account" ? ('));
  assert.equal(moreBlock.includes("href={jobsHref}"), false);
  assert.equal(moreBlock.includes("<Link"), false);
  assert.equal(moreBlock.includes("openRole"), false);
  const matchesTail = screen.slice(screen.indexOf("visibleJobs.map"), screen.indexOf("function PremiumOffer"));
  const cardsAt = matchesTail.indexOf("visibleJobs.map");
  const moreAt = matchesTail.indexOf("{more}");
  const continueAt = matchesTail.indexOf("Continue →");
  assert.ok(cardsAt >= 0 && moreAt > cardsAt && continueAt > moreAt);
  assert.match(matchesTail, /href="\/onboard\/benefits"[\s\S]*Continue →/);
  assert.equal(matchesTail.includes("/upgrade"), false);
  assert.equal(matchesTail.includes("Browse matches"), false);
  assert.equal(matchesTail.includes("See Premium for matching"), false);
  assert.match(screen, /hideApply/);
  assert.match(fs.readFileSync(new URL("../components/HomePreviewCard.tsx", import.meta.url), "utf8"), /cp-compass-card-chevron/);
  assert.match(screen, /cp-onboard-paywall/);
  assert.match(screen, /compassOnboard/);
  assert.match(screen, /JobDetailPanel/);
  assert.match(screen, /step\.id === "matches" \? "cp-compass-can-scroll"/);
  assert.match(screen, /href=\{compassRoleHref\(answers, job\.id\)\}/);
  assert.match(screen, /onOpen=\{\(\) => setOpenJobId\(job\.id\)\}/);
  assert.match(screen, /rememberSignupHandoff\(\);\s*warmPage\(router, COMPASS_SIGNUP_HANDOFF\);\s*router\.push\("\/onboard\/account"\)/);
  assert.match(screen, /from: registerFrom\(\)/);
  assert.match(screen, /return COMPASS_SIGNUP_HANDOFF;/);
  assert.match(screen, /sessionStorage\.removeItem\(COMPASS_OPEN_KEY\)/);
  assert.match(screen, /router\.replace\(COMPASS_SIGNUP_HANDOFF\)/);
  assert.equal(screen.includes("View job"), false);
  assert.equal(screen.includes("Last steps"), false);
  assert.equal(screen.includes("Save my matches"), false);
  assert.equal(screen.includes("Last step, see Premium"), false);
  assert.equal(screen.includes('href="/upgrade?feature=matching"'), false);
  assert.match(screen, /href="\/onboard\/benefits"/);
  assert.match(screen, /href="\/onboard\/premium"/);
  assert.match(screen, /I&apos;m Ready/);
  assert.equal(screen.includes("See Premium for matching"), false);
  assert.equal(screen.includes("Keep browsing for free"), false);
  assert.match(screen, /Continue browsing for free/);
  assert.match(screen, /COMPASS_PREMIUM_HEADING/);
  assert.match(screen, /COMPASS_PREMIUM_BODY/);
  assert.match(screen, /COMPASS_VALUE_HEADING/);
  assert.match(screen, /your search doesn't have to stop here/);
  assert.match(screen, /Example Premium notification/);
  assert.equal(screen.includes("Your membership"), false);
  assert.equal(screen.includes("This only picks the next sentence"), false);
  assert.match(screen, /Choose any that apply\./);
  assert.match(screen, /COMPASS_BOARD_HINT/);
  assert.match(fs.readFileSync(new URL("./compass.ts", import.meta.url), "utf8"), /Select what applies to you\./);
  assert.match(screen, /Instant matching alerts/);
  assert.match(screen, /Get notified when new matching jobs are added\./);
  assert.match(screen, /Follow your favorite companies/);
  assert.match(screen, /Track unlimited companies with Premium\./);
  assert.match(screen, /Direct application links/);
  assert.match(screen, /Apply on the employer's website\./);
  assert.equal(screen.includes("Stop searching. Start discovering."), false);
  assert.equal(screen.includes("Instant matching job alerts"), false);
  assert.equal(screen.includes("Get instant email alerts"), false);
  assert.equal(screen.includes("With an upgrade, you can apply directly"), false);
  assert.equal(screen.includes("Apply directly and get instant alerts"), false);
  assert.match(screen, /View my matches/);
  assert.match(screen, /Confirming your payment/);
  assert.match(screen, /href=\{jobsHref\} onClick=\{\(\) => markCompassSearchPending\(\)\} className=\{`\$\{LIT_BUTTON\} mt-4`\}>\s*Continue/);
  assert.equal(screen.includes("View my matches →"), false);
  assert.match(screen, /stepId === "benefits"\) return 84/);
  assert.match(screen, /stepId === "premium"\) return 93/);
  assert.match(screen, /stepId === "welcome"\) return 100/);
  assert.match(screen, /cancelTo="\/onboard\/premium\?feature=matching"/);
  assert.match(screen, /border border-white\/55/);
  assert.match(screen, /compassMatchesHeading\(profile\?\.name \|\| ""\)/);
  assert.match(screen, /compassMatchesMoreLine\(total, visibleJobs\.length\)/);
  assert.match(screen, /function IslandMark/);
  assert.match(screen, /item\.id === "matches"/);
  assert.match(screen, /cp-compass-island/);
  assert.equal(screen.includes("compassLiveBoardLine"), false);
  assert.equal(screen.includes("jobs match your search"), false);
  assert.equal(screen.includes("Browse roles for free"), false);
  assert.match(screen, /COMPASS_VALUE_HEADING/);
  assert.match(screen, /COMPASS_VALUE_SUBTITLE/);
  assert.match(screen, /COMPASS_VALUE_PROCESS/);
  assert.match(screen, /compassValueBenefits/);
  assert.match(screen, /Find my matches →/);
  assert.match(screen, /cp-value-step text-left/);
  assert.match(screen, /data-value-icon=\{VALUE_POINT_ICONS\[index\]\}/);
  assert.match(screen, /VALUE_POINT_ICONS = \["search", "wallet", "bell"\]/);
  assert.match(screen, /text-\[#5eead4\]/);
  assert.match(screen, /COMPASS_VALUE_PROCESS/);
  assert.match(screen, /Show my matches/);
  assert.match(fs.readFileSync(new URL("./compass.ts", import.meta.url), "utf8"), /label: "Discover"/);
  assert.match(screen, /COMPASS_FINDING_HEADING/);
  assert.match(screen, /\/onboard\/finding/);
  assert.equal(screen.includes('step.id === "value" || step.id === "account" || step.id === "matches"'), false);
  assert.match(screen, /cp-onboard-pinned/);
  assert.equal(screen.includes("flex min-h-[calc(100dvh-6rem)] flex-col justify-center"), false);
  assert.match(screen, /max-w-\[540px\]/);
  assert.match(screen, /step\.id === "matches" \|\| step\.id === "benefits" \|\| step\.id === "premium" \? "max-w-\[600px\]"/);
  assert.match(screen, /step\.id === "benefits" \|\| intro \? <CompassLanternBoat className=\{intro \? "mt-1" : "mt-2"\} compact=\{step\.id === "benefits"\} \/> : null/);
  assert.equal(screen.includes('step.id === "pay" || step.id === "role"'), false);
  assert.equal(screen.includes("Browse matches"), false);
  assert.match(screen, /compassAccountCatalogLine\(compassOpenRoleCount\(boardJobs\)\)/);
  assert.match(screen, /We found \$\{total\.toLocaleString\("en-US"\)\} jobs for you\./);
  assert.equal(screen.includes("Apply links require Premium"), false);
  assert.equal(screen.includes("Browse public jobs"), false);
  assert.match(screen, /Already have an account\? Sign in/);
  assert.match(screen, /href=\{signInHref\}/);
  assert.match(screen, /text-sm font-semibold text-\[#5eead4\]">or</);
  assert.equal(screen.includes('bg-[#1D1935] px-2 text-xs text-[#D6CDEA]">or'), false);
  assert.match(screen, /step\.id === "matches" && more/);
  assert.match(screen, /if \(step\.id !== "matches"\) return;\s*warmPage\(router, jobsHref\);/);
  assert.equal(screen.includes("openRole(jobsHref)"), false);
  assert.match(screen, /if \(accessToken\) \{\s*warmPage\(router, href\);\s*router\.push\(href\);/);
  assert.equal(screen.includes("setShown"), false);
  assert.equal(screen.includes("canRevealMore"), false);
  const css = fs.readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.cp-compass-card-chevron \{\s*display:\s*none;/);
  assert.match(css, /@media \(max-width: 767px\) \{[\s\S]*\.cp-onboard-paywall \{[\s\S]*padding-top:\s*3\.25rem;/);
  assert.match(screen, /cp-onboard-pad/);
  assert.match(css, /@media \(max-width: 767px\) \{[\s\S]*\.cp-onboard-pad \{[\s\S]*padding-top:\s*3\.25rem;/);
  assert.match(css, /@media \(max-width: 767px\) \{[\s\S]*\.cp-onboard-pinned \{[\s\S]*padding-top:\s*3rem;/);
  assert.match(css, /@media \(max-width: 767px\) \{[\s\S]*\.cp-onboard-column\.cp-onboard-intro \{[\s\S]*justify-content:\s*flex-start;/);
  assert.match(css, /#211[Dd]38/);
  assert.match(css, /\.cp-onboard-menu-list/);
  assert.match(css, /rgba\(20, 184, 166, 0\.15\)/);
  assert.match(css, /\[data-compass-fit\] \.cp-compass-can-scroll \.cp-compass-scroll \{[\s\S]*?overflow-y: auto;/);
  const onboardScroll = css.slice(css.indexOf(".cp-onboard-scroll {"), css.indexOf(".cp-onboard-sheet"));
  assert.match(onboardScroll, /max-height:\s*none/);
  assert.match(onboardScroll, /overflow:\s*visible/);
  assert.equal(/overflow-y:\s*auto/.test(onboardScroll), false);
  assert.equal(/max-height:\s*calc\(100dvh/.test(onboardScroll), false);
  assert.match(css, /\.cp-onboard-globe \{[\s\S]*?position:\s*fixed/);
  const boat = fs.readFileSync(new URL("../components/compass/CompassLanternBoat.tsx", import.meta.url), "utf8");
  assert.match(boat, /M22 3\.6C11 3\.6-2 7\.2-20 6\.8L-12 0-20-6\.8C-2-7\.2 11-3\.6 22-3\.6Z/);
  assert.equal(boat.includes("cp-compass-lantern-swing"), false);
  assert.equal(boat.includes("#5eead4"), false);
  assert.match(boat, /cp-compass-lantern-beam/);
  assert.match(boat, /M1\.5 0 L156 -20 L156 20 Z/);
  assert.match(boat, /#FACC15/);
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*\.cp-compass-lantern-beam/);
  assert.match(css, /@keyframes cp-compass-lantern-beam/);
  assert.equal(screen.includes("cp-onboard-long"), false);
  assert.equal(screen.includes("max-w-3xl"), false);
  assert.equal(/\.cp-compass-jobs \.cp-job-slot:nth-child\(n \+ 2\)/.test(css), false);
  assert.match(screen, /bg-\[#1D1935\]/);
  assert.match(screen, /cp-onboard-copy/);
  assert.match(screen, /cp-compass-laser/);
  assert.match(screen, /cp-compass-boat/);
  assert.match(screen, /M22 3\.6C11 3\.6-2 7\.2-20 6\.8L-12 0-20-6\.8C-2-7\.2 11-3\.6 22-3\.6Z/);
  assert.match(screen, /className="cp-compass-boat[\s\S]*style=\{\{ left: `\$\{pct\}%` \}\}/);
  assert.equal(screen.includes('return "/jobs"'), false);
  assert.equal(COMPASS_SIGNUP_HANDOFF, "/onboard/matches");
  assert.equal(screen.includes('from: "/onboard/premium"'), false);
  assert.equal(screen.includes('signInFrom="/onboard/premium"'), false);
  assert.match(screen, /interval: "month"/);
  assert.match(screen, />\s*Skip\s*</);
  const opening = screen.slice(screen.indexOf("const INTRO_FACES"), screen.indexOf("function StageScreen"));
  assert.equal(opening.includes("Skip"), false);
  assert.match(opening, /void loadCompassBoard\(\)/);
  assert.match(opening, /INTRO_WAIT_MS/);
  assert.match(opening, /Getting your Compass ready\.\.\./);
  assert.match(opening, /cp-open-tube/);
  assert.match(opening, /Continue/);
  assert.match(opening, /Discover verified Ops roles\. Spend less time searching\./);
  assert.match(opening, /We search company career pages daily and carefully filter opportunities, so you can focus on the roles that matter\./);
  assert.match(opening, /Salary transparency/);
  assert.match(opening, /Verified listings/);
  assert.match(opening, /Remote & hybrid/);
  assert.match(opening, /\/upgrade-faces\/woman-glasses\.jpg/);
  assert.match(opening, /\/upgrade-faces\/woman\.jpg/);
  assert.match(opening, /\/upgrade-faces\/man\.jpg/);
  assert.match(opening, /\/upgrade-faces\/woman-blonde-glasses\.jpg/);
  assert.match(opening, /text-\[#22c55e\]/);
  assert.match(opening, /Built for Operations professionals worldwide\./);
  assert.match(opening, /text-\[#D6CDEA\]/);
  assert.match(opening, /heroCompanyLine/);
  assert.equal(opening.includes("go()"), false);
  assert.equal(opening.includes("router.push"), false);
  assert.match(opening, /role="progressbar"/);
  assert.match(opening, /aria-valuenow=\{progress\}/);
  assert.equal(opening.includes("recommended by"), false);
  assert.equal(opening.includes("10,000"), false);
  assert.equal(opening.includes(".finally(go)"), false);
  assert.equal(opening.includes("peekCompassBoard"), false);
  const homeClient = fs.readFileSync(new URL("../app/HomeClient.tsx", import.meta.url), "utf8");
  assert.match(homeClient, /loadCompassBoard\(\)/);
  assert.match(screen, /step\.id === "matches" && visibleJobs\.length > 0/);
  assert.match(screen, /function PremiumOffer/);
  assert.match(screen, /layout="offer"/);
  assert.equal(screen.includes("<PremiumFacts"), false);
  assert.equal(screen.includes("What Premium is"), false);
  assert.match(screen, /<PremiumPlanCompare className="mt-4" collapsed \/>/);
  const compare = fs.readFileSync(new URL("../components/PremiumPlanCompare.tsx", import.meta.url), "utf8");
  assert.match(compare, /<details className=\{className\}>/);
  assert.match(compare, /\{ feature: "Saved search", free: "1", premium: "2" \}/);
  assert.match(screen, /compact cancelTo="\/onboard\/premium\?feature=matching"/);
  assert.match(screen, /Continue with Free/);
  assert.equal(screen.includes("See the matching public roles"), false);
  assert.equal(screen.includes('layout="pass"'), false);
  assert.equal(screen.includes("Most members hear back"), false);
  assert.equal(screen.includes('layout="cards"'), false);
  assert.equal(screen.includes("cp-compass-plans"), false);
  assert.equal(screen.includes("cp-gold-laser"), false);
  const premium = screen.slice(screen.indexOf("function PremiumOffer"), screen.indexOf("function useHoldScroll"));
  assert.equal(premium.includes("cp-compass-panel"), false);
  assert.match(premium, /1 matching role found/);
  assert.match(premium, /matching roles found/);
  assert.match(premium, /Your search is ready\./);
  assert.equal(premium.includes("compassMatchCountLine"), false);
  assert.match(screen, /pt-24/);
  assert.equal(screen.includes('step.id === "premium" ? "pt-16"'), false);
  assert.match(screen, /intro \? " cp-onboard-intro"/);
  assert.match(css, /\.cp-onboard-column\.cp-onboard-intro \{[\s\S]*?justify-content:\s*center/);
  assert.match(css, /\[data-compass-fit\] \.cp-onboard-long \.cp-price-card \{\s*min-height:\s*0;\s*padding:\s*0\.85rem 1rem;/);
  assert.match(premium, /Continue with Free/);
  assert.match(premium, /href=\{jobsHref\}/);
  assert.equal(premium.includes("24"), false);
  assert.equal(premium.includes("md:hidden"), false);
  assert.equal(premium.includes("hidden md:block"), false);
  assert.equal(premium.includes("PremiumSalesBenefits"), false);
  assert.match(premium, /COMPASS_PREMIUM_HEADING/);
  assert.match(premium, /COMPASS_PREMIUM_BENEFITS/);
  const premiumBenefits = fs.readFileSync(new URL("./compass.ts", import.meta.url), "utf8");
  assert.match(premiumBenefits, /Instant matching job alerts/);
  assert.match(premiumBenefits, /Unlimited company tracking/);
  assert.match(premiumBenefits, /Instant company alerts/);
  assert.match(premiumBenefits, /Direct application links/);
  assert.match(premium, /showMatchResult/);
  assert.equal(premium.includes("PremiumFeatureContext"), false);
  assert.equal(premium.includes("Compass keeps the search you saved"), false);
  assert.match(screen, /step\.id === "premium"/);
  assert.match(screen, /needsBoard = step\.id === "pay" \|\| step\.id === "location" \|\| step\.id === "matches" \|\| step\.id === "account" \|\| step\.id === "finding" \|\| step\.id === "premium"/);
  assert.match(screen, /fill="#4285F4"/);
  assert.match(screen, /Continue with Google/);
  assert.equal(screen.includes("bg-slate-900"), false);
  assert.equal(screen.includes("cp-open-fill"), false);
  assert.match(screen, /cp-open-tube/);
  assert.match(screen, /cp-open-continue/);
  assert.match(css, /\.cp-open-tube \{[\s\S]*width:\s*min\(100%,\s*280px\);/);
  assert.match(css, /\.cp-open-tube \{[\s\S]*height:\s*42px;/);
  assert.match(opening, /waterRef/);
  assert.match(opening, /INTRO_WAIT_MS/);
  assert.match(opening, /toFixed\(3\)/);
  assert.match(css, /\.cp-open-slot \{[\s\S]*height:\s*50px;/);
  assert.match(screen, /, 700\);/);
  assert.match(screen, /Let's go/);
  assert.match(screen, /Takes about 2 minutes/);
  assert.match(screen, /COMPASS_PAY_HEADING/);
  assert.match(screen, /COMPASS_PAY_BODY/);
  assert.equal(screen.includes("Thanks for being honest"), false);
  assert.match(screen, /Skip or leave this empty to include every location/);
  assert.match(screen, /Choosing Everywhere does the same/);
  const below = placeOnboardMenu({ top: 100, bottom: 148, left: 24, width: 320 }, { height: 800, layoutHeight: 800 }, 10);
  assert.equal(below.placement, "bottom");
  assert.equal(below.top, 156);
  assert.equal(below.width, 320);
  assert.equal(below.maxHeight, 276);
  const above = placeOnboardMenu({ top: 700, bottom: 748, left: 24, width: 320 }, { height: 800, layoutHeight: 800 }, 8);
  assert.equal(above.placement, "top");
  assert.equal(above.bottom, 108);
  assert.equal(above.maxHeight, 276);
  const centered = placeOnboardMenu({ top: 230, bottom: 278, left: 24, width: 320 }, { height: 640, layoutHeight: 640 }, 20);
  assert.equal(centered.maxHeight, 276);
  assert.equal(centered.maxHeight % 46, 0);
  const short = placeOnboardMenu({ top: 80, bottom: 128, left: 24, width: 320 }, { height: 240, layoutHeight: 240 }, 12);
  assert.equal(short.maxHeight, 184);
  assert.equal(short.maxHeight % 46, 0);
  assert.equal(placeKindLabel("country", "United States"), "Country");
  assert.equal(placeKindLabel("city", "New York"), "City");
  assert.equal(placeKindLabel("region", "California"), "State");
  assert.equal(placeKindLabel("region", "North America"), "Region");
  assert.equal(screen.includes("Skip if it does not matter."), false);
  assert.equal(COMPASS_ANY_SENIORITY, "Doesn't matter");
  const seniorityStep = screen.slice(screen.indexOf('step.id === "seniority"'), screen.indexOf('step.id === "salary"'));
  assert.match(seniorityStep, /answers\.seniority == null[\s\S]*?\{COMPASS_ANY_SENIORITY\}/);
  assert.equal(seniorityStep.includes("ready &&"), false);
  assert.match(screen, /patch\(\{ seniority: null \}\);\s*goNext\(\)/);
  const stage = screen.slice(screen.indexOf("function StageScreen"), screen.indexOf("function Question"));
  assert.equal(stage.includes("Skip"), false);
  assert.match(stage, /Let's go/);
  assert.match(screen, /stepId !== "pay"/);
  assert.match(screen, /Discover verified Ops roles\. Spend less time searching\./);
  assert.match(screen, /title=\{step\.title\}/);
  assert.equal(screen.includes("Three parts."), false);
  assert.equal(screen.includes("Loved by"), false);
  assert.equal(screen.includes("10,000"), false);
  assert.equal(/100% remote/i.test(screen), false);
  const jobs = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  assert.match(jobs, /layout="phone"/);
  const home = fs.readFileSync(new URL("../app/HomeClient.tsx", import.meta.url), "utf8");
  assert.equal(home.includes("CompassHomeStart"), false);
  assert.equal(home.includes("We read company boards"), false);
  assert.equal(home.includes("New roles are checked"), false);
  assert.equal(home.includes("You apply first"), false);
  assert.equal(home.includes("Then a short list of Operations roles, with pay."), false);
  assert.equal(home.includes("You see"), false);
});

test("other titles are the families already on the board and start on", () => {
  const roles = [
    "revops",
    "operations",
    "product-ops",
    "bizops",
    "sales-ops",
    "marketing-ops",
    "business-systems",
    "automation",
    "deal-desk",
    "chief-of-staff",
    "strategy-and-operations",
  ] as const;
  for (const role of roles) {
    const titles = compassTitlesForRoles([role]);
    assert.ok(titles.length >= 4 && titles.length <= 6, `${role} has ${titles.length}`);
  }
  assert.deepEqual(
    compassTitlesForRoles(["revops"]).slice(0, 4).map((item) => item.label),
    ["Deal Desk", "GTM Operations", "Sales Operations", "Business Systems"],
  );
  assert.equal(compassTitlesForRoles(["unsure"]).length, 0);
  assert.equal(compassTitlesForRoles(["revops", "sales-ops"]).some((item) => item.label === "Sales Operations"), false);
  const deal = compassTitlesForRoles(["revops"]).find((item) => item.id === "deal-desk");
  assert.equal(deal?.pattern.source, professionBySlug("deal-desk")?.titlePattern.source);
  assert.equal(compassTitlesForRoles(["revops"]).find((item) => item.id === "gtm-operations")?.pattern.source, professionBySlug("gtm-operations")?.titlePattern.source);
  const fresh = { ...parseCompassAnswers(null), roles: ["revops"] };
  assert.deepEqual(compassCheckedTitleIds(fresh), compassTitlesForRoles(["revops"]).map((item) => item.id));
  const screen = fs.readFileSync(new URL("../components/compass/CompassScreen.tsx", import.meta.url), "utf8");
  assert.match(screen, /COMPASS_TITLES_HEADING/);
  assert.match(screen, /COMPASS_TITLES_BODY/);
  assert.match(screen, /type="checkbox"/);
  assert.match(screen, /h-3\.5 w-3\.5 accent-\[#0D9488\]/);
  const titleList = screen.slice(screen.indexOf("{COMPASS_TITLES_HEADING}"), screen.indexOf("{COMPASS_TITLES_HEADING}") + 1600);
  assert.match(titleList, /min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border px-4 text-left text-base font-medium text-white/);
  assert.match(titleList, /border-\[#5eead4\]\/70 bg-\[#0F766E\]\/35/);
  assert.match(titleList, /border-white\/15 bg-white\/5 hover:border-\[#5eead4\]\/50/);
  assert.equal(titleList.includes("cp-filter-panel"), false);
  assert.equal(titleList.includes("#F1EEF7"), false);
  const filters = fs.readFileSync(new URL("../components/CompactBoardFilters.tsx", import.meta.url), "utf8");
  assert.match(filters, /h-3\.5 w-3\.5 accent-\[#147D7A\]/);
  assert.match(screen, /compassCompanyCallsLine\(job, matchAnswers\)/);
});

test("saved titles stay in the compass search and name the company's title", () => {
  const titles = compassTitlesForRoles(["revops"]).map((item) => item.id);
  const base = {
    ...parseCompassAnswers(null),
    roles: ["revops"],
    titles,
  };
  const filters = compassBoardFilters(base);
  assert.equal(filters.category.split(",").includes("revops"), true);
  assert.equal(filters.category.split(",").includes("systems"), true);
  assert.match(filters.query, /deal desk/);
  assert.match(filters.query, /business systems/);
  assert.equal(filters.query.includes("cp-role"), false);
  const jobs = [
    job({ id: "rev", title: "Revenue Operations Manager" }),
    job({ id: "revops", title: "RevOps Manager" }),
    job({ id: "both", title: "RevOps Deal Desk Analyst" }),
    job({ id: "deal", title: "Deal Desk Analyst" }),
    job({ id: "sales", title: "Sales Operations Manager" }),
    job({ id: "systems", title: "Business Systems Analyst" }),
    job({ id: "analyst", title: "Systems Analyst" }),
  ];
  assert.deepEqual(
    compassMatchJobs(jobs, base, now).map((item) => item.id).sort(),
    ["both", "deal", "rev", "revops", "sales", "systems"],
  );
  assert.equal(compassCompanyCallsLine(jobs[0], base), "");
  assert.equal(compassCompanyCallsLine(jobs[1], base), "");
  assert.equal(compassCompanyCallsLine(jobs[2], base), "");
  assert.equal(compassCompanyCallsLine(jobs[3], base), "The company calls this Deal Desk.");
  assert.equal(compassCompanyCallsLine(jobs[5], base), "The company calls this Business Systems.");
  const dropped = { ...base, titles: titles.filter((id) => id !== "deal-desk") };
  const withoutDeal = compassMatchJobs(jobs, dropped, now).map((item) => item.id);
  assert.equal(withoutDeal.includes("deal"), false);
  assert.equal(withoutDeal.includes("rev"), true);
  assert.equal(compassCompanyCallsLine(jobs[3], dropped), "");
  const legacy = compassBoardFilters({ ...base, titles: undefined });
  assert.equal(legacy.query, "");
  assert.equal(legacy.category, "revops");
  const stored = writeCompassTab(defaultSearchTabs(), base).compass;
  assert.equal(parseSearchTabFilters(stored).query, filters.query);
  assert.ok(filters.query.length <= 2000);
  const again = parseCompassAnswers(serializeCompassAnswers(base));
  assert.deepEqual(again.titles, titles);
  assert.deepEqual(parseCompassAnswers('{"titles":["deal-desk","made-up"]}').titles, ["deal-desk"]);
  const empty = parseCompassAnswers(null);
  assert.deepEqual(
    compassTitlesAfterRoleChange(empty, ["revops"]),
    titles,
  );
  const kept = compassTitlesAfterRoleChange({ ...empty, roles: ["revops"], titles: ["gtm-operations"] }, ["revops", "operations"]);
  assert.equal(kept.includes("gtm-operations"), true);
  assert.equal(kept.includes("deal-desk"), false);
  assert.equal(kept.includes("product-operations"), true);
  assert.equal(kept.includes("workflow-automation"), true);
  assert.equal(kept.includes("sales-operations"), false);
});

test("operations keeps its own roles and adds the other titles beside them", () => {
  const titles = compassTitlesForRoles(["operations"]).map((item) => item.id);
  const answers = { ...parseCompassAnswers(null), roles: ["operations"], titles };
  const filters = compassBoardFilters(answers);
  assert.equal(filters.category, "operations");
  assert.match(filters.query, /^cp-role \|\| /);
  const ops = job({ id: "ops", title: "Operations Manager" });
  const revenue = job({ id: "rev", title: "Revenue Operations Manager" });
  const deal = job({ id: "deal", title: "Deal Desk Analyst" });
  const sales = job({ id: "sales", title: "Sales Operations Manager" });
  assert.deepEqual(
    compassMatchJobs([ops, revenue, deal, sales], answers, now).map((item) => item.id).sort(),
    ["deal", "ops", "rev"],
  );
  const off = compassMatchJobs(
    [ops, revenue, deal, sales],
    { ...answers, titles: titles.filter((id) => id !== "deal-desk" && id !== "revenue-operations") },
    now,
  ).map((item) => item.id);
  assert.deepEqual(off, ["ops"]);
  assert.equal(compassCompanyCallsLine(ops, answers), "");
  assert.equal(compassCompanyCallsLine(revenue, answers), "The company calls this Revenue Operations.");
  assert.equal(compassCompanyCallsLine(deal, answers), "The company calls this Deal Desk.");
});

test("refine stays on the matches step", () => {
  assert.deepEqual(
    COMPASS_FLOW.map((step) => step.id),
    ["open", "start", "work", "seniority", "salary", "pay", "location", "role", "ready", "looking", "applied", "board", "value", "finding", "account", "name", "matches", "benefits", "premium", "welcome"],
  );
  assert.match(COMPASS_FLOW.find((step) => step.id === "start")?.description || "", /Takes about 2 minutes\./);
  const screen = fs.readFileSync(new URL("../components/compass/CompassScreen.tsx", import.meta.url), "utf8");
  const marker = "Refine your matches";
  assert.equal(screen.split(marker).length - 1, 1);
  const at = screen.indexOf(marker);
  const matches = screen.lastIndexOf('step.id === "matches"', at);
  const account = screen.indexOf('step.id === "account"', at);
  assert.ok(matches >= 0 && matches < at);
  assert.ok(account > at);
});

test("saved compass answers keep tools and employment and ignore the reserved axes", () => {
  const legacy = parseCompassAnswers('{"v":1}');
  assert.deepEqual(legacy.tools, []);
  assert.deepEqual(legacy.employment, []);
  assert.deepEqual(legacy.duties, []);
  assert.deepEqual(legacy.skills, []);
  assert.deepEqual(legacy.workNature, []);
  assert.deepEqual(legacy.ownership, []);
  const filters = compassBoardFilters(legacy);
  assert.deepEqual(filters, compassBoardFilters(emptyCompassAnswers()));
  assert.equal(filters.workMode, "All");
  assert.equal(filters.type, "All");
  assert.deepEqual(filters.tools, []);
  assert.equal(filters.toolsMatch, "all");
  assert.deepEqual(filters.employment, []);
  assert.equal(filters.seniority, "any");

  const known = '{"v":1,"roles":["deal-desk"],"salaryMin":100000,"work":["remote"]}';
  const once = parseCompassAnswers(known);
  const twice = parseCompassAnswers(serializeCompassAnswers(once));
  assert.equal(JSON.parse(serializeCompassAnswers(once)).v, 2);
  assert.deepEqual(compassBoardFilters(once), compassBoardFilters(twice));
  assert.equal(parseCompassAnswers('{"v":1,"seniority":"5-10"}').seniority, "senior");

  const parsed = parseCompassAnswers({
    v: 9,
    tools: ["hubspot", "Not a tool", "Salesforce", "Salesforce"],
    employment: ["Seasonal", "Part-time", "Part-time"],
    duties: ["forecast", "mind-reading"],
    skills: ["sql", "charisma"],
    workNature: ["strategic", "boss"],
    ownership: ["executes", "owner"],
  });
  assert.deepEqual(parsed.tools, ["HubSpot", "Salesforce"]);
  assert.deepEqual(parsed.employment, ["Part-time"]);
  assert.deepEqual(parsed.duties, ["forecast"]);
  assert.deepEqual(parsed.skills, ["sql"]);
  assert.deepEqual(parsed.workNature, ["strategic"]);
  assert.deepEqual(parsed.ownership, ["executes"]);
  assert.equal(parseCompassAnswers({ tools: BOARD_TOOL_NAMES.slice(0, 9) }).tools.length, 8);

  const roles = [
    job({ id: "open", title: "Revenue Operations Manager" }),
    job({ id: "deal", title: "Deal Desk Analyst" }),
  ];
  assert.deepEqual(
    compassMatchJobs(roles, parseCompassAnswers({ duties: ["forecast"], tools: [], employment: [] }), now).map((item) => item.id),
    compassMatchJobs(roles, parseCompassAnswers({}), now).map((item) => item.id),
  );

  const withTools = compassBoardFilters(parseCompassAnswers({ tools: ["Salesforce"] }));
  assert.equal(withTools.toolsMatch, "any");
  assert.deepEqual(withTools.tools, ["Salesforce"]);
  assert.match(boardQueryString(withTools), /toolsMatch=any/);
  assert.equal(boardQueryString(compassBoardFilters(emptyCompassAnswers())).includes("toolsMatch"), false);

  const oneType = compassBoardFilters(parseCompassAnswers({ employment: ["Part-time"] }));
  assert.equal(oneType.type, "Part-time");
  assert.deepEqual(oneType.employment, []);
  const twoTypes = compassBoardFilters(parseCompassAnswers({ employment: ["Full-time", "Contract"] }));
  assert.equal(twoTypes.type, "All");
  assert.deepEqual(twoTypes.employment, ["Full-time", "Contract"]);
  const twoParams = new URLSearchParams(boardQueryString(twoTypes));
  assert.equal(twoParams.get("employment"), "Full-time,Contract");
  assert.equal(twoParams.has("type"), false);

  const pay = [
    job({ id: "pt", title: "Revenue Operations Manager", type: "Part-time" }),
    job({ id: "hours", title: "Revenue Operations Manager", type: "Full-time", hoursPerWeek: 20 }),
    job({ id: "full", title: "Revenue Operations Manager", type: "Full-time" }),
    job({ id: "contract", title: "Revenue Operations Manager", type: "Contract" }),
  ];
  assert.deepEqual(
    compassMatchJobs(pay, parseCompassAnswers({ employment: ["Part-time"] }), now).map((item) => item.id).sort(),
    ["hours", "pt"],
  );

  const tools = [
    job({ id: "named", title: "Revenue Operations Manager", tools: ["Salesforce"] }),
    job({ id: "prose", title: "Revenue Operations Manager", tools: [], description: "We use Salesforce across the company" }),
    job({ id: "hub", title: "Revenue Operations Manager", tools: ["HubSpot"] }),
  ];
  assert.deepEqual(
    compassMatchJobs(tools, parseCompassAnswers({ tools: ["Salesforce", "HubSpot"] }), now).map((item) => item.id).sort(),
    ["hub", "named"],
  );
  assert.deepEqual(
    compassMatchJobs(tools, parseCompassAnswers({ tools: ["Salesforce", "HubSpot"] }), now).map((item) => item.id).sort(),
    matchPublicBoard(tools, filtersFromSearchParams(new URLSearchParams(boardQueryString(compassBoardFilters(parseCompassAnswers({ tools: ["Salesforce", "HubSpot"] }))))), now)
      .map((item) => item.id)
      .sort(),
  );

  const ranked = [
    job({ id: "senior", title: "Senior Revenue Operations Manager" }),
    job({ id: "junior", title: "Junior Operations Analyst" }),
  ];
  const unsure = { ...parseCompassAnswers(null), roles: ["unsure" as const] };
  assert.deepEqual(
    compassMatchJobs(ranked, unsure, now).map((item) => item.id),
    compassMatchJobs(ranked, { ...unsure, tools: [], employment: [] }, now).map((item) => item.id),
  );

  const full = parseCompassAnswers({
    work: ["remote", "hybrid"],
    seniority: "director",
    salaryMin: 120000,
    locations: Array.from({ length: 12 }, (_, index) => `City ${index}`.padEnd(80, "x")),
    roles: ["revops", "operations", "deal-desk"],
    looking: "longer",
    applied: "many",
    blockers: ["irrelevant", "pay", "time", "ops", "fresh"],
    tools: BOARD_TOOL_NAMES.slice(0, 8),
    employment: [...COMPASS_EMPLOYMENT],
    duties: [...COMPASS_DUTIES],
    skills: [...COMPASS_SKILLS],
    workNature: [...COMPASS_WORK_NATURE],
    ownership: [...COMPASS_OWNERSHIP],
  });
  assert.ok(serializeCompassAnswers(full).length < 8000);
});
