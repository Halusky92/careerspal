import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { attachIdentifiedProblemBoards } from "../lib/sourcing/identifiedBoardAttach";

config({ path: ".env.local" });
config({ path: ".env" });

const apply = process.argv.includes("--apply");
const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceRoleKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
}

const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: { persistSession: false },
});

async function main() {
  const result = await attachIdentifiedProblemBoards(supabase, { dryRun: !apply });
  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
