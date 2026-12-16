import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../../lib/supabaseServerAuth";
import { relationMissing } from "../../../../lib/companyAccessDb";
import { collectGatewayPayments, GATEWAY_PAYMENT_ACTIONS, normalizeSeenIds, type PaymentSource } from "../../../../lib/headerBell";
import { accountBellStore, loadBellSeen, saveBellSeen } from "../../../../lib/bellSeen";

type ProfileRow = { id: string; full_name?: string | null; email?: string | null };
type JobRow = { id: string; title?: string | null; created_by?: string | null };

/** Admin-only list of gateway payments already stored. Missing payer fields stay missing. */
export async function GET(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (auth?.profile?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const seenPromise = loadBellSeen(accountBellStore(auth.profile.id)).catch(() => [] as string[]);

  const logsQuery = await supabaseAdmin
    .from("audit_logs")
    .select("id, job_id, action, metadata, created_at")
    .in("action", [...GATEWAY_PAYMENT_ACTIONS])
    .order("created_at", { ascending: false })
    .limit(40);

  if (logsQuery.error && !relationMissing(logsQuery.error)) {
    return NextResponse.json({ error: "Payments could not be read." }, { status: 500 });
  }

  const logs = logsQuery.error ? [] : logsQuery.data || [];
  const jobIds = [...new Set(logs.map((row) => row.job_id).filter((id): id is string => Boolean(id)))];
  const jobsQuery = jobIds.length
    ? await supabaseAdmin.from("jobs").select("id, title, created_by").in("id", jobIds)
    : { data: [] as JobRow[], error: null };
  const jobs = new Map(((jobsQuery.data || []) as JobRow[]).map((job) => [job.id, job]));

  const paymentsQuery = await supabaseAdmin
    .from("payments")
    .select("id, user_id, job_id, provider, provider_id, amount_cents, currency, status, created_at")
    .order("created_at", { ascending: false })
    .limit(40);
  const paymentRows = paymentsQuery.error && relationMissing(paymentsQuery.error) ? [] : paymentsQuery.error ? null : paymentsQuery.data || [];
  if (paymentRows == null) {
    return NextResponse.json({ error: "Payments could not be read." }, { status: 500 });
  }

  const profileIds = new Set<string>();
  for (const row of paymentRows) {
    if (row.user_id) profileIds.add(row.user_id);
  }
  for (const row of logs) {
    const meta = row.metadata && typeof row.metadata === "object" ? (row.metadata as { profileId?: string }) : null;
    if (meta?.profileId) profileIds.add(meta.profileId);
    const owner = row.job_id ? jobs.get(row.job_id)?.created_by : null;
    if (owner) profileIds.add(owner);
  }
  const profilesQuery = profileIds.size
    ? await supabaseAdmin.from("profiles").select("id, full_name, email").in("id", [...profileIds])
    : { data: [] as ProfileRow[] };
  const profiles = new Map(((profilesQuery.data || []) as ProfileRow[]).map((profile) => [profile.id, profile]));

  const sources: PaymentSource[] = [];
  for (const row of logs) {
    const meta = row.metadata && typeof row.metadata === "object" ? (row.metadata as { profileId?: string }) : {};
    const job = row.job_id ? jobs.get(row.job_id) : undefined;
    const profile = profiles.get(meta.profileId || "") || profiles.get(job?.created_by || "");
    sources.push({
      id: row.id,
      at: row.created_at,
      action: row.action,
      name: profile?.full_name || "",
      email: profile?.email || "",
      metadata: row.metadata,
    });
  }
  for (const row of paymentRows) {
    if ((row.provider || "").toLowerCase() !== "stripe") continue;
    const status = (row.status || "").toLowerCase();
    if (status && status !== "paid" && status !== "succeeded" && status !== "complete") continue;
    const profile = profiles.get(row.user_id || "");
    sources.push({
      id: row.id,
      at: row.created_at,
      action: row.job_id ? "payment_received" : "gateway_payment",
      status: row.status,
      amountCents: row.amount_cents,
      currency: row.currency,
      name: profile?.full_name || "",
      email: profile?.email || "",
      providerId: row.provider_id,
    });
  }

  const seenIds = await seenPromise;
  return NextResponse.json({ payments: collectGatewayPayments(sources), seenIds });
}

/** Opening the bell marks the listed ids seen for this admin. It does not remove a payment. */
export async function POST(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (auth?.profile?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const incoming = normalizeSeenIds((body as { ids?: unknown })?.ids);
  const saved = await saveBellSeen(accountBellStore(auth.profile.id), incoming);
  if (saved.error) {
    return NextResponse.json({ error: "Seen alerts could not be saved." }, { status: 500 });
  }
  return NextResponse.json({ seenIds: saved.seenIds });
}
