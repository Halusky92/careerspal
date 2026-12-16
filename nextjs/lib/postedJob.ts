import { supabaseAdmin } from "./supabaseAdmin";

/** True when this account created an employer listing. Sourced board rows do not count. */
export async function hasPostedEmployerJob(profileId: string): Promise<boolean> {
  if (!supabaseAdmin || !profileId) return false;
  const probe = await supabaseAdmin
    .from("jobs")
    .select("id")
    .eq("created_by", profileId)
    .eq("origin", "employer")
    .limit(1);
  if (!probe.error) return (probe.data || []).length > 0;
  const message = probe.error.message || "";
  if (!/origin/i.test(message)) return false;
  const fallback = await supabaseAdmin.from("jobs").select("id").eq("created_by", profileId).limit(1);
  return !fallback.error && (fallback.data || []).length > 0;
}
