import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  const { supabaseAdmin } = await import("../lib/supabaseAdmin");
  const { requalifyPublishedSourcedJobs } = await import("../lib/sourcing/pipeline/requalifyPublishedJobs");
  if (!supabaseAdmin) throw new Error("Supabase not configured.");

  const apply = process.env.REQUALIFY_APPLY === "1";
  const sourceId = (process.env.SOURCING_SOURCE_ID || "").trim() || null;
  const pageSize = Math.min(40, Math.max(1, Number(process.env.SOURCING_LIMIT) || 40));

  if (!apply) {
    const out = await requalifyPublishedSourcedJobs(supabaseAdmin, { sourceId, apply: false });
    console.log(JSON.stringify(out, null, 2));
    console.log("Dry run. Set REQUALIFY_APPLY=1 to re-parse, re-qualify, and freshness-sync the published catalog.");
    return;
  }

  let done = false;
  let previousRemaining = Number.POSITIVE_INFINITY;
  const pages: unknown[] = [];
  while (!done) {
    const out = await requalifyPublishedSourcedJobs(supabaseAdmin, {
      sourceId,
      apply: true,
      pageSize,
    });
    pages.push(out);
    done = Boolean(out.done);
    if (!done && Number(out.remaining) >= previousRemaining) {
      throw new Error("Re-qualification made no progress.");
    }
    previousRemaining = Number(out.remaining);
  }
  console.log(JSON.stringify({ apply: true, pages: pages.length, last: pages[pages.length - 1] }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
