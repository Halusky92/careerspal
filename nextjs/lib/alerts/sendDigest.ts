import { Resend } from "resend";
import { supabaseAdmin } from "../supabaseAdmin";
import { createJobSlug } from "../jobs";
import { formatJobSalary, listingPayIsZero } from "../formatSalary";
import { alertJobIsOnNiche } from "./alertNiche";
import { alertLocations, isGuestAlertConfirmed, isWeeklySendDay, jobMatchesSavedSearch, parseAlertPrefs, parseSavedSearch } from "../alertPrefs";
import { renderAlertEmail, type DigestCompany, type DigestJob } from "./emailTemplate";
import { getPublicSiteUrl } from "./siteUrl";
import { getResendFrom } from "../resendFrom";
import { ownerAdminEmails } from "../adminAccess";
import { jobsForDigest, jobsForOpenAlerts } from "./digestJobs";
import { alertJobsSince, loadAllTableRows, loadPublishedAlertJobs } from "./loadAlertJobs";
import { preferUnitedStates } from "../locationFilter";
import {
  companyFollowMailStatus,
  jobsForCompanyWatch,
  limitCompanyWatches,
  watchSlugForJob,
  watchesForUser,
  type CompanyWatch,
  type SavedCompanyRow,
} from "./companyAlert";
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
  keywords: string | null;
  tags: unknown;
  tools?: unknown;
  category: string | null;
  timestamp: number | null;
  published_at?: string | null;
  created_at?: string | null;
  origin?: string | null;
  companies?: { name?: string | null; slug?: string | null } | Array<{ name?: string | null; slug?: string | null }> | null;
};

export type SendDigestOptions = {
  dryRun?: boolean;
  force?: boolean;
  trial?: boolean;
  cadence?: "daily" | "weekly";
};

