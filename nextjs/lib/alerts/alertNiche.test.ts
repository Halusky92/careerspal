import assert from "node:assert/strict";
import test from "node:test";
import { alertJobIsOnNiche, alertJobNeedsPosting, withAlertJobDescriptions } from "./alertNiche";

test("inbox and digest reject a GTM Engineer title until the posting is GTM systems work", () => {
  assert.equal(alertJobIsOnNiche({ id: "1", title: "GTM Engineer" }), false);
  assert.equal(
    alertJobIsOnNiche({
      id: "1",
      title: "GTM Engineer",
      description: "Sit on the Revenue Operations team and automate workflows across the GTM systems.",
    }),
    true,
  );
  assert.equal(alertJobIsOnNiche({ id: "2", title: "Revenue Operations Manager" }), true);
  assert.equal(alertJobNeedsPosting({ title: "GTM Engineer" }), true);
  assert.equal(alertJobNeedsPosting({ title: "Revenue Operations Manager" }), false);
});

test("posting bodies are loaded only for titles that need them", async () => {
  const jobs: Array<{ id: string; title: string; description?: string }> = [
    { id: "revops", title: "Revenue Operations Manager" },
    { id: "gtm", title: "GTM Engineer" },
  ];
  const loaded = await withAlertJobDescriptions(
    {
      from() {
        return {
          select() {
            return {
              async in(_column: string, ids: string[]) {
                assert.deepEqual(ids, ["gtm"]);
                return {
                  data: [{ id: "gtm", description: "Sit on the Revenue Operations team and automate workflows across the GTM systems." }],
                  error: null,
                };
              },
            };
          },
        };
      },
    },
    jobs,
  );
  assert.equal(loaded.ok, true);
  if (!loaded.ok) return;
  assert.equal(alertJobIsOnNiche(loaded.jobs[1]!), true);
  assert.equal(loaded.jobs[0]?.description, undefined);
});
