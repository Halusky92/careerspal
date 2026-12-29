import { Resend } from "resend";

import { getResendFrom } from "../resendFrom";
import { allowTransactionalEmail } from "../usageLimit";
import type { MorningReportRow } from "./autoHandoff";

export const HANDOFF_SUMMARY_RECIPIENTS = ["info@careerspal.com", "admin@careerspal.com"] as const;

export type HandoffMailReport = {
  date: string;
  skipped?: boolean;
  reason?: string | null;
  addedCompanies?: MorningReportRow[];
  addedOffers?: MorningReportRow[];
  published: MorningReportRow[];
  rejectedCompanies?: MorningReportRow[];
  rejected: MorningReportRow[];
  duplicate?: MorningReportRow[];
  deferred?: MorningReportRow[];
  currentCheck?: MorningReportRow[];
};

export type SummaryEmailSentRecord = {
  date?: string;
  sent?: boolean;
  skipped?: boolean;
  reason?: string | null;
  recipients?: string[];
  oneEmail?: boolean;
  one_summary_email?: boolean;
  perOfferEmails?: number;
};

export function handoffMailRecipients() {
  return [...HANDOFF_SUMMARY_RECIPIENTS];
}

export function summaryEmailAlreadySentToday(
  record: SummaryEmailSentRecord | null | undefined,
  date: string,
) {
  return Boolean(record?.sent && record.date === date);
}

export function keepSummaryEmailSentRecord(args: {
  date: string;
  previous?: SummaryEmailSentRecord | null;
  restored?: SummaryEmailSentRecord | null;
}): SummaryEmailSentRecord | null {
  if (summaryEmailAlreadySentToday(args.previous, args.date)) {
    return {
      date: args.date,
      sent: true,
      skipped: true,
      reason: "summary_email_already_sent_today",
      recipients: args.previous?.recipients?.length ? args.previous.recipients : handoffMailRecipients(),
      oneEmail: true,
      perOfferEmails: 0,
    };
  }
  if (summaryEmailAlreadySentToday(args.restored, args.date)) {
    return {
      date: args.date,
      sent: true,
      skipped: true,
      reason: "summary_email_already_sent_today",
      recipients: args.restored?.recipients?.length ? args.restored.recipients : handoffMailRecipients(),
      oneEmail: true,
      perOfferEmails: 0,
    };
  }
  return null;
}

export function handoffMailSubject(report: HandoffMailReport) {
  return `CareersPal Historical ATS morning summary — ${report.date}`;
}

function line(row: MorningReportRow) {
  return `${row.company || "unknown"} | ${row.ats}${row.slug ? `/${row.slug}` : ""}${row.region ? `/${row.region}` : ""} | score ${row.score ?? "—"} | ${row.title || row.jobId || "offer"} | ${row.reason}`;
}

export function handoffMailText(report: HandoffMailReport) {
  const published = report.published || [];
  const rejected = report.rejected || [];
  const duplicate = report.duplicate || [];
  const deferred = report.deferred || [];
  const currentCheck = report.currentCheck || [];
  return [
    `Historical ATS morning summary for ${report.date}`,
    "",
    "One summary email. The same report is also the GitHub Actions artifact historical-ats-auto-handoff.",
    "Published, rejected, duplicate, and deferred offers include the score and the exact reason so settings can be adjusted later.",
    "",
    `Published: ${published.length}`,
    ...(published.length > 0 ? published.map((row) => `- ${line(row)}`) : ["- none"]),
    "",
    `Rejected: ${rejected.length}`,
    ...(rejected.length > 0 ? rejected.map((row) => `- ${line(row)}`) : ["- none"]),
    "",
    `Duplicate: ${duplicate.length}`,
    ...(duplicate.length > 0 ? duplicate.map((row) => `- ${line(row)}`) : ["- none"]),
    "",
    `Deferred: ${deferred.length}`,
    ...(deferred.length > 0 ? deferred.map((row) => `- ${line(row)}`) : ["- none"]),
    "",
    `Later current check: ${currentCheck.length}`,
    ...(currentCheck.length > 0 ? currentCheck.map((row) => `- ${line(row)}`) : ["- none yet"]),
    "",
  ].join("\n");
}

export function buildHandoffSummaryEmail(report: HandoffMailReport) {
  return {
    to: handoffMailRecipients(),
    from: getResendFrom(),
    subject: handoffMailSubject(report),
    text: handoffMailText(report),
    oneEmail: true,
    perOfferEmails: 0,
  };
}

export async function sendHandoffSummaryEmail(report: HandoffMailReport) {
  const payload = buildHandoffSummaryEmail(report);
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  if (!apiKey) {
    return { sent: false, skipped: true, reason: "resend_not_configured", recipients: payload.to, subject: payload.subject };
  }
  if (!(await allowTransactionalEmail()).ok) {
    return { sent: false, skipped: true, reason: "transactional_email_limited", recipients: payload.to, subject: payload.subject };
  }
  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from: payload.from,
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
  });
  if (error) {
    return { sent: false, skipped: false, reason: error.message || "resend_send_failed", recipients: payload.to, subject: payload.subject };
  }
  return { sent: true, skipped: false, reason: null, recipients: payload.to, subject: payload.subject };
}
