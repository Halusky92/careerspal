import assert from "node:assert/strict";
import test from "node:test";
import { mentionedPostingTools, toggleTool, toolChipHolds, toolsForCategory, toolsToKeywords, visibleBoardToolGroups, visiblePostingTools } from "./postingTools";

test("toggle adds then removes a tool without duplicates", () => {
  const once = toggleTool(["Notion"], "zapier");
  assert.deepEqual(once, ["Notion", "zapier"]);
  const twice = toggleTool(once, "Zapier");
  assert.deepEqual(twice, ["Notion"]);
});

test("category list puts matching tools first", () => {
  const tools = toolsForCategory("Automation");
  assert.equal(tools[0], "Make");
  assert.ok(tools.includes("Notion"));
});

test("tool chips ignore verbs and words inside other words", () => {
  const text = "workflows that make autonomous reviews excellent for customer segmentation.";
  assert.equal(toolChipHolds("Make", text), false);
  assert.equal(toolChipHolds("Excel", text), false);
  assert.equal(toolChipHolds("Segment", text), false);
  assert.equal(toolChipHolds("Make", "The team runs Make.com scenarios."), true);
  assert.equal(toolChipHolds("Excel", "Daily reporting in Excel."), true);
  assert.equal(toolChipHolds("Segment", "Events go to Segment."), true);
  assert.deepEqual(mentionedPostingTools(text), []);
});

test("a tool stack shows only tools written in the posting", () => {
  const text = "The team works in Salesforce and writes the plan in a spreadsheet.";
  assert.deepEqual(visiblePostingTools(["Make", "Salesforce", "Excel"], text), ["Salesforce"]);
  assert.deepEqual(visiblePostingTools(["Strategic planning"], text), []);
});

test("keywords stay a simple comma list for AI draft", () => {
  assert.equal(toolsToKeywords(["Notion", "Zapier"]), "Notion, Zapier");
});

test("the tools menu keeps a group only when a live role mentions that tool", () => {
  const groups = visibleBoardToolGroups({ Salesforce: 4, Notion: 1 });
  assert.deepEqual(groups.map((group) => group.label), ["CRM", "Collaboration"]);
  assert.deepEqual(groups[0].tools, ["Salesforce"]);
  assert.equal(groups.some((group) => group.tools.includes("HubSpot")), false);
  assert.equal(JSON.stringify(groups).includes("86"), false);
  const kept = visibleBoardToolGroups({ Salesforce: 4 }, ["HubSpot"]);
  assert.deepEqual(kept[0].tools, ["Salesforce", "HubSpot"]);
});
