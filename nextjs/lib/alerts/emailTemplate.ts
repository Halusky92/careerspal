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

export type DigestCompanyRole = {
  title: string;
  salary: string;
  href: string;
};

export type DigestCompany = {
  name: string;
  href: string;
  detail: string;
  verified?: boolean;
  roles: DigestCompanyRole[];
};

const CARD = "background:#302943;border:1px solid #0F766E;border-left:4px solid #5EEAD4;border-radius:12px;";

function roleCard(job: DigestJob) {
  const place = [job.company, job.location].filter(Boolean).join(" · ");
  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 12px;${CARD}">
      <tr>
        <td style="padding:14px 16px;">
          <a href="${escapeHtml(job.href)}" style="color:#F8F7FC;font-size:16px;line-height:1.35;font-weight:650;text-decoration:none;">${escapeHtml(job.title)}</a>
          ${place ? `<div style="margin-top:4px;color:#D5CDE3;font-size:13px;line-height:1.4;">${escapeHtml(place)}</div>` : ""}
          <div style="margin-top:8px;color:#5EEAD4;font-size:14px;line-height:1.4;font-weight:650;">${escapeHtml(job.salary)}</div>
        </td>
      </tr>
    </table>`;
}

function companyCard(company: DigestCompany) {
  const roles = company.roles
    .map(
      (role) => `
        <div style="margin-top:10px;">
          <a href="${escapeHtml(role.href)}" style="color:#F8F7FC;font-size:14px;line-height:1.35;font-weight:650;text-decoration:none;">${escapeHtml(role.title)}</a>
          <div style="margin-top:2px;color:#5EEAD4;font-size:13px;line-height:1.4;">${escapeHtml(role.salary)}</div>
        </div>`,
    )
    .join("");
  const verified = company.verified
    ? `<span style="display:inline-block;margin-left:8px;padding:2px 8px;border:1px solid #5EEAD4;border-radius:999px;color:#5EEAD4;font-size:11px;letter-spacing:0.04em;">Verified</span>`
    : "";
  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 12px;${CARD}">
      <tr>
        <td style="padding:14px 16px;">
          <div style="color:#5EEAD4;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;">Company</div>
          <div style="margin-top:4px;">
            <a href="${escapeHtml(company.href)}" style="color:#F8F7FC;font-size:16px;line-height:1.35;font-weight:650;text-decoration:none;">${escapeHtml(company.name)}</a>${verified}
          </div>
          <div style="margin-top:4px;color:#D5CDE3;font-size:13px;line-height:1.4;">${escapeHtml(company.detail)}</div>
          ${roles}
        </td>
      </tr>
    </table>`;
}

export function renderAlertEmail(args: {
  title: string;
  preheader: string;
  introHtml: string;
  jobs?: DigestJob[];
  companies?: DigestCompany[];
  cta?: { label: string; href: string };
  unsubscribeUrl: string;
  footerNote?: string;
}) {
  const companies = (args.companies || []).map(companyCard).join("");
  const jobs = (args.jobs || []).map(roleCard).join("");

  return `
  <!doctype html>
  <html>
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>${escapeHtml(args.title)}</title>
    </head>
    <body bgcolor="#191629" style="margin:0;padding:0;background:#191629;font-family:Inter,Segoe UI,Arial,sans-serif;">
      <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
        ${escapeHtml(args.preheader)}
      </div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#191629" style="background:#191629;">
        <tr>
          <td align="center" style="padding:32px 16px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#231F33" style="max-width:640px;background:#231F33;border:1px solid #0D9488;border-radius:16px;">
              <tr>
                <td style="padding:22px 22px 4px;">
                  <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#5EEAD4;">CareersPal</div>
                  <h1 style="margin:8px 0 0;font-size:20px;line-height:1.3;color:#F8F7FC;">${escapeHtml(args.title)}</h1>
                </td>
              </tr>
              <tr>
                <td style="padding:8px 22px 4px;font-size:15px;line-height:1.5;color:#D5CDE3;">
                  ${args.introHtml}
                  ${companies}
                  ${jobs}
                </td>
              </tr>
              ${
                args.cta
                  ? `<tr><td style="padding:8px 22px 8px;"><a href="${escapeHtml(args.cta.href)}" style="display:inline-block;background:#0D9488;color:#ffffff;text-decoration:none;padding:12px 16px;border-radius:10px;font-weight:650;">${escapeHtml(args.cta.label)}</a></td></tr>`
                  : ""
              }
              <tr>
                <td style="padding:16px 22px 22px;border-top:1px solid #3d3558;font-size:12px;line-height:1.5;color:#C4BDD2;">
                  ${escapeHtml(args.footerNote || "One email a week, on Tuesday, after a role is public.")}
                  <div style="margin-top:8px;"><a href="${escapeHtml(args.unsubscribeUrl)}" style="color:#5EEAD4;">Unsubscribe</a></div>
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
