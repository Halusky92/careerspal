import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !supabaseServiceRoleKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
}

const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, { auth: { persistSession: false } });

async function main() {
  const originProbe = await supabase.from("jobs").select("id,origin").limit(1);
  const claimedProbe = await supabase.from("companies").select("id,claimed_by,founding_expires_at").limit(1);
  console.log(`jobs.origin=${originProbe.error ? "MISSING" : "ok"}`);
  console.log(`companies.claim=${claimedProbe.error ? "MISSING" : "ok"}`);
  console.log("Read-only probe. This script does not rewrite jobs.origin.");
  console.log("Do not apply the original 20261102 employer dashboard SQL.");
  if (claimedProbe.error) {
    console.log("Pending safe remainder: nextjs/supabase/migrations/20261102000000_employer_dashboard.sql");
    console.log("Apply that file only in a later approved schema step. This cleanup does not apply it.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
