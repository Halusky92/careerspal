import { NextResponse } from "next/server";
import { resolveIndexingDailyQuota } from "../../../../lib/googleIndexing/plan";
import { summarizeIndexingNotifications, type IndexingNoticeStat } from "../../../../lib/googleIndexing/quota";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../../lib/supabaseServerAuth";

async function indexingStatistics() {
  if (!supabaseAdmin) return null;
  const rows: IndexingNoticeStat[] = [];
  let offset = 0;
  while (offset <= 20000) {
    const page = await supabaseAdmin
      .from("google_index_notifications")
      .select("state,confirmed,attempts,created_at,sent_at")
      .order("created_at", { ascending: true })
      .range(offset, offset + 499);
    if (page.error) return null;
    const chunk = page.data || [];
    for (const row of chunk) {
      rows.push({
        state: row.state,
        confirmed: row.confirmed,
        attempts: row.attempts,
        createdAt: row.created_at,
        sentAt: row.sent_at,
      });
    }
    if (chunk.length < 500) break;
    offset += 500;
  }
  const dailyQuota = resolveIndexingDailyQuota(process.env.GOOGLE_INDEXING_DAILY_QUOTA);
  return { ...summarizeIndexingNotifications(rows, new Date(), dailyQuota), dailyQuota };
}

export async function GET(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (auth?.profile?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const [users, jobs, savedJobs, files, indexing] = await Promise.all([
    supabaseAdmin.from("profiles").select("*", { count: "exact", head: true }),
    supabaseAdmin.from("jobs").select("*", { count: "exact", head: true }),
    supabaseAdmin.from("saved_jobs").select("*", { count: "exact", head: true }),
    supabaseAdmin.from("files").select("*", { count: "exact", head: true }),
    indexingStatistics().catch(() => null),
  ]);

  return NextResponse.json({
    users: users.count || 0,
    jobs: jobs.count || 0,
    savedJobs: savedJobs.count || 0,
    files: files.count || 0,
    indexing,
  });
}
