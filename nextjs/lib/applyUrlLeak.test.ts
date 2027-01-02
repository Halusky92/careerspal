import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decideApplyAccess, omitPublicApplyUrl } from "./applyAccess";
import { resolveBoardTier, tierForPublicList } from "./boardAccess";
import { inboxCard, type InboxJobRow } from "./alerts/inboxCard";
import { publicBoardModel, publicMatchBoard, toViewerCard } from "./boardFilterIndex";
import { toBoardCard } from "./boardListQuery";
import { publicJobPostingLd } from "./jobPostingLd";
import type { Job } from "../types";

const APPLY = "https://jobs.example/secret/apply";
const now = Date.parse("2026-12-30T12:00:00Z");

function role(partial: Partial<Job> & { id: string }): Job {
  return {
    id: partial.id,
    title: partial.title || "Business Operations Manager",
    company: partial.company || "Northwind",
    location: partial.location || "Remote",
    type: "Full-time",
    salary: "$90k",
    postedAt: "1w ago",
    category: "Operations",
    description: partial.description || "Own the weekly operations review.",
    tags: [],
    remotePolicy: "Remote",
    logo: "",
    applyUrl: APPLY,
    timestamp: partial.timestamp ?? now - 20 * 24 * 60 * 60 * 1000,
    publishedAt: partial.publishedAt,
    origin: partial.origin,
    status: "published",
  };
}

function source(path: string) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

test("anonymous and free Apply stay closed, Premium and admin can continue", () => {
  assert.equal(resolveBoardTier({ signedIn: false }), "guest");
  assert.equal(resolveBoardTier({ signedIn: true, role: "candidate" }), "registered");
  assert.equal(resolveBoardTier({ signedIn: true, role: "employer" }), "registered");
  assert.equal(resolveBoardTier({ signedIn: true, role: "admin" }), "paid");
  assert.equal(
    resolveBoardTier({ signedIn: true, role: "candidate", premiumUntil: new Date(Date.now() + 86_400_000).toISOString() }),
    "paid",
  );
  assert.equal(tierForPublicList({ signedIn: true, role: "admin" }), "paid");

  assert.deepEqual(decideApplyAccess({ found: true, status: "published", tier: "guest", applyReady: true }), { kind: "signup" });
  assert.deepEqual(decideApplyAccess({ found: true, status: "published", tier: "registered", applyReady: true }), { kind: "plan" });
  assert.deepEqual(decideApplyAccess({ found: true, status: "published", tier: "paid", applyReady: true }), { kind: "redirect" });
});

test("public board, match, inbox, and catalog cards do not carry the Apply URL", () => {
  const jobs = [role({ id: "public-role" })];
  const model = publicBoardModel(jobs, now);
  const packed = JSON.stringify({
    model,
    matches: publicMatchBoard(jobs, now),
    card: toViewerCard(jobs[0]),
    catalog: toBoardCard(jobs[0]),
    inbox: inboxCard({
      id: "public-role",
      title: "Business Operations Manager",
      href: "/jobs/public-role",
      apply_url: APPLY,
    } satisfies InboxJobRow),
    omitted: omitPublicApplyUrl(jobs[0]),
  });
  assert.equal(packed.includes(APPLY), false);
  assert.equal("applyUrl" in model.cards[0], false);
  assert.equal("applyUrl" in publicMatchBoard(jobs, now)[0], false);
});

test("public job GET omits Apply URL unless the viewer owns the listing or is admin", () => {
  const route = source("../app/api/jobs/[id]/route.ts");
  assert.match(route, /isOwner \|\| isAdmin \? mapped : omitPublicApplyUrl\(mapped\)/);
  assert.match(route, /private, no-store/);
  assert.equal(route.includes("tier === \"paid\""), false);
});

test("Apply returns the employer URL only after the Premium check", () => {
  const route = source("../app/api/jobs/[id]/apply/route.ts");
  assert.match(route, /decideApplyAccess/);
  assert.match(route, /return NextResponse\.json\(\{ url: String\(data\?\.apply_url \|\| ""\)\.trim\(\) \}\)/);
  assert.match(route, /kind: "signup"|decision\.kind === "signup"/);
  assert.match(route, /decision\.kind === "plan"/);
  assert.match(route, /tierForPublicList/);
  assert.match(route, /stripe_subscription_status/);
  assert.equal(route.includes("resolveBoardTier"), false);
});

test("an active subscription without an until date still counts as paid for Apply", () => {
  assert.equal(
    tierForPublicList({ signedIn: true, role: "candidate", subscriptionStatus: "active" }),
    "paid",
  );
  assert.equal(
    tierForPublicList({ signedIn: true, role: "candidate", subscriptionStatus: "trialing" }),
    "paid",
  );
  assert.equal(
    tierForPublicList({ signedIn: true, role: "candidate", subscriptionStatus: "canceled" }),
    "registered",
  );
  assert.equal(tierForPublicList({ signedIn: true, role: "employer" }), "registered");
});

test("job page HTML and RSC drop the Apply URL after JSON-LD", () => {
  const page = source("../app/jobs/[slug]/page.tsx");
  assert.match(page, /publicJobPostingLd/);
  assert.match(page, /omitPublicApplyUrl\(job\)/);
  assert.match(page, /SimilarRoles job=\{listing\}/);
  assert.match(page, /RoleAlerts job=\{listing\}/);
  assert.match(page, /signupPromptFromJob\(listing, canonicalPath\)/);
  assert.match(page, /FeaturedBadge job=\{listing\}/);
  assert.match(page, /NewListingBadge job=\{listing\}/);
  assert.equal(page.includes("applyUrl:"), false);
  assert.equal(page.includes("signupPromptFromJob(job"), false);
  assert.equal(page.includes("FeaturedBadge job={job}"), false);
  assert.equal(page.includes("NewListingBadge job={job}"), false);
});

test("JSON-LD keeps the CareersPal URL and does not emit the external Apply URL", () => {
  const listing = role({
    id: "seo-role",
    location: "Remote - US",
    timestamp: now - 2 * 24 * 60 * 60 * 1000,
    description: "Own the weekly operations review and keep the board current.",
  });
  const canonical = "https://www.careerspal.com/jobs/seo-role";
  const ld = publicJobPostingLd(listing, canonical, now);
  assert.ok(ld);
  const packed = JSON.stringify(ld);
  assert.equal(ld?.url, canonical);
  assert.equal(packed.includes(APPLY), false);
  assert.equal(packed.includes("applyUrl"), false);
  assert.equal(packed.includes("directApply"), false);
});

test("employer and admin job APIs still read Apply URL on the server", () => {
  const employer = source("../app/api/employer/jobs/[id]/route.ts");
  const admin = source("../app/api/admin/jobs/route.ts");
  const inbox = source("../app/api/alerts/inbox/route.ts");
  const compass = source("../app/api/compass/route.ts");
  assert.match(employer, /requireEmployer/);
  assert.match(employer, /mapSupabaseJob/);
  assert.match(admin, /role !== "admin"/);
  assert.match(admin, /apply_url/);
  assert.match(inbox, /inboxCard\(row\)/);
  assert.match(compass, /jobs\.map\(\(job\) => toBoardCard\(job\)\)/);
});
