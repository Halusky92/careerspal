import { Resend } from "resend";
import { supabaseAdmin } from "../supabaseAdmin";
import { createJobSlug } from "../jobs";
import { formatJobSalary } from "../formatSalary";
import { isOnNicheJob } from "../nicheScope";
import {
  alertPrefsLabel,
  isGuestAlertConfirmed,
  isWeeklySendDay,
  jobMatchesAlertPrefs,
  jobMatchesSavedSearch,
  parseAlertPrefs,
  parseSavedSearch,
  serializeAlertPrefs,
} from "../alertPrefs";
import { renderAlertEmail, type DigestJob } from "./emailTemplate";
import { getPublicSiteUrl } from "./siteUrl";
import { getResendFrom } from "../resendFrom";
import { ownerAdminEmails } from "../adminAccess";
import { jobsForDigest } from "./digestJobs";
import { resolveBoardTier } from "../boardAccess";
import { isEarlyAccessListing, listedAtMs } from "../listingWindow";

type AlertRow = {
  id: string;
  user_id: string | null;
  query: string | null;
  location: string | null;
  last_run_at: string | null;
};

type JobRow = {
  id: string;
  title: string | null;
  location: string | null;
  salary: string | null;
  description?: string | null;
  remote_policy?: string | null;
  apply_url: string | null;
  keywords: string | null;
  tags: unknown;
  tools?: unknown;
  category: string | null;
  timestamp: number | null;
  published_at?: string | null;
  created_at?: string | null;
  companies?: { name?: string | null } | Array<{ name?: string | null }> | null;
};

export type SendDigestOptions = {
  dryRun?: boolean;
  force?: boolean;
  trial?: boolean;
  cadence?: "daily" | "weekly";
};

const getCompanyName = (job: JobRow) => {
  if (Array.isArray(job.companies)) return job.companies[0]?.name || "Company";
  return job.companies?.name || "Company";
};

function toDigestJobs(matches: JobRow[], baseUrl: string): DigestJob[] {
  return matches.slice(0, 10).map((job) => ({
    title: job.title || "Role",
    company: getCompanyName(job),
    location: job.location || "—",
    salary: formatJobSalary({
      salary: job.salary,
      description: job.description,
      location: job.location,
      remotePolicy: job.remote_policy,
    }),
    href: `${baseUrl}/jobs/${createJobSlug({ title: job.title || "role", id: job.id })}?utm_source=alerts`,
  }));
}

