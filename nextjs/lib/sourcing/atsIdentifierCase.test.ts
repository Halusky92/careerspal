import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  ATS_IDENTIFIER_CASE,
  atsIdentifierAllowsCaseInsensitiveMatch,
  atsIdentifierIsCaseSensitive,
  atsIdentifiersMatch,
  escapeIlikeExact,
  pickExistingSourceRow,
} from "./atsIdentifierCase";
import { lookupExistingSourcingSource } from "./sourceLookup";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

test("each sourced ATS records whether board identifiers are case-sensitive", () => {
  assert.equal(ATS_IDENTIFIER_CASE.greenhouse.caseSensitive, false);
  assert.equal(ATS_IDENTIFIER_CASE.ashby.caseSensitive, false);
  assert.equal(ATS_IDENTIFIER_CASE.smartrecruiters.caseSensitive, false);
  assert.equal(ATS_IDENTIFIER_CASE.lever.caseSensitive, true);
  assert.equal(ATS_IDENTIFIER_CASE.workable.caseSensitive, true);
  assert.equal(atsIdentifierAllowsCaseInsensitiveMatch("ashby"), true);
  assert.equal(atsIdentifierAllowsCaseInsensitiveMatch("smartrecruiters"), true);
  assert.equal(atsIdentifierIsCaseSensitive("lever"), true);
  assert.equal(atsIdentifierIsCaseSensitive("workable"), true);
  assert.equal(atsIdentifiersMatch("ashby", "CARIAN", "carian"), true);
  assert.equal(atsIdentifiersMatch("ashby", "Linear", "linear"), true);
  assert.equal(atsIdentifiersMatch("ashby", "Persona", "persona"), true);
  assert.equal(atsIdentifiersMatch("smartrecruiters", "Assent", "assent"), true);
  assert.equal(atsIdentifiersMatch("lever", "Palantir", "palantir"), false);
  assert.equal(atsIdentifiersMatch("workable", "HuggingFace", "huggingface"), false);
});

test("lookup prefers the enabled twin and keeps Lever and Workable case-sensitive", async () => {
  const rows = [
    { id: "enabled", enabled: true, ats_identifier: "carian" },
    { id: "disabled", enabled: false, ats_identifier: "CARIAN" },
  ];
  assert.equal(pickExistingSourceRow(rows, "CARIAN")?.id, "enabled");
  assert.equal(pickExistingSourceRow(rows, "carian")?.id, "enabled");
  assert.equal(escapeIlikeExact("a_b%"), "a\\_b\\%");

  const calls: Array<{ op: string; col: string; val: string }> = [];
  const client = {
    from() {
      const filters: Array<{ op: string; col: string; val: string }> = [];
      const chain = {
        select() {
          return chain;
        },
        eq(col: string, val: string) {
          filters.push({ op: "eq", col, val });
          calls.push({ op: "eq", col, val });
          return chain;
        },
        ilike(col: string, val: string) {
          filters.push({ op: "ilike", col, val });
          calls.push({ op: "ilike", col, val });
          return chain;
        },
        then(resolve: (value: unknown) => unknown) {
          const ats = filters.find((filter) => filter.col === "source_type")?.val;
          const slugFilter = filters.find((filter) => filter.col === "ats_identifier");
          const data =
            ats === "ashby"
              ? rows
              : ats === "lever" && slugFilter?.val === "palantir"
                ? [{ id: "lever", enabled: true, ats_identifier: "palantir" }]
                : [];
          return Promise.resolve({ data, error: null }).then(resolve);
        },
      };
      return chain;
    },
  };

  const ashby = await lookupExistingSourcingSource(client as never, {
    ats: "ashby",
    slug: "CARIAN",
    columns: "id,enabled,ats_identifier",
  });
  assert.equal(ashby.data?.id, "enabled");
  assert.equal(calls.some((call) => call.op === "ilike" && call.val === "CARIAN"), true);

  const lever = await lookupExistingSourcingSource(client as never, {
    ats: "lever",
    slug: "palantir",
    columns: "id,enabled,ats_identifier",
  });
  assert.equal(lever.data?.id, "lever");
  assert.equal(calls.some((call) => call.op === "eq" && call.col === "ats_identifier" && call.val === "palantir"), true);
});

test("handoff, activation, and seed lookup reuse the shared source lookup", () => {
  const handoff = readFileSync(join(ROOT, "scripts/historical-ats-handoff.ts"), "utf8");
  const autoHandoff = readFileSync(join(ROOT, "scripts/historical-ats-auto-handoff.ts"), "utf8");
  const activate = readFileSync(join(ROOT, "scripts/historical-ats-activate.ts"), "utf8");
  const seed = readFileSync(join(ROOT, "lib/sourcing/seedBoards.ts"), "utf8");
  for (const source of [handoff, autoHandoff, activate, seed]) {
    assert.match(source, /lookupExistingSourcingSource/);
  }
  assert.match(activate, /action: "reused"/);
  assert.doesNotMatch(handoff, /\.eq\("ats_identifier", board\.slug\)/);
  assert.doesNotMatch(autoHandoff, /\.eq\("ats_identifier", board\.slug\)/);
  assert.doesNotMatch(activate, /\.eq\("ats_identifier", board\.slug\)/);
});
