import assert from "node:assert/strict";
import test from "node:test";
import { inferWorkMode } from "../../workMode";
import { detectEmploymentType } from "../normalization/employmentType";
import { buildSourcedJobContentPatch, sourcedPublishBlockers } from "./syncPublishedJobs";
import {
  clearedForWorldwideRepublish,
  discoveryMarketBlockers,
  discoverySourceKey,
  payBelowBoard,
  payIsZero,
  waitingOnClearedHybridMarket,
} from "./discoveryPublishGate";

const usRemote = "This role is remote for anyone in the United States. ".repeat(8);

test("an empty location still qualifies when the description confirms US remote", () => {
  assert.deepEqual(
    discoveryMarketBlockers({
      title: "Revenue Operations Manager",
      location_text: "",
      remote_policy: "Remote",
      description_clean: usRemote,
    }),
    [],
  );
});

test("explicit Remote can publish with no country", () => {
  assert.deepEqual(
    discoveryMarketBlockers({
      title: "Revenue Operations Manager",
      location_text: "Remote",
      remote_policy: "Remote",
      description_clean: "This role is remote.",
    }),
    [],
  );
});

test("a bare Remote is not treated as a missing geographic restriction", () => {
  assert.deepEqual(
    discoveryMarketBlockers({
      title: "Revenue Operations Manager",
      location_text: "Remote",
      remote_policy: "Remote",
      description_clean: "This role is remote. No country is listed.",
    }),
    [],
  );
  const excluded = discoveryMarketBlockers({
    title: "Revenue Operations Manager",
    location_text: "Remote",
    remote_policy: "Remote",
    description_clean: "This role is remote, but is not eligible to be hired in CA, NY.",
  });
  assert.equal(excluded.includes("geo_restriction"), true);
  assert.equal(excluded.includes("remote_unconfirmed"), false);
});

test("Remote - USA or Canada can publish when the United States is explicit", () => {
  assert.deepEqual(
    discoveryMarketBlockers({
      title: "Revenue Operations Partner",
      location_text: "Remote - USA or Canada",
      remote_policy: "Remote",
      description_clean: "Compensation is listed on the official posting.",
    }),
    [],
  );
});

test("United States without a remote confirmation stays unpublished", () => {
  assert.deepEqual(
    discoveryMarketBlockers({
      title: "Senior Revenue Operations Manager",
      location_text: "United States",
      remote_policy: "",
      description_clean: "The team sits in the United States.",
    }),
    ["remote_unconfirmed"],
  );
});

test("a city or remote mix stays unpublished", () => {
  assert.deepEqual(
    discoveryMarketBlockers({
      title: "Revenue Operations Manager",
      location_text: "New York, NY or Remote",
      remote_policy: "",
    }),
    ["remote_unconfirmed"],
  );
});

test("an explicit US hybrid can publish and stays Hybrid in the public label", () => {
  const job = {
    title: "Revenue Operations Manager",
    location_text: "New York, NY",
    remote_policy: "Hybrid",
    description_clean: "This is a hybrid role based in New York.",
  };
  assert.deepEqual(discoveryMarketBlockers(job), []);
  assert.equal(
    inferWorkMode({
      title: job.title,
      remotePolicy: job.remote_policy,
      location: job.location_text,
      description: job.description_clean,
    }),
    "Hybrid",
  );
});

test("hybrid in another country can publish, and hybrid without a country stays unpublished", () => {
  for (const location of [
    "Berlin",
    "Dublin, Ireland",
    "Paris, France",
    "Amsterdam, Netherlands",
    "Madrid, Spain",
    "Sydney, Australia",
    "London, United Kingdom or Berlin",
  ]) {
    assert.deepEqual(
      discoveryMarketBlockers({
        title: "Revenue Operations Manager",
        location_text: location,
        remote_policy: "Hybrid",
        description_clean: "This is a hybrid role.",
      }),
      [],
      location,
    );
  }
  assert.deepEqual(
    discoveryMarketBlockers({
      title: "Revenue Operations Manager",
      location_text: "",
      remote_policy: "Hybrid",
      description_clean: "This is a hybrid role.",
    }),
    ["geo_unconfirmed"],
  );
});