type HeldMail = {
  userId: string;
  email: string;
  paid: boolean;
  jobs: JobRow[];
  anywhereJobs: JobRow[];
  placedJobs: JobRow[];
  alertIds: string[];
  companyJobs: JobRow[];
  companyWatches: CompanyWatch[];
  confirmed: boolean;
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

/** A few roles, not a link dump. Company cards are not sliced by this. */
const DIGEST_NOTE_LIMIT = 3;

function payFromListing(job: JobRow): string {
  if (listingPayIsZero({ salary: job.salary })) return "Pay is not on the listing.";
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

function jobHref(job: JobRow, baseUrl: string) {
  return `${baseUrl}/jobs/${createJobSlug({ title: job.title || "role", id: job.id })}?utm_source=alerts`;
}

function toDigestJobs(matches: JobRow[], baseUrl: string): DigestJob[] {
  return matches.slice(0, DIGEST_NOTE_LIMIT).map((job) => ({
    title: job.title || "Role",
    company: getCompanyName(job),
    location: job.location || "",
    salary: payFromListing(job),
    href: jobHref(job, baseUrl),
  }));
}

function toCompanyCards(
  matches: JobRow[],
  watches: CompanyWatch[],
  names: Map<string, { name: string; verified: boolean }>,
  baseUrl: string,
): DigestCompany[] {
  const buckets = new Map<string, JobRow[]>();
  for (const job of matches) {
    const slug = watchSlugForJob(companyJob(job), watches);
    if (!slug) continue;
    const list = buckets.get(slug) || [];
    if (!list.some((item) => item.id === job.id)) list.push(job);
    buckets.set(slug, list);
  }
  const order = new Map(watches.map((watch, index) => [watch.slug, index]));
  return [...buckets.entries()]
    .sort((a, b) => (order.get(a[0]) ?? 0) - (order.get(b[0]) ?? 0))
    .map(([slug, jobs]) => {
      const meta = names.get(slug);
      const count = jobs.length;
      return {
        name: meta?.name || getCompanyName(jobs[0]) || slug,
        href: `${baseUrl}/companies/${slug}?utm_source=alerts`,
        detail: `${count} new ${count === 1 ? "role" : "roles"}`,
        verified: meta?.verified === true,
        roles: jobs.map((job) => ({
          title: job.title || "Role",
          salary: payFromListing(job),
          href: jobHref(job, baseUrl),
        })),
      };
    });
}

function noteIntro(count: number, when: string): string {
  const noun = count === 1 ? "role" : "roles";
  return `<p style="margin:0 0 14px;color:#D5CDE3;">${count} ${noun}. ${when} Title, company, and pay are copied from the listing.</p>`;
}

function companyIntro(count: number, when: string): string {
  const noun = count === 1 ? "company" : "companies";
  return `<p style="margin:0 0 14px;color:#D5CDE3;">${count} ${noun}. ${when}</p>`;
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
  const lookbackDays = trial ? 30 : cadence === "weekly" ? 8 : 4;
  const sinceDefault = new Date(now.getTime() - lookbackDays * 24 * 60 * 60 * 1000);
  const baseUrl = getPublicSiteUrl();
  const from = getResendFrom();

  const savedCompanyQuery = await loadAllTableRows<SavedCompanyRow>(
    db,
    "saved_companies",
    "user_id, company_slug, created_at, last_notified_at",
    ["user_id", "company_slug"],
  );
  const companyStatus = companyFollowMailStatus(savedCompanyQuery.error);
  const savedCompanyRows = companyStatus.sending ? savedCompanyQuery.data : [];

  const stopped = {
    ok: true as const,
    sent: 0,
    subscriberSent: 0,
    dryRun,
    matchedTotal: 0,
    skippedUnconfirmed: 0,
    force,
    trial,
    recipients: [] as string[],
    jobs: 0,
    companyMail: { sending: companyStatus.sending, sent: 0, reason: companyStatus.reason },
    jobMail: { sent: 0 },
  };
  if (cadence === "weekly" && !force && !isWeeklySendDay(now)) {
    return stopped;
  }

  const alertsQuery = await loadAllTableRows<AlertRow>(db, "alerts", "id,user_id,query,location,last_run_at", "id");
  const alerts = alertsQuery.data;
  if (alertsQuery.error) {
    return { ok: false as const, error: "Failed to load alerts.", companyMail: stopped.companyMail };
  }

  const userIds = Array.from(
    new Set(
      [
        ...(alerts || []).map((alert) => alert.user_id),
        ...savedCompanyRows.map((row) => row.user_id),
      ].filter((id): id is string => Boolean(id)),
    ),
  );
  const alertProfiles: Array<{ id: string; email: string | null; role: string | null; board_premium_until: string | null }> = [];
  for (let index = 0; index < userIds.length; index += 100) {
    const chunk = userIds.slice(index, index + 100);
    const { data } = await db.from("profiles").select("id,email,role,board_premium_until").in("id", chunk);
    alertProfiles.push(...((data || []) as typeof alertProfiles));
  }
  const emailByUser = new Map((alertProfiles || []).map((row) => [row.id, row.email]));
  const paidByUser = new Map(
    (alertProfiles || []).map((row) => [
      row.id,
      resolveBoardTier({ signedIn: true, role: row.role, premiumUntil: row.board_premium_until }) === "paid",
    ]),
  );

  const subscriberQuery = await loadAllTableRows<{ email?: string | null; preference?: string | null }>(
    db,
    "subscribers",
    "email,preference",
    "id",
  );
  const subscriberByEmail = new Map<string, ReturnType<typeof parseAlertPrefs>>();
  if (!subscriberQuery.error) {
    for (const row of subscriberQuery.data || []) {
      const email = String(row.email || "").trim().toLowerCase();
      if (email) subscriberByEmail.set(email, parseAlertPrefs(row.preference));
    }
  }
  const tokenFor = (email: string) => subscriberByEmail.get(email)?.token || null;
  const jobsConfirmed = (email: string) => {
    const prefs = subscriberByEmail.get(email);
    if (!prefs) return true;
    return isGuestAlertConfirmed(prefs);
  };

  const loadedJobs = await loadPublishedAlertJobs<JobRow>(db, {
    select:
      "id,title,description,location,salary,remote_policy,keywords,tags,tools,category,timestamp,published_at,created_at,origin,companies(name,slug)",
    since: alertJobsSince(now, lookbackDays),
  });
  if (!loadedJobs.ok) {
    return { ok: false as const, error: "Failed to load jobs.", companyMail: stopped.companyMail };
  }
  const recentJobs = [...loadedJobs.jobs].sort((a, b) => (listedAtMs(b) ?? b.timestamp ?? 0) - (listedAtMs(a) ?? a.timestamp ?? 0));
  const published = recentJobs.filter((job) => alertJobIsOnNiche(job) && !listingPayIsZero({ salary: job.salary }));
  const publicPublished = published.filter((job) => !isEarlyAccessListing(job));
  const liveFallback = preferUnitedStates(publicPublished).slice(0, 8);
  const arrivedSince = (job: JobRow, since: number) => {
    const listed = listedAtMs(job);
    return (listed != null && listed >= since) || (job.timestamp || 0) >= since;
  };

  const companyNames = new Map<string, { name: string; verified: boolean }>();
  if (companyStatus.sending) {
    const slugs = Array.from(new Set(savedCompanyRows.map((row) => String(row.company_slug || "").trim().toLowerCase()).filter(Boolean)));
    for (let index = 0; index < slugs.length; index += 100) {
      const chunk = slugs.slice(index, index + 100);
      const { data: companyRows } = await db.from("companies").select("slug,name,verified").in("slug", chunk);
      for (const row of companyRows || []) {
        const slug = String(row.slug || "").trim().toLowerCase();
        if (!slug) continue;
        companyNames.set(slug, { name: String(row.name || "").trim(), verified: row.verified === true });
      }
    }
  }

  let sent = 0;
  let companyMailSent = 0;
  let jobMailSent = 0;
  const emailed = new Set<string>();
  let matchedTotal = 0;
  let skippedUnconfirmed = 0;
  const recipients: string[] = [];
  const heldByUser = new Map<string, HeldMail>();

  const hold = (userId: string, email: string, paid: boolean, confirmed: boolean) => {
    const existing = heldByUser.get(userId);
    if (existing) return existing;
    const created: HeldMail = {
      userId,
      email,
      paid,
      jobs: [],
      anywhereJobs: [],
      placedJobs: [],
      alertIds: [],
      companyJobs: [],
      companyWatches: [],
      confirmed,
    };
    heldByUser.set(userId, created);
    return created;
  };

  const stampCompanies = async (userId: string, slugs: string[]) => {
    if (dryRun || !companyStatus.sending || slugs.length === 0) return;
    await db.from("saved_companies").update({ last_notified_at: now.toISOString() }).eq("user_id", userId).in("company_slug", slugs);
  };

  const stampAlerts = async (ids: string[]) => {
    if (dryRun) return;
    for (const id of ids) {
      await db.from("alerts").update({ last_run_at: now.toISOString() }).eq("id", id);
    }
  };

  for (const alert of (alerts || []) as AlertRow[]) {
    if (!alert.user_id || !alert.query) continue;
    const paid = Boolean(paidByUser.get(alert.user_id));
    // Free accounts stay on the Tuesday email. Instant alerts are the daily cadence, and only while Premium is active.
    if (cadence === "daily" && !paid && !trial) continue;
    if (cadence === "weekly" && paid && !trial) continue;
    const toEmail = String(emailByUser.get(alert.user_id) || "").trim().toLowerCase();
    if (!toEmail) continue;
    const confirmed = jobsConfirmed(toEmail);
    const held = hold(alert.user_id, toEmail, paid, confirmed);
    held.alertIds.push(alert.id);
    if (!confirmed) {
      skippedUnconfirmed += 1;
      continue;
    }
    const since = trial ? 0 : alert.last_run_at ? new Date(alert.last_run_at).getTime() : sinceDefault.getTime();
    const search = parseSavedSearch(alert.query);
    const pool = paid ? published : publicPublished;
    const bucket = alertLocations(search).length === 0 ? held.anywhereJobs : held.placedJobs;
    for (const job of pool) {
      if (!arrivedSince(job, since) || !jobMatchesSavedSearch(job, search)) continue;
      if (held.anywhereJobs.some((item) => item.id === job.id) || held.placedJobs.some((item) => item.id === job.id)) continue;
      bucket.push(job);
    }
  }

  for (const userId of Array.from(new Set(savedCompanyRows.map((row) => row.user_id).filter((id): id is string => Boolean(id))))) {
    const paid = Boolean(paidByUser.get(userId));
    // A saved company uses the same cadence. A free account does not get an instant alert.
    if (cadence === "daily" && !paid && !trial) continue;
    if (cadence === "weekly" && paid && !trial) continue;
    if (!companyStatus.sending) continue;
    const toEmail = String(emailByUser.get(userId) || "").trim().toLowerCase();
    if (!toEmail) continue;
    const pool = paid ? published : publicPublished;
    const watches = limitCompanyWatches(watchesForUser(savedCompanyRows, userId, now.getTime()), paid);
    const companyMatched = jobsForCompanyWatch(pool.map(companyJob), watches).map((item) => item.job);
    if (companyMatched.length === 0) {
      await stampCompanies(userId, watches.map((watch) => watch.slug));
      continue;
    }
    const held = hold(userId, toEmail, paid, jobsConfirmed(toEmail));
    held.companyWatches = watches;
    held.companyJobs = companyMatched;
  }

  const deliver = async (
    toEmail: string,
    subject: string,
    html: string,
    token: string | null,
    scope: "alerts" | "companies" | "all",
  ) => {
    const unsubscribeUrl = token
      ? `${baseUrl}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}&scope=${scope}`
      : `${baseUrl}/account?tab=alerts`;
    const headers = token
      ? {
          "List-Unsubscribe": `<${unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        }
      : undefined;
    const sendResult = await resend.emails.send({
      from,
      to: toEmail,
      subject,
      html,
      ...(headers ? { headers } : {}),
    });
    if (sendResult.error) return false;
    sent += 1;
    recipients.push(toEmail);
    return true;
  };

  for (const held of heldByUser.values()) {
    if (emailed.has(held.email)) continue;
    held.jobs = jobsForOpenAlerts(held.anywhereJobs, held.placedJobs);
    const pool = preferUnitedStates(held.paid ? published : publicPublished);
    const jobBundle = held.confirmed ? jobsForDigest(held.jobs, held.alertIds.length ? pool.slice(0, 8) : [], trial) : [];
    const notedJobs = toDigestJobs(jobBundle, baseUrl);
    const companyCards = toCompanyCards(held.companyJobs, held.companyWatches, companyNames, baseUrl);
    const hasJobs = notedJobs.length > 0;
    const hasCompanies = companyCards.length > 0;
    matchedTotal += held.jobs.length + held.companyJobs.length;
    if (!hasJobs && !hasCompanies) {
      if (held.confirmed) await stampAlerts(held.alertIds);
      continue;
    }
    if (dryRun) {
      recipients.push(held.email);
      emailed.add(held.email);
      continue;
    }

    const daily = cadence === "daily";
    const token = tokenFor(held.email);
    const split = held.paid && !trial && daily;
    let jobsOk = !hasJobs;
    let companiesOk = !hasCompanies;

    const jobHtml = (intro: string, footer: string, title: string) =>
      renderAlertEmail({
        title,
        preheader: `${notedJobs.length} ${notedJobs.length === 1 ? "role" : "roles"} with the pay from the listing.`,
        introHtml: noteIntro(notedJobs.length, intro),
        jobs: notedJobs,
        unsubscribeUrl: token
          ? `${baseUrl}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}&scope=alerts`
          : `${baseUrl}/account?tab=alerts`,
        footerNote: footer,
      });
    const companyHtml = (intro: string, footer: string, title: string) =>
      renderAlertEmail({
        title,
        preheader: `${companyCards.length} ${companyCards.length === 1 ? "company" : "companies"} you follow.`,
        introHtml: companyIntro(companyCards.length, intro),
        companies: companyCards,
        unsubscribeUrl: token
          ? `${baseUrl}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}&scope=companies`
          : `${baseUrl}/account?tab=alerts`,
        footerNote: footer,
      });

    if (split) {
      if (hasCompanies) {
        companiesOk = await deliver(
          held.email,
          companyCards.length === 1 ? "A company you follow added a role" : "Companies you follow added roles",
          companyHtml(
            "Premium match from a company you follow. It stops when Premium ends.",
            "Premium alert. Sent when a company you follow adds a role. It stops when Premium ends. Manage it in your account.",
            "Companies you follow",
          ),
          token,
          "companies",
        );
        if (companiesOk) companyMailSent += 1;
      }
      if (hasJobs) {
        jobsOk = await deliver(
          held.email,
          "Matching roles on CareersPal",
          jobHtml(
            "Premium match from a saved search. It stops when Premium ends.",
            "Premium alert. Sent when a saved search matches. It stops when Premium ends. Manage it in your account.",
            "Matching roles",
          ),
          token,
          "alerts",
        );
        if (jobsOk) jobMailSent += 1;
      }
    } else {
      const scope = hasJobs && hasCompanies ? "all" : hasCompanies ? "companies" : "alerts";
      const unsubscribeUrl = token
        ? `${baseUrl}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}&scope=${scope}`
        : `${baseUrl}/account?tab=alerts`;
      const subject = trial
        ? "Roles on CareersPal"
        : hasJobs
          ? "Tuesday roles on CareersPal"
          : "Tuesday companies on CareersPal";
      const title = trial ? "Roles on the board" : hasJobs ? "Tuesday roles" : "Tuesday companies";
      const intro = trial
        ? noteIntro(notedJobs.length, "One-time note for this account.")
        : hasCompanies && hasJobs
          ? `<p style="margin:0 0 14px;color:#D5CDE3;">${companyCards.length} ${companyCards.length === 1 ? "company" : "companies"} you follow, then ${notedJobs.length} ${notedJobs.length === 1 ? "role" : "roles"} from a saved search. Once a week, on Tuesday, after a role is on the public board.</p>`
          : hasCompanies
            ? companyIntro(companyCards.length, "Tuesday note for a company you follow, after the role is on the public board.")
            : noteIntro(notedJobs.length, "Tuesday note, after the role is on the public board.");
      const footer = trial
        ? "This was a one-time note. A weekly alert goes out on Tuesday if you save a search in your account."
        : hasCompanies && !hasJobs
          ? "Once a week, on Tuesday, after a role from a company you follow is on the public board. Change or stop this in your account."
          : "Once a week, on Tuesday, after a role is on the public board. Change or stop this in your account.";
      const ok = await deliver(
        held.email,
        subject,
        renderAlertEmail({
          title,
          preheader: hasCompanies
            ? `${companyCards.length} ${companyCards.length === 1 ? "company" : "companies"} you follow.`
            : `${notedJobs.length} ${notedJobs.length === 1 ? "role" : "roles"} with the pay from the listing.`,
          introHtml: intro,
          companies: companyCards,
          jobs: notedJobs,
          unsubscribeUrl,
          footerNote: footer,
        }),
        token,
        scope,
      );
      if (ok && hasJobs) jobMailSent += 1;
      if (ok && hasCompanies) companyMailSent += 1;
      jobsOk = !hasJobs || ok;
      companiesOk = !hasCompanies || ok;
    }

    if (jobsOk && held.confirmed) await stampAlerts(held.alertIds);
    if (companiesOk) await stampCompanies(held.userId, held.companyWatches.map((watch) => watch.slug));
    if (jobsOk || companiesOk) emailed.add(held.email);
  }

  const subscriberSent = 0;

  if ((cadence === "weekly" || trial) && !dryRun && (trial || isWeeklySendDay(now))) {
    const newsQuery = await loadAllTableRows<{ email?: string | null; newsletter_opt_in?: boolean | null; role?: string | null }>(
      db,
      "profiles",
      "email,newsletter_opt_in,role",
      "id",
    );
    const newsRows = newsQuery.data;
    for (const row of newsRows || []) {
      const toEmail = String(row.email || "").trim().toLowerCase();
      if (!toEmail || emailed.has(toEmail) || !row.newsletter_opt_in) continue;
      if (liveFallback.length === 0) continue;
      const noted = toDigestJobs(liveFallback, baseUrl);
      const token = tokenFor(toEmail);
      const ok = await deliver(
        toEmail,
        "Tuesday roles on CareersPal",
        renderAlertEmail({
          title: "Tuesday roles",
          preheader: `${noted.length} ${noted.length === 1 ? "role" : "roles"} with the pay from the listing.`,
          introHtml: `<p style="margin:0 0 14px;color:#D5CDE3;">${noted.length} live ${noted.length === 1 ? "role" : "roles"} from the board. This is the weekly newsletter, not a saved search.</p>`,
          jobs: noted,
          unsubscribeUrl: token
            ? `${baseUrl}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}&scope=alerts`
            : `${baseUrl}/account?tab=alerts`,
          footerNote: "Once a week, on Tuesday. Turn it off in your account.",
        }),
        token,
        "alerts",
      );
      if (ok) emailed.add(toEmail);
    }
  }

  if (trial) {
    const candidateQuery = await loadAllTableRows<{ email?: string | null; role?: string | null }>(db, "profiles", "email,role", "id");
    const candidates = candidateQuery.data;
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
      const token = tokenFor(toEmail);
      const ok = await deliver(
        toEmail,
        "Roles on CareersPal",
        renderAlertEmail({
          title: "Roles on the board",
          preheader: `${noted.length} ${noted.length === 1 ? "role" : "roles"} with the pay from the listing.`,
          introHtml: noteIntro(noted.length, "One-time note for this account."),
          jobs: noted,
          unsubscribeUrl: token
            ? `${baseUrl}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}&scope=alerts`
            : `${baseUrl}/account?tab=alerts`,
          footerNote: "This was a one-time note. A weekly alert goes out on Tuesday if you save a search in your account.",
        }),
        token,
        "alerts",
      );
      if (ok) emailed.add(toEmail);
    }
  }

  await db.from("audit_logs").insert({
    action: dryRun ? "alerts_digest_dry_run" : trial ? "alerts_trial_sent" : "alerts_twice_weekly_sent",
    metadata: {
      sent,
      subscriberSent,
      matchedTotal,
      skippedUnconfirmed,
      dryRun,
      force,
      trial,
      cadence,
      companyMailSending: companyStatus.sending,
      companyMailReason: companyStatus.reason,
      companyMailSent,
      jobMailSent,
      recipients: recipients.slice(0, 40),
    },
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
    companyMail: { sending: companyStatus.sending, sent: companyMailSent, reason: companyStatus.reason },
    jobMail: { sent: jobMailSent },
  };
}
