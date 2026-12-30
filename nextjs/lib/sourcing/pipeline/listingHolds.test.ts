import assert from "node:assert/strict";
import test from "node:test";
import { seedCompanyRename, SOURCING_SEED_BOARDS } from "../seedBoards";
import {
  EVENING_AUDIT_KEEP,
  EVENING_AUDIT_UNPUBLISH,
  eveningAuditKeepsJob,
  salaryIsOteOnlyExternalId,
  sourcedRefreshKeepsJob,
} from "./listingHolds";

test("the evening audit unpublishes the six named cards and keeps both Tiberius roles", () => {
  const drop = EVENING_AUDIT_UNPUBLISH.map((item) => item.jobId);
  assert.deepEqual([...drop], [
    "adfb4d0f-5e05-44d0-a8fa-425e9cbabd5f",
    "ec3eb34b-85c2-4480-bfb2-dcb9d475de97",
    "da4fa1d6-c243-4719-b246-bbf838bc8909",
    "37ca9916-3084-42e5-8db9-5157db0d874b",
    "c24ef5d9-0600-4445-a5be-ef44f135b0ab",
    "2affded3-1eea-4f92-b051-eca84527e591",
  ]);
  const dropped = new Set<string>(drop);
  for (const id of EVENING_AUDIT_KEEP) assert.equal(dropped.has(id), false);
  assert.ok(EVENING_AUDIT_KEEP.includes("976c1a2f-074b-4417-be3f-2129b77be54a"));
  assert.ok(EVENING_AUDIT_KEEP.includes("5a9b486f-9eaf-4558-b629-418f51bca292"));
  assert.equal(eveningAuditKeepsJob("060f6e02-17bb-44b2-8a75-73ba9a1c8922"), true);
  assert.equal(eveningAuditKeepsJob("c24ef5d9-0600-4445-a5be-ef44f135b0ab"), false);
  assert.equal(sourcedRefreshKeepsJob("09e27767-0866-4097-8401-cf2a2679625b"), true);
  assert.equal(sourcedRefreshKeepsJob("31573afd-fdd0-4a68-9950-cb46e1ffb4bf"), false);
});

test("only the two PermitFlow OTE postings count as having no separate base", () => {
  assert.equal(salaryIsOteOnlyExternalId("8a4f2835-e2f1-4d7b-8f92-6f4bf639be7e"), true);
  assert.equal(salaryIsOteOnlyExternalId("88554acb-8afe-4804-81bb-dc981ea37819"), true);
  assert.equal(salaryIsOteOnlyExternalId("a0d6ecf0-b113-472e-af77-95a535fc4f9d"), false);
  assert.equal(salaryIsOteOnlyExternalId("457c46da-e415-4a6f-9169-da17c944b386"), false);
});

test("the Ashby board still uses the augurai slug and the public name is Augur", () => {
  const board = SOURCING_SEED_BOARDS.find((item) => item.atsIdentifier === "augurai");
  assert.equal(board?.displayName, "Augur");
  assert.equal(board?.baseUrl, "https://jobs.ashbyhq.com/augurai");
  assert.equal(seedCompanyRename("augurai", "Augurai", "Augur"), "Augur");
  assert.equal(seedCompanyRename("instructure", "Instructure, Inc.", "Instructure"), null);
  assert.equal(seedCompanyRename("checkr", "Checkr", "Checkr"), null);
});