test("confirmed hybrid in Canada or the UK can publish, and Full-time stays the employment type", () => {
  for (const location of ["Toronto, Canada", "London, United Kingdom", "London", "Calgary, AB", "Manchester, England"]) {
    const job = {
      title: "Revenue Operations Manager",
      location_text: location,
      remote_policy: "Hybrid",
      description_clean: "This is a full-time hybrid role. The team is in the office three days a week.",
    };
    assert.deepEqual(discoveryMarketBlockers(job), [], location);
    assert.equal(
      inferWorkMode({
        title: job.title,
        remotePolicy: job.remote_policy,
        location: job.location_text,
        description: job.description_clean,
      }),
      "Hybrid",
      location,
    );
    assert.equal(
      detectEmploymentType({
        title: job.title,
        description: job.description_clean,
        locationText: job.location_text,
        remotePolicy: job.remote_policy,
        headerText: "Full-time",
      }).type,
      "Full-time",
      location,
    );
  }

  const stored = buildSourcedJobContentPatch(
    {
      id: "ca-hybrid",
      source_id: "s1",
      source_type: "lever",
      payload_hash: "abc",
      published_job_id: null,
      apply_url: "https://jobs.lever.co/acme/ca",
      title: "Revenue Operations Manager",
      location_text: "Toronto, Canada",
      remote_policy: "Hybrid",
      posted_at: "2026-10-01T00:00:00.000Z",
      description_clean: "Revenue operations scope for a full-time hybrid role. ".repeat(12),
      salary_text_raw: "CA$140,000–CA$160,000 a year",
      salary_amount_min: 140000,
      salary_amount_max: 160000,
      salary_currency: "CAD",
      salary_period: "year",
      salary_present: true,
      publish_status: "not_published",
      provenance: { employment_type: "Full-time" },
    },
    { applyUrl: "https://jobs.lever.co/acme/ca", lastSeenAt: "2026-12-03T12:00:00.000Z" },
  );
  assert.equal(stored.remote_policy, "Hybrid");
  assert.equal(stored.type, "Full-time");
});

test("on-site, unconfirmed remote, missing salary, and unconfirmed currency stay unpublished", () => {
  assert.deepEqual(
    discoveryMarketBlockers({
      title: "Revenue Operations Manager",
      location_text: "Toronto, Canada",
      remote_policy: "",
      description_clean: "The team sits in Toronto.",
    }),
    ["remote_unconfirmed"],
  );
  assert.deepEqual(
    discoveryMarketBlockers({
      title: "Revenue Operations Manager",
      location_text: "London or Remote",
      remote_policy: "",
    }),
    ["remote_unconfirmed"],
  );

  const desc = "Revenue operations scope. ".repeat(20);
  const ready = {
    id: "uk-hybrid",
    source_id: "s1",
    source_type: "greenhouse",
    payload_hash: "abc",
    published_job_id: null,
    apply_url: "https://boards.greenhouse.io/acme/jobs/9",
    title: "Revenue Operations Manager",
    location_text: "London, United Kingdom",
    remote_policy: "Hybrid",
    posted_at: "2026-10-01T00:00:00.000Z",
    description_clean: desc,
    salary_text_raw: "£90,000–£110,000 a year",
    salary_amount_min: 90000 as number | null,
    salary_amount_max: 110000 as number | null,
    salary_currency: "GBP" as string | null,
    salary_period: "year",
    salary_present: true,
    publish_status: "not_published",
    provenance: { employment_type: "Full-time" },
  };
  const blockersFor = (job: typeof ready) => {
    const reasons = sourcedPublishBlockers(job, 90, "auto_publish_candidate");
    for (const reason of discoveryMarketBlockers(job)) {
      if (!reasons.includes(reason)) reasons.push(reason);
    }
    return reasons;
  };
  assert.deepEqual(blockersFor(ready), []);
  assert.ok(blockersFor({ ...ready, salary_present: false, salary_amount_min: null, salary_amount_max: null }).includes("salary_missing"));
  assert.ok(blockersFor({ ...ready, salary_currency: null }).includes("salary_currency_unconfirmed"));
  assert.ok(blockersFor({ ...ready, title: "Account Executive" }).includes("off_niche_title"));
  assert.equal(payBelowBoard({ salary_amount_min: 140000, salary_amount_max: 160000, salary_period: "year", salary_currency: "CAD" }), false);
  assert.equal(payBelowBoard({ salary_amount_min: 90000, salary_amount_max: 110000, salary_period: "year", salary_currency: "GBP" }), false);
  assert.equal(payBelowBoard({ salary_amount_min: 90000, salary_amount_max: 120000, salary_period: "year", salary_currency: "CAD" }), false);
  assert.equal(payIsZero({ salary_amount_min: 90000, salary_amount_max: 120000 }), false);
  assert.equal(payIsZero({ salary_amount_min: 0, salary_amount_max: 0 }), true);
  const zero = blockersFor({ ...ready, salary_amount_min: 0, salary_amount_max: 0, salary_currency: "EUR", salary_text_raw: "EUR 0-0" });
  assert.ok(zero.includes("salary_zero"));
  assert.equal(zero.includes("salary_below_board"), false);
  assert.deepEqual(
    blockersFor({ ...ready, salary_amount_min: 90000, salary_amount_max: 120000, salary_currency: "CAD", salary_text_raw: "CAD 90000-120000" }),
    [],
  );
});

