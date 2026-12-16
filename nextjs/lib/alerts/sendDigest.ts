import { Resend } from "resend";
import { supabaseAdmin } from "../supabaseAdmin";
import { createJobSlug } from "../jobs";
import { formatJobSalary } from "../formatSalary";
import { isOnNicheJob } from "../nicheScope";
import { isWeeklySendDay, jobMatchesSavedSearch, parseSavedSearch } from "../alertPrefs";
import { renderAlertEmail, type DigestJob } from "./emailTemplate";
import { getPublicSiteUrl } from "./siteUrl";
import { getResendFrom } from "../resendFrom";
import { ownerAdminEmails } from "../adminAccess";
import { jobsForDigest } from "./digestJobs";
import { jobsForCompanyWatch, watchesForPlan, type SavedCompanyRow } from "./companyAlert";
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
  companies?: { name?: string | null; slug?: string | null } | Array<{ name?: string | null; slug?: string | null }> | null;
};

export type SendDigestOptions = {
  dryRun?: boolean;
  force?: boolean;
  trial?: boolean;
  cadence?: "daily" | "weekly";
};

const companyRel = (job: JobRow) => (Array.isArray(job.companies) ? job.companies[0] : job.companies);

const getCompanyName = (job: JobRow) => companyRel(job)?.name || "Company";

const companyJob = (job: JobRow) => ({
  id: job.id,
  name: companyRel(job)?.name || "",
  slug: companyRel(job)?.slug || "",
  atMs: listedAtMs(job) ?? job.timestamp ?? 0,
  job,
});

/** A few roles, not a link dump. */
const DIGEST_NOTE_LIMIT = 3;

function payFromListing(job: JobRow): string {
  const formatted = formatJobSalary({
    salary: job.salary,
    description: job.description,
    location: job.location,
    remotePolicy: job.remote_policy,
  });
  if (formatted && formatted !== "Salary listed") return formatted;
  const raw = (job.salary || "").trim();
  if (raw) return raw;
  return "Pay is not on the listing.";
}

function toDigestJobs(matches: JobRow[], baseUrl: string): DigestJob[] {
  return matches.slice(0, DIGEST_NOTE_LIMIT).map((job) => ({
    title: job.title || "Role",
    company: getCompanyName(job),
    location: job.location || "",
    salary: payFromListing(job),
    href: `${baseUrl}/jobs/${createJobSlug({ title: job.title || "role", id: job.id })}?utm_source=alerts`,
  }));
}

function noteIntro(count: number, when: string): string {
  const noun = count === 1 ? "role" : "roles";
  return `<p style="margin:0 0 14px;">${count} ${noun}. ${when} Title, company, and pay are copied from the listing.</p>`;
}