export async function sendDigest(options: SendDigestOptions = {}) {
  const dryRun = Boolean(options.dryRun);
  const trial = Boolean(options.trial);
  const force = Boolean(options.force) || trial;
  const cadence = options.cadence || (trial ? "weekly" : "weekly");
  if (!supabaseAdmin) {
    return { ok: false as const, error: "Supabase not configured." };
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { ok: false as const, error: "Resend not configured." };
  }
  const resend = new Resend(apiKey);
  const now = new Date();
  const sinceDefault = new Date(now.getTime() - (trial ? 30 : 4) * 24 * 60 * 60 * 1000);
  const baseUrl = getPublicSiteUrl();
  const from = getResendFrom();

  const { data: alerts, error: alertsError } = await supabaseAdmin
    .from("alerts")
    .select("id,user_id,query,location,last_run_at")
    .order("created_at", { ascending: true });
  if (alertsError) {
    return { ok: false as const, error: "Failed to load alerts." };
  }

  const userIds = (alerts || []).map((alert) => alert.user_id).filter((id): id is string => Boolean(id));
  const { data: alertProfiles } = userIds.length
    ? await supabaseAdmin.from("profiles").select("id,email,role,board_premium_until").in("id", userIds)
    : { data: [] };
  const emailByUser = new Map((alertProfiles || []).map((row) => [row.id, row.email]));
  const paidByUser = new Map(
    (alertProfiles || []).map((row) => [
      row.id,
      resolveBoardTier({ signedIn: true, role: row.role, premiumUntil: row.board_premium_until }) === "paid",
    ]),
  );

  let jobQuery = supabaseAdmin
    .from("jobs")
    .select("id,title,description,location,salary,remote_policy,apply_url,keywords,tags,tools,category,timestamp,published_at,created_at,companies(name)")
    .eq("status", "published")
    .order("timestamp", { ascending: false })
    .limit(trial ? 40 : 80);
  if (!trial) {
    jobQuery = jobQuery.or(
      `timestamp.gte.${sinceDefault.getTime()},published_at.gte.${sinceDefault.toISOString()},created_at.gte.${sinceDefault.toISOString()}`,
    );
  }
  const { data: recentJobs } = await jobQuery;
  const published = ((recentJobs || []) as JobRow[]).filter((job) => isOnNicheJob(job));
  const publicPublished = published.filter((job) => !isEarlyAccessListing(job));
  const liveFallback = publicPublished.slice(0, 8);
  const arrivedSince = (job: JobRow, since: number) => {
    const listed = listedAtMs(job);
    return (listed != null && listed >= since) || (job.timestamp || 0) >= since;
  };

  let sent = 0;
  const emailed = new Set<string>();
  let matchedTotal = 0;
  const recipients: string[] = [];

  for (const alert of (alerts || []) as AlertRow[]) {
    if (!alert.user_id || !alert.query) continue;
    const paid = Boolean(paidByUser.get(alert.user_id));
    if (cadence === "daily" && !paid && !trial) continue;
    if (cadence === "weekly" && paid && !trial) continue;
    const toEmail = String(emailByUser.get(alert.user_id) || "").trim().toLowerCase();
    if (!toEmail || emailed.has(toEmail)) continue;
    const since = trial ? 0 : alert.last_run_at ? new Date(alert.last_run_at).getTime() : sinceDefault.getTime();
    const search = parseSavedSearch(alert.query);
    const pool = paid ? published : publicPublished;
    const matched = pool.filter((job) => arrivedSince(job, since) && jobMatchesSavedSearch(job, search));
    const bundle = jobsForDigest(matched, pool.slice(0, 8), trial);
    matchedTotal += matched.length;
    if (bundle.length === 0) {
      if (!dryRun) await supabaseAdmin.from("alerts").update({ last_run_at: now.toISOString() }).eq("id", alert.id);
      continue;
    }
    if (!dryRun) {
      const sendResult = await resend.emails.send({
        from,
        to: toEmail,
        subject: trial ? "Live roles on CareersPal" : "New roles on CareersPal",
        html: renderAlertEmail({
          title: trial ? "Roles on the board" : "New matching roles",
          preheader: "Published RevOps and operations roles from CareersPal.",
          introHtml: `<p style="margin:0 0 12px;">${trial ? "A short look at live roles on CareersPal." : "New published roles matching your saved category, salary floor, and tools."} Each one opens on CareersPal.</p>`,
          jobs: toDigestJobs(bundle, baseUrl),
          cta: { label: "Browse all jobs", href: `${baseUrl}/jobs` },
          unsubscribeUrl: `${baseUrl}/account?tab=alerts`,
          footerNote:
            cadence === "daily"
              ? "Premium alert. Sent after a search when a saved search matches. Manage it in your account."
              : "Tuesday and Friday, after a role is on the public board. Change or stop this in your account.",
        }),
      });
      if (!sendResult.error) {
        sent += 1;
        emailed.add(toEmail);
        recipients.push(toEmail);
      }
      await supabaseAdmin.from("alerts").update({ last_run_at: now.toISOString() }).eq("id", alert.id);
    } else {
      recipients.push(toEmail);
    }
  }

  const { data: subscribers } = await supabaseAdmin.from("subscribers").select("email,preference");
  let subscriberSent = 0;
  let skippedUnconfirmed = 0;
  for (const sub of cadence === "weekly" || trial ? subscribers || [] : []) {
    const toEmail = String(sub.email || "").trim().toLowerCase();
    if (!toEmail || emailed.has(toEmail)) continue;
    const prefs = parseAlertPrefs(sub.preference);
    if (!isGuestAlertConfirmed(prefs)) {
      skippedUnconfirmed += 1;
      continue;
    }
    const since = trial ? 0 : prefs.lastSentAt ? new Date(prefs.lastSentAt).getTime() : sinceDefault.getTime();
    const matched = publicPublished.filter((job) => arrivedSince(job, since) && jobMatchesAlertPrefs(job, prefs));
    const bundle = jobsForDigest(matched, publicPublished.slice(0, 8), trial);
    matchedTotal += matched.length;
    if (bundle.length === 0) {
      if (!dryRun) {
        await supabaseAdmin
          .from("subscribers")
          .update({ preference: serializeAlertPrefs({ ...prefs, lastSentAt: now.toISOString() }) })
          .eq("email", toEmail);
      }
      continue;
    }
    if (dryRun) {
      recipients.push(toEmail);
      continue;
    }
    const unsub = `${baseUrl}/api/alerts/unsubscribe?token=${encodeURIComponent(prefs.token)}`;
    const sendResult = await resend.emails.send({
      from,
      to: toEmail,
      subject: trial ? "Live roles on CareersPal" : "New roles on CareersPal",
      headers: {
        "List-Unsubscribe": `<${unsub}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      html: renderAlertEmail({
        title: trial ? "Roles on the board" : "New matching roles",
        preheader: "Published RevOps and operations roles from CareersPal.",
        introHtml: `<p style="margin:0 0 12px;">${trial ? "A short look at live roles matching" : "Matching"} your alert: ${alertPrefsLabel(prefs)}. Each role opens on CareersPal first.</p>`,
        jobs: toDigestJobs(bundle, baseUrl),
        cta: { label: "Browse all jobs", href: `${baseUrl}/jobs` },
        unsubscribeUrl: unsub,
      }),
    });
    if (!sendResult.error) {
      subscriberSent += 1;
      emailed.add(toEmail);
      recipients.push(toEmail);
    }
    await supabaseAdmin
      .from("subscribers")
      .update({ preference: serializeAlertPrefs({ ...prefs, lastSentAt: now.toISOString() }) })
      .eq("email", toEmail);
  }

  if ((cadence === "weekly" || trial) && !dryRun && (trial || isWeeklySendDay(now))) {
    const { data: newsRows } = await supabaseAdmin
      .from("profiles")
      .select("email,newsletter_opt_in,role");
    for (const row of newsRows || []) {
      const toEmail = String(row.email || "").trim().toLowerCase();
      if (!toEmail || emailed.has(toEmail) || !row.newsletter_opt_in) continue;
      if (liveFallback.length === 0) continue;
      const sendResult = await resend.emails.send({
        from,
        to: toEmail,
        subject: "Weekly jobs on CareersPal",
        html: renderAlertEmail({
          title: "This week on the board",
          preheader: "A weekly roundup of live RevOps and operations roles.",
          introHtml: `<p style="margin:0 0 12px;">You opted in to the weekly newsletter. Each role opens on CareersPal first.</p>`,
          jobs: toDigestJobs(liveFallback, baseUrl),
          cta: { label: "Browse jobs", href: `${baseUrl}/jobs` },
          unsubscribeUrl: `${baseUrl}/account?tab=alerts`,
          footerNote: "Weekly newsletter. Turn it off in your account.",
        }),
      });
      if (!sendResult.error) {
        sent += 1;
        emailed.add(toEmail);
        recipients.push(toEmail);
      }
    }
  }

  if (trial) {
    const { data: candidates } = await supabaseAdmin.from("profiles").select("email,role");
    for (const row of candidates || []) {
      const toEmail = String(row.email || "").trim().toLowerCase();
      const role = String(row.role || "");
      if (!toEmail || emailed.has(toEmail)) continue;
      if (role !== "candidate" && !ownerAdminEmails().includes(toEmail)) continue;
      if (liveFallback.length === 0) continue;
      if (dryRun) {
        recipients.push(toEmail);
        continue;
      }
      const sendResult = await resend.emails.send({
        from,
        to: toEmail,
        subject: "Live roles on CareersPal",
        html: renderAlertEmail({
          title: "Roles on the board",
          preheader: "A short look at live RevOps and operations roles.",
          introHtml: `<p style="margin:0 0 12px;">You have a CareersPal account, so here is a sample of live roles. Set alerts if you want this regularly.</p>`,
          jobs: toDigestJobs(liveFallback, baseUrl),
          cta: { label: "Browse all jobs", href: `${baseUrl}/jobs` },
          unsubscribeUrl: `${baseUrl}/account?tab=alerts`,
          footerNote: "This was a one-time sample. Tuesday and Friday alerts only go out if you subscribe.",
        }),
      });
      if (!sendResult.error) {
        sent += 1;
        emailed.add(toEmail);
        recipients.push(toEmail);
      }
    }
  }

  await supabaseAdmin.from("audit_logs").insert({
    action: dryRun ? "alerts_digest_dry_run" : trial ? "alerts_trial_sent" : "alerts_twice_weekly_sent",
    metadata: { sent, subscriberSent, matchedTotal, skippedUnconfirmed, dryRun, force, trial, recipients: recipients.slice(0, 40) },
  });

  return {
    ok: true as const,
    sent,
    subscriberSent,
    dryRun,
    matchedTotal,
    skippedUnconfirmed,
    force,
    trial,
    recipients: recipients.slice(0, 40),
    jobs: liveFallback.length,
  };
}
