import assert from "node:assert/strict";
import test from "node:test";
import { atsBoardFromApplyUrl, boardLogoFromHtml, chooseDisplayedLogo, isAshbyOrgLogo, isAtsBoardToken, isDirectoryLogo, isSmartRecruitersCompanyLogo, isWeakCompanyLogo, officialWebsiteUrl, soleCompanyWebsiteFromText } from "./companyLogoUrl";
import { preparedLogoRepairs } from "./companyLogoRepair";

test("a directory favicon is not used as the company logo", () => {
  assert.equal(isDirectoryLogo("https://www.google.com/s2/favicons?domain=g2.com&sz=128"), true);
  assert.equal(isDirectoryLogo("https://www.google.com/s2/favicons?domain=optro.ai&sz=128"), false);
});

test("a site icon is weaker than the logo on the ATS board", () => {
  assert.equal(isWeakCompanyLogo("https://deepgram.com/apple-icon.png?apple-icon.3lzbh04bm-n0p.png"), true);
  assert.equal(isWeakCompanyLogo("https://www.google.com/s2/favicons?domain=deepgram.com&sz=128"), true);
  assert.equal(isWeakCompanyLogo("https://app.ashbyhq.com/api/images/org-theme-wordmark/org/theme/mark.png"), false);
  assert.equal(
    boardLogoFromHtml('<meta property="og:image" content="https://s8-recruiting.cdn.greenhouse.io/logos/original/mark.png" />'),
    "https://s8-recruiting.cdn.greenhouse.io/logos/original/mark.png",
  );
  assert.equal(boardLogoFromHtml('<meta property="og:image" content="https://example.com/social.png" />'), null);
  assert.equal(atsBoardFromApplyUrl("https://jobs.lever.co/panopto/76fb5055-ea03-41e6-84d7-bdd45bda39f2/apply")?.pageUrl, "https://jobs.lever.co/panopto");
  const srLogo = "https://c.smartrecruiters.com/sr-company-logo-prod-aws-dc5/5135d6c4e4b0b42dcb45d094/huge?r=s3";
  assert.equal(isSmartRecruitersCompanyLogo(srLogo), true);
  assert.equal(isDirectoryLogo(srLogo), false);
  assert.equal(
    boardLogoFromHtml(`<img src="${srLogo.replace("&", "&amp;")}" alt="Xplor logo">`),
    srLogo,
  );
  assert.equal(
    atsBoardFromApplyUrl("https://jobs.smartrecruiters.com/Xplor/744000159941074-product-operations-leader?oga=true")?.pageUrl,
    "https://jobs.smartrecruiters.com/Xplor/744000159941074-product-operations-leader",
  );
  assert.equal(soleCompanyWebsiteFromText("Apply at https://jobs.smartrecruiters.com/Xplor"), null);
});

test("an Ashby token may contain a dot, and a path is still rejected", () => {
  assert.equal(isAtsBoardToken("kraken.com"), true);
  assert.equal(isAtsBoardToken("far.ai"), true);
  assert.equal(isAtsBoardToken(".."), false);
  assert.equal(isAtsBoardToken(".hidden"), false);
  assert.equal(atsBoardFromApplyUrl("https://jobs.ashbyhq.com/kraken.com/9e974f5d-2389-4a97-94cc-b4f13565a801")?.token, "kraken.com");
  assert.equal(atsBoardFromApplyUrl("https://jobs.ashbyhq.com/foo..bar/job"), null);
});

test("an Ashby posting logo is the employer mark, and the board address is not", () => {
  assert.equal(
    isDirectoryLogo("https://app.ashbyhq.com/api/images/org-theme-logo/org/theme/logo.png"),
    false,
  );
  assert.equal(isAshbyOrgLogo("https://jobs.ashbyhq.com/clipboard"), false);
  assert.equal(isDirectoryLogo("https://jobs.ashbyhq.com/clipboard"), true);
});

test("a directory profile is not the company website", () => {
  assert.equal(officialWebsiteUrl("https://www.g2.com/products/optro"), null);
  assert.equal(officialWebsiteUrl("https://www.linkedin.com/company/teamworks"), null);
  assert.equal(officialWebsiteUrl("https://optro.ai"), "https://optro.ai");
});

test("a single company link in the posting is the company site", () => {
  assert.equal(
    soleCompanyWebsiteFromText(
      'About <a href="https://www.alpha-sense.com/">AlphaSense</a> https://www.google.com/search https://jobpostingtoday.com/x',
    ),
    "https://alpha-sense.com",
  );
  assert.equal(soleCompanyWebsiteFromText("https://www.e-verify.gov/employers"), null);
  assert.equal(soleCompanyWebsiteFromText("https://boards.greenhouse.io/perfectserve"), null);
  assert.equal(soleCompanyWebsiteFromText("https://a.example https://b.example"), null);
});

test("an ATS address is not stored as the company website", () => {
  assert.equal(officialWebsiteUrl("https://jobs.ashbyhq.com/pomelo-care"), null);
  assert.equal(officialWebsiteUrl("https://www.pomelocare.com/careers"), "https://pomelocare.com");
});

test("a marketing preview is not used as the logo", () => {
  const logo = chooseDisplayedLogo(
    ["https://www.notion.com/front-static/meta/custom-agents-og.png"],
    "https://www.notion.so",
  );
  assert.match(logo || "", /google.com\/s2\/favicons\?domain=notion\.so/);
  assert.equal(
    chooseDisplayedLogo(["https://pomelocare.com/favicon.ico"], "https://pomelocare.com"),
    "https://pomelocare.com/favicon.ico",
  );
});

test("prepared repairs name Pomelo and the bad Notion image only", () => {
  const repairs = preparedLogoRepairs();
  assert.equal(repairs[0]?.companyName, "pomelo-care");
  assert.equal(repairs[0]?.website, "https://pomelocare.com");
  assert.equal(repairs[1]?.onlyIfLogoIncludes, "custom-agents-og.png");
  assert.doesNotMatch(repairs[1]?.logoUrl || "", /custom-agents-og/);
});