export async function sendDigest(options: SendDigestOptions = {}) {
  const dryRun = Boolean(options.dryRun);
  const trial = Boolean(options.trial);
  const force = Boolean(options.force) || trial;
  const cadence = options.cadence || (trial ? "weekly" : "weekly");
  if (!supabaseAdmin) {
    return { ok: false as const, error: "Supabase not configured." };
  }
  const db = supabaseAdmin;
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

  const { data: savedCompanyData, error: savedCompanyError } = await supabaseAdmin
    .from("saved_companies")
    .select("user_id, company_slug, created_at, last_notified_at");
  const savedCompanyRows = savedCompanyError ? [] : ((savedCompanyData || []) as SavedCompanyRow[]);

  const userIds = Array.from(
    new Set(
      [
        ...(alerts || []).map((alert) => alert.user_id),
        ...savedCompanyRows.map((row) => row.user_id),
      ].filter((id): id is string => Boolean(id)),
    ),
  );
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
    .select("id,title,description,location,salary,remote_policy,apply_url,keywords,tags,tools,category,timestamp,published_at,created_at,companies(name,slug)")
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
  const handledWatchUsers = new Set<string>();

  const stampCompanyWatch = async (userId: string, paid: boolean) => {
    const watches = watchesForPlan(savedCompanyRows, userId, now.getTime(), paid);
    if (dryRun || !watches.length) return;
    await db
      .from("saved_companies")
      .update({ last_notified_at: now.toISOString() })
      .eq("user_id", userId)
      .in(
        "company_slug",
        watches.map((watch) => watch.slug),
      );
  };

  const sendMatch = async (toEmail: string, bundle: JobRow[], companyOnly: boolean) => {
    const noted = toDigestJobs(bundle, baseUrl);
    const daily = cadence === "daily";
    const sendResult = await resend.emails.send({
      from,
      to: toEmail,
      subject: trial ? "Roles on CareersPal" : daily ? "Matching roles on CareersPal" : "Tuesday roles on CareersPal",
      html: renderAlertEmail({
        title: daily ? "Matching roles" : "Tuesday roles",
        preheader: `${noted.length} ${noted.length === 1 ? "role" : "roles"} with the pay from the listing.`,
        introHtml: noteIntro(
          noted.length,
          companyOnly
            ? daily
              ? "Premium follows companies with no cap and gets that news instantly. Instant stops when the membership ends."
              : "Tuesday note for a company you saved. A free account follows 1 to 3 companies in this one Tuesday email."
            : daily
              ? "Premium match from a saved search. It stops when Premium ends."
              : "Tuesday note, after the role is on the public board.",
        ),
        jobs: noted,
        unsubscribeUrl: `${baseUrl}/account?tab=alerts`,
        footerNote: companyOnly
          ? daily
            ? "Premium follows companies with no cap. Sent when one of them adds a role. Instant stops when the membership ends. Manage it in your account."
            : "Once a week, on Tuesday, for up to 3 companies on a free account. Instant company news is Premium, and it stops when the membership ends."
          : daily
            ? "Premium alert. Sent when a saved search matches. It stops when Premium ends. Manage it in your account."
            : "Once a week, on Tuesday, after a role is on the public board. Change or stop this in your account.",
      }),
    });
    if (!sendResult.error) {
      sent += 1;
      emailed.add(toEmail);
      recipients.push(toEmail);
    }
  };

  for (const alert of (alerts || []) as AlertRow[]) {
    if (!alert.user_id || !alert.query) continue;
    const paid = Boolean(paidByUser.get(alert.user_id));
    // Free accounts stay on the Tuesday email. Instant alerts are the daily cadence, and only while Premium is active.
    if (cadence === "daily" && !paid && !trial) continue;
    if (cadence === "weekly" && paid && !trial) continue;
    handledWatchUsers.add(alert.user_id);
    const toEmail = String(emailByUser.get(alert.user_id) || "").trim().toLowerCase();
    if (!toEmail || emailed.has(toEmail)) continue;
    const since = trial ? 0 : alert.last_run_at ? new Date(alert.last_run_at).getTime() : sinceDefault.getTime();
    const search = parseSavedSearch(alert.query);
    const pool = paid ? published : publicPublished;
    const searchMatched = pool.filter((job) => arrivedSince(job, since) && jobMatchesSavedSearch(job, search));
    const companyMatched = jobsForCompanyWatch(
      pool.map(companyJob),
      watchesForPlan(savedCompanyRows, alert.user_id, now.getTime(), paid),
    ).map((item) => item.job);
    const matched = [...searchMatched];
    for (const job of companyMatched) {
      if (!matched.some((item) => item.id === job.id)) matched.push(job);
    }
    const bundle = jobsForDigest(matched, pool.slice(0, 8), trial);
    matchedTotal += matched.length;
    if (bundle.length === 0) {
      if (!dryRun) {
        await supabaseAdmin.from("alerts").update({ last_run_at: now.toISOString() }).eq("id", alert.id);
        await stampCompanyWatch(alert.user_id, paid);
      }
      continue;
    }
    if (!dryRun) {
      await sendMatch(toEmail, bundle, searchMatched.length === 0);
      await supabaseAdmin.from("alerts").update({ last_run_at: now.toISOString() }).eq("id", alert.id);
      await stampCompanyWatch(alert.user_id, paid);
    } else {
      recipients.push(toEmail);
    }
  }

  for (const userId of Array.from(new Set(savedCompanyRows.map((row) => row.user_id).filter((id): id is string => Boolean(id))))) {
    if (handledWatchUsers.has(userId)) continue;
    const paid = Boolean(paidByUser.get(userId));
    // A saved company uses the same cadence. A free account does not get an instant alert.
    if (cadence === "daily" && !paid && !trial) continue;
    if (cadence === "weekly" && paid && !trial) continue;
    const toEmail = String(emailByUser.get(userId) || "").trim().toLowerCase();
    if (!toEmail || emailed.has(toEmail)) continue;
    const pool = paid ? published : publicPublished;
    const companyMatched = jobsForCompanyWatch(
      pool.map(companyJob),
      watchesForPlan(savedCompanyRows, userId, now.getTime(), paid),
    ).map((item) => item.job);
    const bundle = jobsForDigest(companyMatched, [], trial);
    matchedTotal += companyMatched.length;
    if (bundle.length === 0) {
      if (!dryRun) await stampCompanyWatch(userId, paid);
      continue;
    }
    if (!dryRun) {
      await sendMatch(toEmail, bundle, true);
      await stampCompanyWatch(userId, paid);
    } else {
      recipients.push(toEmail);
    }
  }

  const subscriberSent = 0;
  const skippedUnconfirmed = 0;

  if ((cadence === "weekly" || trial) && !dryRun && (trial || isWeeklySendDay(now))) {
    const { data: newsRows } = await supabaseAdmin
      .from("profiles")
      .select("email,newsletter_opt_in,role");
    for (const row of newsRows || []) {
      const toEmail = String(row.email || "").trim().toLowerCase();
      if (!toEmail || emailed.has(toEmail) || !row.newsletter_opt_in) continue;
      if (liveFallback.length === 0) continue;
      const noted = toDigestJobs(liveFallback, baseUrl);
      const sendResult = await resend.emails.send({
        from,
        to: toEmail,
        subject: "Tuesday roles on CareersPal",
        html: renderAlertEmail({
          title: "Tuesday roles",
          preheader: `${noted.length} ${noted.length === 1 ? "role" : "roles"} with the pay from the listing.`,
          introHtml: noteIntro(noted.length, "Tuesday note, after the role is on the public board."),
          jobs: noted,
          unsubscribeUrl: `${baseUrl}/account?tab=alerts`,
          footerNote: "Once a week, on Tuesday, after a role is on the public board. Turn it off in your account.",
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
      const noted = toDigestJobs(liveFallback, baseUrl);
      const sendResult = await resend.emails.send({
        from,
        to: toEmail,
        subject: "Roles on CareersPal",
        html: renderAlertEmail({
          title: "Roles on the board",
          preheader: `${noted.length} ${noted.length === 1 ? "role" : "roles"} with the pay from the listing.`,
          introHtml: noteIntro(noted.length, "One-time note for this account."),
          jobs: noted,
          unsubscribeUrl: `${baseUrl}/account?tab=alerts`,
          footerNote: "This was a one-time note. A weekly alert goes out on Tuesday if you save a search in your account.",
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
