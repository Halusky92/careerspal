export const JOB_REPORT_REASON = "This listing looks wrong.";

export type JobReport = {
  jobId: string;
  jobUrl: string;
  company: string;
  reason: string;
};

const clip = (value: string, max: number) => value.trim().slice(0, max);

export function jobReportFromSearch(params: {
  jobId?: string | null;
  jobUrl?: string | null;
  company?: string | null;
  reason?: string | null;
}): JobReport | null {
  const jobId = clip(params.jobId || "", 80);
  if (!jobId) return null;
  const jobUrl = clip(params.jobUrl || "", 500);
  const company = clip(params.company || "", 200);
  const reason = clip(params.reason || "", 300) || JOB_REPORT_REASON;
  return { jobId, jobUrl, company, reason };
}

export function readJobReportParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] || "" : value || "";
}

export function jobReportQuery(report: JobReport) {
  const params = new URLSearchParams();
  params.set("jobId", report.jobId);
  if (report.jobUrl) params.set("jobUrl", report.jobUrl);
  if (report.company) params.set("company", report.company);
  params.set("reason", report.reason);
  return params.toString();
}

export function jobReportSupportHref(report: JobReport) {
  return `/support?${jobReportQuery(report)}`;
}

export function jobReportScamHref(report: JobReport) {
  return `/scam-alert?${jobReportQuery(report)}`;
}

/** A site path becomes the public job URL. An absolute URL is left as entered. */
export function absoluteJobUrl(jobUrl: string, origin: string) {
  const value = jobUrl.trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  const base = origin.replace(/\/$/, "");
  return `${base}${value.startsWith("/") ? value : `/${value}`}`;
}

export function jobReportMessage(report: JobReport, origin: string) {
  const url = absoluteJobUrl(report.jobUrl, origin);
  return [
    `Job id: ${report.jobId}`,
    url ? `Job URL: ${url}` : "",
    report.company ? `Company: ${report.company}` : "",
    `Reason: ${report.reason}`,
  ]
    .filter(Boolean)
    .join("\n");
}
