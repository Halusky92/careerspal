import { Resend } from "resend";

import { adminNotifyEmails } from "../adminNotify";
import { getResendFrom } from "../resendFrom";
import { allowTransactionalEmail } from "../usageLimit";
import type { MorningReportRow } from "./autoHandoff";

export type HandoffMailReport = {
  date: string;
  skipped?: boolean;
  reason?: string | null;
  addedCompanies?: MorningReportRow[];
  addedOffers?: MorningReportRow[];
  published: MorningReportRow[];
  rejectedCompanies?: MorningReportRow[];
  rejected: MorningReportRow[];
};

export function handoffMailRecipients() {
  return adminNotifyEmails();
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
  return [
    `Historical ATS morning summary for ${report.date}`,
    "",
    "One summary email. The same report is also the GitHub Actions artifact historical-ats-auto-handoff.",
    "Published and rejected offers include the score and the exact reason so settings can be adjusted later.",
    "",
    `Published: ${published.length}`,
    ...(published.length > 0 ? published.map((row) => `- ${line(row)}`) : ["- none"]),
    "",
    `Rejected: ${rejected.length}`,
    ...(rejected.length > 0 ? rejected.map((row) => `- ${line(row)}`) : ["- none"]),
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
