import assert from "node:assert/strict";
import test from "node:test";
import { autoApprovalForNewSource } from "./autoApprove";
import {
  acceptedOfficialName,
  missingOfficialNameReview,
  officialCompanyName,
  officialNameRequest,
  type OfficialNameFetcher,
} from "./officialName";

function fetcher(map: Record<string, { status?: number; body: string }>): OfficialNameFetcher {
  return async (url) => {
    const hit = map[url];
    if (!hit) return { status: 404, body: "" };
    return { status: hit.status ?? 200, body: hit.body };
  };
}

test("Greenhouse, Ashby, Lever, Workable, and SmartRecruiters names come from the ATS", async () => {
  const names = fetcher({
    "https://boards-api.greenhouse.io/v1/boards/stripe": { body: JSON.stringify({ name: "Stripe" }) },
    "https://jobs.ashbyhq.com/notion": { body: "<html><title>Notion Jobs</title></html>" },
    "https://jobs.lever.co/palantir": { body: "<html><title>Palantir Technologies</title></html>" },
    "https://apply.workable.com/api/v1/widget/accounts/predoc": { body: JSON.stringify({ name: "Predoc", jobs: [] }) },
    "https://apply.workable.com/api/v1/widget/accounts/hirehawk": { body: JSON.stringify({ name: "HireHawk", jobs: [] }) },
    "https://api.smartrecruiters.com/v1/companies/Acumatica/postings?limit=1": {
      body: JSON.stringify({ content: [{ company: { identifier: "Acumatica", name: "Acumatica" } }] }),
    },
  });
  assert.equal(await officialCompanyName("greenhouse", "stripe", names), "Stripe");
  assert.equal(await officialCompanyName("ashby", "notion", names), "Notion");
  assert.equal(await officialCompanyName("lever", "palantir", names), "Palantir Technologies");
  assert.equal(await officialCompanyName("workable", "predoc", names), "Predoc");
  assert.equal(await officialCompanyName("workable", "hirehawk", names), "HireHawk");
  assert.equal(await officialCompanyName("smartrecruiters", "Acumatica", names), "Acumatica");
});

test("a slug, empty name, or 404 stays missing and is not invented", async () => {
  const names = fetcher({
    "https://boards-api.greenhouse.io/v1/boards/temporal": { body: JSON.stringify({ name: "temporal" }) },
    "https://boards-api.greenhouse.io/v1/boards/emptyco": { body: JSON.stringify({ name: "  " }) },
    "https://boards-api.greenhouse.io/v1/boards/retool": { status: 404, body: JSON.stringify({ error: "Job board not found" }) },
    "https://jobs.ashbyhq.com/missing": { status: 404, body: "<html><title>Jobs</title></html>" },
    "https://jobs.lever.co/missing": { status: 404, body: "<html><title>Not found – 404 error</title></html>" },
    "https://apply.workable.com/api/v1/widget/accounts/predoc": { body: JSON.stringify({ name: "predoc" }) },
    "https://apply.workable.com/api/v1/widget/accounts/blank": { body: JSON.stringify({ name: "" }) },
    "https://apply.workable.com/api/v1/widget/accounts/gone": { status: 404, body: "Not Found" },
    "https://api.smartrecruiters.com/v1/companies/slugco/postings?limit=1": {
      body: JSON.stringify({ content: [{ company: { identifier: "slugco", name: "slugco" } }] }),
    },
    "https://api.smartrecruiters.com/v1/companies/emptyboard/postings?limit=1": {
      body: JSON.stringify({ totalFound: 0, content: [] }),
    },
    "https://api.smartrecruiters.com/v1/companies/gone/postings?limit=1": { status: 404, body: "" },
  });
  assert.equal(await officialCompanyName("greenhouse", "temporal", names), "");
  assert.equal(await officialCompanyName("greenhouse", "emptyco", names), "");
  assert.equal(await officialCompanyName("greenhouse", "retool", names), "");
  assert.equal(await officialCompanyName("ashby", "missing", names), "");
  assert.equal(await officialCompanyName("lever", "missing", names), "");
  assert.equal(await officialCompanyName("workable", "predoc", names), "");
  assert.equal(await officialCompanyName("workable", "blank", names), "");
  assert.equal(await officialCompanyName("workable", "gone", names), "");
  assert.equal(await officialCompanyName("smartrecruiters", "slugco", names), "");
  assert.equal(await officialCompanyName("smartrecruiters", "emptyboard", names), "");
  assert.equal(await officialCompanyName("smartrecruiters", "gone", names), "");
  assert.equal(acceptedOfficialName("pomelo-care", "pomelo-care"), "");
});

test("discovery reads only the ATS name URL, not a Tavily title, snippet, or host", async () => {
  const seen: string[] = [];
  const names: OfficialNameFetcher = async (url) => {
    seen.push(url);
    return { status: 200, body: JSON.stringify({ jobs: [] }) };
  };
  assert.equal(await officialCompanyName("workable", "predoc", names), "");
  assert.deepEqual(seen, ["https://apply.workable.com/api/v1/widget/accounts/predoc"]);
  assert.equal(officialNameRequest("workable", "predoc")?.url, "https://apply.workable.com/api/v1/widget/accounts/predoc");
  assert.equal(officialNameRequest("smartrecruiters", "Acumatica")?.url.includes("jobs.smartrecruiters.com"), false);
  assert.equal(await officialCompanyName("unknown", "predoc", names), "");
});

test("a missing official name keeps the board rejected and disabled", () => {
  const review = missingOfficialNameReview({
    provider: "workable",
    identifier: "predoc",
    boardUrl: "https://apply.workable.com/predoc",
  });
  assert.equal(review.reason, "missing_official_name");
  assert.equal(review.decision, "rejected");
  assert.equal(review.enabled, false);
  assert.equal(review.qualifyingJobCount, 0);
});

test("filling an official name does not by itself enable a board", () => {
  assert.equal(acceptedOfficialName("Predoc", "predoc"), "Predoc");
  const rejected = autoApprovalForNewSource({
    alreadySaved: false,
    autoApproveEnabled: true,
    decision: "rejected",
    qualifyingJobs: [],
  });
  assert.equal(rejected.approve, false);
  assert.equal(rejected.reason, "not_qualifying");
  const incomplete = autoApprovalForNewSource({
    alreadySaved: false,
    autoApproveEnabled: true,
    decision: "pending_approval",
    qualifyingJobs: [{ title: "Revenue Operations Manager", applyUrl: "https://apply.workable.com/j/1/apply", salary: "" }],
  });
  assert.equal(incomplete.approve, false);
  const qualifying = autoApprovalForNewSource({
    alreadySaved: false,
    autoApproveEnabled: true,
    decision: "pending_approval",
    qualifyingJobs: [
      {
        title: "Revenue Operations Manager",
        applyUrl: "https://apply.workable.com/j/1/apply",
        salary: "USD 145000–165000 year",
      },
    ],
  });
  assert.equal(qualifying.approve, true);
});