test("a named remote country can publish, and a low USD rate cannot", () => {
  assert.deepEqual(
    discoveryMarketBlockers({
      title: "Revenue Operations Manager",
      location_text: "Remote - United Kingdom",
      remote_policy: "Remote",
    }),
    [],
  );
  assert.equal(payBelowBoard({ salary_amount_min: 21, salary_amount_max: 21, salary_period: "hour", salary_currency: "USD" }), true);
  assert.equal(payBelowBoard({ salary_amount_min: 3000, salary_amount_max: 4000, salary_period: "month", salary_currency: "USD" }), true);
  assert.equal(payBelowBoard({ salary_amount_min: 80000, salary_amount_max: 90000, salary_period: "year", salary_currency: "USD" }), false);
  assert.equal(payBelowBoard({ salary_amount_min: 105000, salary_amount_max: 125000, salary_period: "year", salary_currency: "CAD" }), false);
});

test("Toast hybrid policy is not labeled Remote, and Twilio exclusions are not dropped", () => {
  const toast = discoveryMarketBlockers({
    title: "Manager, Marketing Operations - Ad Tech Lead",
    location_text: "Remote",
    remote_policy: "Remote",
    description_clean: "Our Approach to Hybrid Working. We embrace a hybrid work model and publish in-office expectations by region.",
  });
  assert.equal(toast.includes("work_mode_conflict") || toast.includes("geo_unconfirmed"), true);
  assert.ok(
    discoveryMarketBlockers({
      title: "Revenue Operations Manager",
      location_text: "Remote",
      remote_policy: "Remote",
      description_clean: "The company describes a hybrid work model for this role.",
    }).includes("work_mode_conflict"),
  );
  assert.ok(
    discoveryMarketBlockers({
      title: "Marketing Operations Manager",
      location_text: "Remote - US",
      remote_policy: "Remote",
      description_clean: "This role will be remote, but is not eligible to be hired in CA, CT, NJ, NY, PA, WA.",
    }).includes("geo_restriction"),
  );
});

test("a remote role outside the US with a country is not dropped for geography", () => {
  for (const location of [
    "Remote - United Kingdom",
    "Remote - Germany",
    "Remote - Ireland",
    "Remote - France",
    "Remote - Netherlands",
    "Remote - Spain",
    "Remote - Australia",
    "Remote - Canada",
  ]) {
    assert.deepEqual(
      discoveryMarketBlockers({
        title: "Revenue Operations Manager",
        location_text: location,
        remote_policy: "Remote",
        description_clean: "This role is remote. Compensation is listed on the posting.",
      }),
      [],
      location,
    );
  }
});

