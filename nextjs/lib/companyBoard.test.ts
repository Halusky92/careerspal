import assert from "node:assert/strict";
import test from "node:test";
import { addJobToCompany, companyMatchesLocation, companySalarySpan, countCompanyRoles, employersWithMostRoles, formatLiveRoleCount, isBoilerplateDescription, isForeignCompanyBlurb, landedOnAnotherHost, liveRolesForCompany, readableCompanyText, topHiringEmployers } from "./companyBoard";

const walmart = "Shop Walmart.com today for Every Day Low Prices. Join Walmart+ for unlimited free delivery and free shipping with no order minimum.";

test("stored company copy shows an apostrophe instead of an HTML entity", () => {
  assert.equal(
    readableCompanyText("plans that won&#x27;t break the bank"),
    "plans that won't break the bank",
  );
  assert.equal(readableCompanyText("<p>Ops &amp; Systems</p>"), "Ops & Systems");
});

test("a storefront promo is rejected for any brand, not only one company", () => {
  assert.equal(isBoilerplateDescription(walmart), true);
  assert.equal(
    isBoilerplateDescription("Join Target.com for free shipping with no order minimum. Start your free trial."),
    true,
  );
  assert.equal(isForeignCompanyBlurb(walmart, "BetterUp", "https://betterup.com"), true);
  assert.equal(isForeignCompanyBlurb("Join Target.com today.", "BetterUp"), true);
});

test("a dated product plan is not shown as what the company does", () => {
  assert.equal(
    isBoilerplateDescription(
      "Explore Clover Health 2027 Medicare Advantage PPO plans: $0 to low premiums, dental, vision, OTC allowances and up to $400 in rewards.",
    ),
    true,
  );
  assert.equal(isBoilerplateDescription("Clover Health is a Medicare Advantage company."), false);
});

test("a Lever sales blurb is not the employer description", () => {
  assert.equal(
    isBoilerplateDescription(
      "Find, nurture, and hire the best talent easily and efficiently with Lever’s powerful recruiting software. Elevate your hiring results and book a demo today.",
    ),
    true,
  );
  assert.equal(isBoilerplateDescription("PointClickCare builds software for senior care providers."), false);
});

test("a company salary span stays inside one currency", () => {
  const mixed = companySalarySpan(["$172,000 - $258,000 a year", "£67,000 - £83,000 a year", "$89,000 - $133,000 a year"]);
  assert.match(mixed.label, /^\$/);
  assert.doesNotMatch(mixed.label, /£/);
  assert.equal(mixed.high, 258000);
  assert.equal(mixed.low, 89000);
  const pounds = companySalarySpan(["£67,000 - £83,000 a year"]);
  assert.match(pounds.label, /^£/);
  assert.equal(companySalarySpan(["Salary listed"]).label, "");
});

test("a product slogan is not shown as the company description", () => {
  assert.equal(isBoilerplateDescription("Your intelligent orchestration platform for DevSecOps"), true);
  assert.equal(
    isBoilerplateDescription("Build Custom Agents and automate busywork. The AI workspace where teams get more done, faster."),
    true,
  );
  assert.equal(isBoilerplateDescription("Samsara provides software and hardware tools for companies that manage fleets."), false);
});

test("a company's own site blurb is kept", () => {
  const own = "BetterUp helps people grow with coaching at work.";
  assert.equal(isBoilerplateDescription(own), false);
  assert.equal(isForeignCompanyBlurb(own, "BetterUp", "https://www.betterup.com"), false);
  assert.equal(isForeignCompanyBlurb("Visit betterup.com to learn about coaching.", "BetterUp", "https://betterup.com"), false);
});

test("a fetch that lands on another site is not used as the company description", () => {
  assert.equal(landedOnAnotherHost("https://betterup.com", "https://www.walmart.com/"), true);
  assert.equal(landedOnAnotherHost("https://betterup.com", "https://www.betterup.com/about"), false);
  assert.equal(landedOnAnotherHost("https://betterup.com", "https://careers.betterup.com/jobs"), false);
});

