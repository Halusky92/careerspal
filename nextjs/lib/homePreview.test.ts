import assert from "node:assert/strict";
import test from "node:test";
import { selectHomeCards } from "./homePreview";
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

test("homepage cards keep Elite ahead of Featured and leave the fourth place to a recent role", () => {
  assert.deepEqual(
    selectHomeCards(jobs, "paid", now).map((job) => job.id),
    ["elite", "featured", "early", "standard"],
  );
});

test("the homepage stacks 10 roles when the board has them", () => {
  const many = Array.from({ length: 12 }, (_, index) =>
    role({
      id: `r${index}`,
      title: "Business Operations Manager",
      planType: "Standard",
      timestamp: now - (index + 3) * 86_400_000,
      publishedAt: new Date(now - (index + 3) * 86_400_000).toISOString(),
    }),
  );
  assert.equal(selectHomeCards(many, "guest", now).length, 10);
  assert.equal(selectHomeCards(many, "paid", now).length, 10);
});

test("a guest does not see a role from the last 24 hours", () => {
  assert.deepEqual(
    selectHomeCards(jobs, "guest", now).map((job) => job.id),
    ["elite", "featured", "standard"],
  );
});
