import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  const { supabaseAdmin } = await import("../lib/supabaseAdmin");
  const { requalifyPublishedSourcedJobs } = await import("../lib/sourcing/pipeline/requalifyPublishedJobs");
  if (!supabaseAdmin) throw new Error("Supabase not configured.");

  const apply = process.env.REQUALIFY_APPLY === "1";
  const sourceId = (process.env.SOURCING_SOURCE_ID || "").trim() || null;
  const limit = Math.min(500, Math.max(1, Number(process.env.SOURCING_LIMIT) || 200));
  const out = await requalifyPublishedSourcedJobs(supabaseAdmin, { sourceId, limit, apply });
  console.log(JSON.stringify(out, null, 2));
  if (!apply) {
    console.log("Dry run. Set REQUALIFY_APPLY=1 to re-parse, re-qualify, and freshness-sync published roles.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