test("most relevant employers put a paid Featured Pro company ahead of a larger automatic list", () => {
  const ranked = topHiringEmployers([
    { company: "Automatic Co", companySlug: "automatic", logo: "https://automatic.example/logo.png", origin: "greenhouse" },
    { company: "Automatic Co", companySlug: "automatic", logo: "https://automatic.example/logo.png", origin: "greenhouse" },
    { company: "Automatic Co", companySlug: "automatic", logo: "https://automatic.example/logo.png", origin: "ashby" },
    {
      company: "Pro Co",
      companySlug: "pro",
      logo: "https://pro.example/logo.png",
      origin: "employer",
      planType: "Featured Pro",
      plan: { type: "Featured Pro", price: 149 },
      stripePaymentStatus: "paid",
    },
    {
      company: "Standard Co",
      companySlug: "standard",
      logo: "https://standard.example/logo.png",
      origin: "employer",
      planType: "Standard",
      plan: { type: "Standard", price: 79 },
      stripePaymentStatus: "paid",
    },
    {
      company: "Standard Co",
      companySlug: "standard",
      logo: "https://standard.example/logo.png",
      origin: "employer",
      planType: "Standard",
      plan: { type: "Standard", price: 79 },
      stripePaymentStatus: "paid",
    },
    { company: "No Logo", companySlug: "nologo", origin: "lever" },
    { company: "No Logo", companySlug: "nologo", origin: "lever" },
  ]);
  assert.deepEqual(
    ranked.map((employer) => employer.slug),
    ["pro", "standard", "automatic"],
  );
});

test("a repeated hiring location is stored once and still matches", () => {
  const once = addJobToCompany(undefined, {
    id: "acme",
    name: "Acme",
    slug: "acme",
    jobLocation: "Berlin, Germany",
    jobRemotePolicy: "Hybrid",
  });
  const twice = addJobToCompany(once, {
    id: "acme",
    name: "Acme",
    slug: "acme",
    jobLocation: "Berlin, Germany",
    jobRemotePolicy: "Hybrid",
  });
  const third = addJobToCompany(twice, {
    id: "acme",
    name: "Acme",
    slug: "acme",
    jobLocation: "London, United Kingdom",
    jobRemotePolicy: "Remote",
  });
  assert.equal(third.liveRoles, 3);
  assert.equal(third.locationsBlob, "Berlin, Germany\nLondon, United Kingdom");
  assert.equal(third.remotePolicyBlob, "Hybrid\nRemote");
  assert.equal(companyMatchesLocation(third, "Berlin"), true);
  assert.equal(companyMatchesLocation(third, "London"), true);
});

test("a company role count follows the slug and stays off when the company is unknown", () => {
  const jobs = [
    { company: "Lambda", companySlug: "lambda" },
    { company: "Lambda", companySlug: "lambda" },
    { company: "Lambda Labs", companySlug: "lambda-labs" },
    { company: "Pebl" },
  ];
  assert.equal(countCompanyRoles(jobs, { company: "Lambda", companySlug: "lambda" }), 2);
  assert.equal(countCompanyRoles(jobs, { company: "Pebl" }), 1);
  assert.equal(countCompanyRoles(jobs, { company: "" }), 0);
  assert.equal(formatLiveRoleCount(1), "1 live role");
  assert.equal(formatLiveRoleCount(2), "2 live roles");
  assert.equal(formatLiveRoleCount(0), null);
  assert.equal(
    liveRolesForCompany(
      [
        { slug: "lambda", name: "Lambda", liveRoles: 8 },
        { slug: "lambda-2", name: "Lambda", liveRoles: 2 },
        { slug: "pebl", name: "Pebl", liveRoles: 3 },
      ],
      { company: "Lambda", companySlug: "lambda" },
    ),
    10,
  );
  assert.equal(liveRolesForCompany([{ slug: "other", name: "Other", liveRoles: 1 }], { company: "Lambda", companySlug: "lambda" }), null);
});

test("the logo grid keeps the companies with the most roles", () => {
  const jobs = [
    { company: "Small", companySlug: "small", logo: "https://small.example/logo.png", origin: "employer", planType: "Featured Pro", plan: { type: "Featured Pro", price: 149 }, stripePaymentStatus: "paid" },
    { company: "Busy", companySlug: "busy", logo: "https://busy.example/logo.png", origin: "greenhouse" },
    { company: "Busy", companySlug: "busy", logo: "https://busy.example/logo.png", origin: "greenhouse" },
    { company: "Busy", companySlug: "busy", logo: "https://busy.example/logo.png", origin: "greenhouse" },
    { company: "Mid", companySlug: "mid", logo: "https://mid.example/logo.png", origin: "ashby" },
    { company: "Mid", companySlug: "mid", logo: "https://mid.example/logo.png", origin: "ashby" },
  ];
  assert.deepEqual(
    employersWithMostRoles(jobs, 2).map((employer) => employer.slug),
    ["busy", "mid"],
  );
  assert.equal(topHiringEmployers(jobs, 2)[0]?.slug, "small");
});

test("a homepage card keeps the company site when the stored logo file is gone", () => {
  const ranked = topHiringEmployers([
    {
      company: "Docker",
      companySlug: "docker",
      logo: "https://app.ashbyhq.com/api/images/org-theme-logo/a/b/c.png",
      companyWebsite: "https://www.docker.com",
      origin: "ashby",
    },
  ]);
  assert.equal(ranked[0]?.website, "https://docker.com");
  assert.equal(ranked[0]?.logo.includes("org-theme-logo"), true);
});
