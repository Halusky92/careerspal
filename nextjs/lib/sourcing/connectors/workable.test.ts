import assert from "node:assert/strict";
import test from "node:test";
import { mergeWorkableDetail } from "./workable";

test("a Workable detail keeps the list title and apply link and folds the description", () => {
  const merged = mergeWorkableDetail(
    {
      shortcode: "ABC123",
      title: "Revenue Operations Manager",
      application_url: "https://apply.workable.com/j/ABC123/apply",
      telecommuting: false,
      city: "Austin",
      country: "United States",
    },
    {
      description: "<p>Own the revenue process.</p>",
      requirements: "<p>Five years.</p>",
      benefits: "",
      remote: true,
      workplace: "remote",
      department: ["Revenue", "Operations"],
    },
  );
  assert.equal(merged.title, "Revenue Operations Manager");
  assert.equal(merged.application_url, "https://apply.workable.com/j/ABC123/apply");
  assert.equal(merged.telecommuting, true);
  assert.equal(merged.department, "Revenue, Operations");
  assert.match(merged.description || "", /Own the revenue process/);
  assert.match(merged.description || "", /Five years/);
});
