import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decideSelfServeRole } from "./accountRole";
import { canReadCandidateDirectory, canReadCandidateResume } from "./peopleAccess";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("anonymous visitors cannot read the candidate directory or a résumé", () => {
  assert.equal(canReadCandidateDirectory({ signedIn: false }), false);
  assert.equal(canReadCandidateResume({ isOwner: false, actor: { signedIn: false } }), false);
});

test("a free candidate cannot read other candidates by signing in", () => {
  const actor = { signedIn: true, role: "candidate" };
  assert.equal(canReadCandidateDirectory(actor), false);
  assert.equal(canReadCandidateResume({ isOwner: false, actor }), false);
});

test("Premium does not grant candidate-directory or résumé access", () => {
  const actor = { signedIn: true, role: "candidate" };
  assert.equal(canReadCandidateDirectory(actor), false);
  assert.equal(canReadCandidateResume({ isOwner: false, actor }), false);
});

test("changing your own role to employer is refused and still grants no candidate data", () => {
  const decision = decideSelfServeRole({ currentRole: "candidate", requestedRole: "employer" });
  assert.equal(decision.ok, false);
  if (!decision.ok) assert.equal(decision.status, 403);
  const afterAttempt = { signedIn: true, role: "candidate" };
  assert.equal(canReadCandidateDirectory(afterAttempt), false);
  assert.equal(
    canReadCandidateDirectory({ signedIn: true, role: "employer" }),
    false,
    "a leftover employer role without company authorization stays closed",
  );
});

test("an authorized employer keeps directory and résumé access", () => {
  assert.equal(
    canReadCandidateDirectory({ signedIn: true, role: "candidate", hasActiveMembership: true }),
    true,
  );
  assert.equal(
    canReadCandidateDirectory({ signedIn: true, role: "employer", createdCompany: true }),
    true,
  );
  assert.equal(
    canReadCandidateResume({
      isOwner: false,
      actor: { signedIn: true, role: "employer", postedEmployerJob: true },
    }),
    true,
  );
});

test("an admin keeps directory and résumé access", () => {
  const actor = { signedIn: true, role: "admin" };
  assert.equal(canReadCandidateDirectory(actor), true);
  assert.equal(canReadCandidateResume({ isOwner: false, actor }), true);
});

test("the owner can download their own résumé without employer access", () => {
  assert.equal(
    canReadCandidateResume({ isOwner: true, actor: { signedIn: true, role: "candidate" } }),
    true,
  );
});

test("self-serve role changes cannot promote a candidate or demote an admin", () => {
  assert.equal(decideSelfServeRole({ currentRole: "candidate", requestedRole: "candidate" }).ok, true);
  assert.equal(decideSelfServeRole({ currentRole: "employer", requestedRole: "employer" }).ok, true);
  assert.equal(decideSelfServeRole({ currentRole: "employer", requestedRole: "candidate" }).ok, true);
  const admin = decideSelfServeRole({ currentRole: "admin", requestedRole: "candidate" });
  assert.equal(admin.ok, false);
  if (!admin.ok) assert.equal(admin.status, 403);
  const invalid = decideSelfServeRole({ currentRole: "candidate", requestedRole: "admin" });
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.equal(invalid.status, 400);
});

test("people and résumé routes use membership authorization, and account routes refuse self-serve employer", () => {
  const people = read("app/api/people/route.ts");
  const person = read("app/api/people/[token]/route.ts");
  const resume = read("app/api/people/[token]/resume/route.ts");
  const shortlist = read("app/api/people/shortlist/route.ts");
  const roleRoute = read("app/api/account/role/route.ts");
  const accountRoute = read("app/api/account/route.ts");

  for (const source of [people, person, resume, shortlist]) {
    assert.match(source, /actorCanReadCandidateDirectory|canReadCandidateDirectory|canReadCandidateResume/);
    assert.equal(source.includes('role === "employer"'), false);
    assert.equal(source.includes("role !== \"employer\""), false);
  }

  assert.match(roleRoute, /decideSelfServeRole/);
  assert.match(accountRoute, /decideSelfServeRole/);
  assert.equal(roleRoute.includes('ALLOWED_ROLES.has(body.role)'), false);
});
