import { headers } from "next/headers";
import { premiumApplyRoleFromJob, premiumJobId, type PremiumApplyRole } from "./premiumApplyJob";
import { supabaseAdmin } from "./supabaseAdmin";
import { mapSupabaseJob, type SupabaseJobRow } from "./supabaseJobs";
import type { Job } from "../types";

const CANONICAL_JOB_API = "https://www.careerspal.com/api/jobs";

async function jobFromApi(url: string): Promise<Job | null> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: { accept: "application/json", "user-agent": "CareersPal/1.0" },
      redirect: "follow",
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { job?: Job };
    return data.job || null;
  } catch {
    return null;
  }
}

async function localJobApi(jobId: string) {
  try {
    const h = await headers();
    const host = (h.get("x-forwarded-host") || h.get("host") || "").trim();
    const proto = (h.get("x-forwarded-proto") || "http").trim();
    if (!host) return null;
    return jobFromApi(`${proto}://${host}/api/jobs/${encodeURIComponent(jobId)}`);
  } catch {
    return null;
  }
}

/** Public listing for the Premium step. Missing pay stays empty. */
export async function loadPremiumApplyRole(jobId?: string | null): Promise<PremiumApplyRole | null> {
  const id = premiumJobId(jobId);
  if (!id) return null;

  if (supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from("jobs")
        .select(
          "id,title,description,location,remote_policy,type,salary,salary_min,salary_max,salary_currency,posted_at_text,timestamp,published_at,created_at,category,apply_url,company_description,company_website,logo_url,tags,tools,benefits,keywords,match_score,is_featured,status,plan_type,plan_price,plan_currency,origin,views,matches,companies(name,slug,logo_url,website,description,verified)",
        )
        .eq("id", id)
        .single();
      if (!error && data) {
        const role = premiumApplyRoleFromJob(mapSupabaseJob(data as SupabaseJobRow));
        if (role) return role;
      }
    } catch {
      // Fall through to the public job API.
    }
  }

  const local = premiumApplyRoleFromJob(await localJobApi(id));
  if (local) return local;
  return premiumApplyRoleFromJob(await jobFromApi(`${CANONICAL_JOB_API}/${encodeURIComponent(id)}`));
}
