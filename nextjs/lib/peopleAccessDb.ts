import { supabaseAdmin } from "./supabaseAdmin";
import { canReadCandidateDirectory, type CandidateDirectoryActor } from "./peopleAccess";
import { hasPostedEmployerJob } from "./postedJob";

export async function loadCandidateDirectoryActor(input: {
  profileId?: string | null;
  role?: string | null;
}): Promise<CandidateDirectoryActor> {
  const profileId = (input.profileId || "").trim();
  if (!profileId) {
    return { signedIn: false, role: input.role || null };
  }
  if (input.role === "admin") {
    return { signedIn: true, role: "admin" };
  }
  if (!supabaseAdmin) {
    return { signedIn: true, role: input.role || null };
  }

  const [membership, company, posted] = await Promise.all([
    supabaseAdmin
      .from("company_memberships")
      .select("id")
      .eq("profile_id", profileId)
      .eq("status", "active")
      .limit(1),
    supabaseAdmin.from("companies").select("id").eq("created_by", profileId).limit(1),
    hasPostedEmployerJob(profileId),
  ]);

  return {
    signedIn: true,
    role: input.role || null,
    hasActiveMembership: !membership.error && (membership.data || []).length > 0,
    createdCompany: !company.error && (company.data || []).length > 0,
    postedEmployerJob: posted,
  };
}

export async function actorCanReadCandidateDirectory(input: {
  profileId?: string | null;
  role?: string | null;
}): Promise<boolean> {
  return canReadCandidateDirectory(await loadCandidateDirectoryActor(input));
}

/** Server-side employer grant after a company is created or membership is approved. */
export async function grantEmployerRole(profileId: string) {
  if (!supabaseAdmin || !profileId) return;
  await supabaseAdmin.from("profiles").update({ role: "employer" }).eq("id", profileId).eq("role", "candidate");
}
