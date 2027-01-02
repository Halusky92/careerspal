import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { PUBLIC_BOARD_COUNT_PATHS } from "./publicBoardInvalidation";
import { PUBLIC_BOARD_CATALOG_TAG } from "./publicBoardCatalog";

test("catalog writes invalidate one public generation for every count surface", () => {
  assert.equal(PUBLIC_BOARD_CATALOG_TAG, "public-board-catalog");
  assert.deepEqual([...PUBLIC_BOARD_COUNT_PATHS], ["/", "/jobs", "/api/jobs/count", "/api/metrics/hero", "/api/board-index"]);

  const invalidation = fs.readFileSync(new URL("./publicBoardInvalidation.ts", import.meta.url), "utf8");
  assert.match(invalidation, /revalidateTag\(PUBLIC_BOARD_CATALOG_TAG, \{ expire: 0 \}\)/);
  assert.match(invalidation, /revalidatePath\(path\)/);
  assert.match(invalidation, /invalidatePublicBoardIfCatalogMoved/);
  assert.match(invalidation, /publicCatalogSnapshotIsCurrent/);

  const catalog = fs.readFileSync(new URL("./publicBoardCatalog.ts", import.meta.url), "utf8");
  assert.match(catalog, /async \(generationKey: string\)/);
  assert.match(catalog, /localCards.builtAt === generation/);
  assert.match(catalog, /noteServedCatalogGeneration/);
  assert.equal(catalog.includes("if (localCards?.builtAt) return localCards.builtAt"), false);

  const writers = [
    "../lib/sourcing/runGreenhousePipeline.ts",
    "../app/api/admin/jobs/[id]/route.ts",
    "../app/api/admin/jobs/pending/route.ts",
    "../app/api/admin/jobs/auto-review/route.ts",
    "../app/api/cron/stale-jobs/route.ts",
    "../app/api/cron/sourcing/disabled-close/route.ts",
    "../app/api/cron/sourcing/pipeline/greenhouse/route.ts",
    "../app/api/admin/sourcing/pipeline/greenhouse/route.ts",
  ];
  for (const file of writers) {
    const source = fs.readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(source, /invalidatePublicBoardIfCatalogMoved/, file);
  }
});