test("only a skip that named outside_us is waiting when a remote or hybrid country now clears", () => {
  const london = {
    title: "Revenue Operations Manager",
    location_text: "London, United Kingdom",
    remote_policy: "Hybrid",
    description_clean: "This is a hybrid role based in London.",
    publish_notes: "Not eligible for auto-publish. outside_us",
    salary_present: true,
    salary_amount_min: 90000,
    salary_amount_max: 110000,
    salary_currency: "GBP",
  };
  assert.equal(waitingOnClearedHybridMarket(london), true);
  assert.equal(waitingOnClearedHybridMarket({ ...london, location_text: "Berlin" }), true);
  assert.equal(
    waitingOnClearedHybridMarket({
      ...london,
      location_text: "Remote - Germany",
      remote_policy: "Remote",
    }),
    true,
  );
  assert.equal(waitingOnClearedHybridMarket({ ...london, publish_notes: "Not eligible for auto-publish. salary_missing" }), false);
  assert.equal(clearedForWorldwideRepublish(london), true);
  assert.equal(clearedForWorldwideRepublish({ ...london, title: "Software Engineer" }), false);
  assert.equal(clearedForWorldwideRepublish({ ...london, title: "Revenue Operations talent pool" }), false);
  assert.equal(clearedForWorldwideRepublish({ ...london, salary_present: false, salary_amount_min: null, salary_amount_max: null }), false);
  assert.equal(clearedForWorldwideRepublish({ ...london, salary_amount_min: 0, salary_amount_max: 0, salary_currency: "EUR" }), false);
  assert.equal(
    waitingOnClearedHybridMarket({
      ...london,
      location_text: "Berlin",
      remote_policy: "Onsite",
      description_clean: "The team sits in Berlin.",
    }),
    false,
  );
});

test("a catalog city in the US, Canada, or the UK confirms hybrid, and an unknown city does not", () => {
  for (const location of ["San Francisco", "Denver", "NYC Office", "Auror Denver Office", "Toronto", "London"]) {
    assert.deepEqual(
      discoveryMarketBlockers({
        title: "Deal Desk Manager",
        location_text: location,
        remote_policy: "Hybrid",
        description_clean: "This is a hybrid role.",
      }),
      [],
      location,
    );
  }
  assert.deepEqual(
    discoveryMarketBlockers({
      title: "Deal Desk Manager",
      location_text: "Boise",
      remote_policy: "Hybrid",
      description_clean: "This is a hybrid role.",
    }),
    ["geo_unconfirmed"],
  );
  assert.deepEqual(
    discoveryMarketBlockers({
      title: "Deal Desk Manager",
      location_text: "San Francisco or Berlin",
      remote_policy: "Hybrid",
      description_clean: "This is a hybrid role.",
    }),
    [],
  );
});

test("explicit hybrid with a conflicting posting stays in manual review, and a conflicting onsite label does too", () => {
  assert.ok(
    discoveryMarketBlockers({
      title: "Revenue Operations Manager",
      location_text: "San Francisco",
      remote_policy: "Hybrid",
      description_clean: "This role is fully remote.",
    }).includes("work_mode_conflict"),
  );
  const onsiteLabel = discoveryMarketBlockers({
    title: "Revenue Operations Manager",
    location_text: "Denver",
    remote_policy: "Onsite",
    description_clean: "Our hybrid rhythm is Monday through Thursday in the office.",
  });
  assert.ok(onsiteLabel.includes("work_mode_conflict"));
  assert.equal(onsiteLabel.includes("onsite_only"), false);
  assert.ok(
    discoveryMarketBlockers({
      title: "Revenue Operations Manager",
      location_text: "Denver",
      remote_policy: "Onsite",
      description_clean: "This role is office-based.",
    }).includes("onsite_only"),
  );
});

test("only a provider and identifier mark a discovery source", () => {
  assert.equal(discoverySourceKey("Ashby", "Pomelo-Care"), "ashby:pomelo-care");
  assert.equal(discoverySourceKey("greenhouse", ""), "");
});
