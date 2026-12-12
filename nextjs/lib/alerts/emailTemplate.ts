const siteUrl = () =>
  (process.env.NEXT_PUBLIC_SITE_URL || "https://www.careerspal.com").replace(/\/+$/, "");

const escapeHtml = (value?: string | null) =>
  (value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export type DigestJob = {
  title: string;
  company: string;
  location: string;
  salary: string;
  href: string;
};

export function renderAlertEmail(args: {
  title: string;
  preheader: string;
  introHtml: string;
  jobs?: DigestJob[];
  cta?: { label: string; href: string };
  unsubscribeUrl: string;
  footerNote?: string;
}) {
  const rows = (args.jobs || [])
    .map(
      (job) => `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.45;color:#111827;">
          <a href="${escapeHtml(job.href)}" style="color:#111827;font-weight:600;text-decoration:underline;">${escapeHtml(job.title)}</a><br />
          <span style="color:#374151;">${escapeHtml(job.company)}</span><br />
          <span style="color:#374151;">${escapeHtml(job.salary)}</span>
        </p>
      `,
    )
    .join("");

  return `
  <!doctype html>
  <html>
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>${escapeHtml(args.title)}</title>
    </head>
    <body style="margin:0;padding:0;background:#f6f7fb;font-family:Inter,Segoe UI,Arial,sans-serif;">
      <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
        ${escapeHtml(args.preheader)}
      </div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f7fb;">
        <tr>
          <td align="center" style="padding:32px 16px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border-radius:16px;overflow:hidden;">
              <tr>
                <td style="padding:22px 22px 4px;">
                  <div style="font-size:12px;letter-spacing:1.2px;text-transform:uppercase;color:#64748b;">CareersPal</div>
                  <h1 style="margin:8px 0 0;font-size:18px;line-height:1.3;color:#111827;">${escapeHtml(args.title)}</h1>
                </td>
              </tr>
              <tr>
                <td style="padding:8px 22px 0;font-size:15px;line-height:1.5;color:#111827;">
                  ${args.introHtml}
                  ${rows}
                </td>
              </tr>
              ${
                args.cta
                  ? `<tr><td style="padding:8px 28px 24px;"><a href="${escapeHtml(args.cta.href)}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:12px 16px;border-radius:10px;font-weight:600;">${escapeHtml(args.cta.label)}</a></td></tr>`
                  : ""
              }
              <tr>
                <td style="padding:16px 28px 24px;border-top:1px solid #eef0f5;font-size:12px;color:#6b7280;">
                  ${escapeHtml(args.footerNote || "One email a week, on Tuesday, after a role is public.")}
                  <div style="margin-top:8px;"><a href="${escapeHtml(args.unsubscribeUrl)}" style="color:#4f46e5;">Unsubscribe</a></div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>
`;
}

export { escapeHtml };
