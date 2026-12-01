import assert from "node:assert/strict";
import test from "node:test";
import { spreadCompanies } from "./companySpread";

test("the next role from a company waits until other companies have been shown", () => {
  const rows = [
    { id: "t1", company: "Tekion" },
    { id: "t2", company: "Tekion" },
    { id: "t3", company: "Tekion" },
    { id: "f", company: "Flagler" },
    { id: "l", company: "Leap" },
  ];
  assert.deepEqual(
    spreadCompanies(rows).map((job) => job.id),
    ["t1", "f", "l", "t2", "t3"],
  );
});
