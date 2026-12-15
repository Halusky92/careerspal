import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { homeSearchSuggestions } from "./homeSearch";

test("homepage search suggests titles, companies, and categories from loaded roles", () => {
  const matches = homeSearchSuggestions(
    [
      { title: "Revenue Operations Lead", company: "Northwind", category: "Marketing & Growth Ops" },
      { title: "Revenue Operations Lead", company: "Northwind", category: "Marketing & Growth Ops" },
      { title: "Systems Analyst", company: "Fabrikam", category: "Systems Design" },
    ],
    "rev",
    { companies: ["Revolut", "Acme"] },
  );
  assert.deepEqual(
    matches.map((item) => `${item.kind}:${item.label}`),
    ["title:Revenue Operations Lead", "company:Revolut", "category:RevOps"],
  );
  assert.equal(homeSearchSuggestions([], "   ").length, 0);
  assert.equal(homeSearchSuggestions([{ title: "Systems Analyst", company: "Fabrikam", category: "Systems Design" }], "zzzz").length, 0);
});

test("homepage chips and search stay on the loaded roles", () => {
  const home = fs.readFileSync(new URL("../app/HomeClient.tsx", import.meta.url), "utf8");
  const chip = fs.readFileSync(new URL("../components/HomeCategoryChip.tsx", import.meta.url), "utf8");
  const sales = fs.readFileSync(new URL("../components/HomeSales.tsx", import.meta.url), "utf8");
  assert.match(home, /searchJobs/);
  assert.match(home, /pickSuggestion/);
  const line = home.indexOf("Your next career move starts here.");
  const form = home.indexOf("<form");
  assert.ok(line > 0 && line < form);
  assert.match(home.slice(line - 80, form), /<p className="mb-3 text-center text-sm text-white">Your next career move starts here\.<\/p>\s*$/);
  const searchForm = home.slice(form, home.indexOf("</form>"));
  assert.match(searchForm, /text-base/);
  assert.match(searchForm, /enterKeyHint="search"/);
  assert.match(searchForm, /aria-label="Clear search"/);
  assert.match(searchForm, /type="button"/);
  assert.match(searchForm, /preventDefault\(\)/);
  assert.equal(searchForm.includes("text-sm text-\\[#231F33\\] outline-none"), false);
  const css = fs.readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /#home-board \.cp-home-search,\s*#home-board \.cp-home-search:focus \{[^}]*font-size: 16px;/);
  assert.equal(home.includes("/api/jobs?"), false);
  assert.match(sales, /<HomeCategoryChip slug=\{item\.slug\} label=\{item\.label\} \/>/);
  assert.equal(chip.includes("href"), false);
  assert.equal(chip.includes("router.push"), false);
  assert.equal(chip.includes("fetch("), false);
  assert.match(chip, /openCategory\(slug\)/);
  assert.match(chip, /getElementById\("home-board"\)/);
});
