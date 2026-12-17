import assert from "node:assert/strict";
import test from "node:test";
import { renderAlertEmail } from "./emailTemplate";

const html = renderAlertEmail({
  title: "Tuesday roles",
  preheader: "Two roles.",
  introHtml: "<p>Tuesday note.</p>",
  companies: [
    {
      name: "Northline",
      href: "https://www.careerspal.com/companies/northline",
      detail: "1 new role",
      verified: true,
      roles: [{ title: "RevOps lead", salary: "$120k–$150k", href: "https://www.careerspal.com/jobs/revops-lead--1" }],
    },
  ],
  jobs: [
    {
      title: "Systems analyst",
      company: "Acme",
      location: "Remote",
      salary: "$90k–$110k",
      href: "https://www.careerspal.com/jobs/systems-analyst--2",
    },
  ],
  unsubscribeUrl: "https://www.careerspal.com/api/alerts/unsubscribe?token=abc",
  footerNote: "Once a week, on Tuesday, after a role is on the public board.",
});

test("alert mail uses mint and teal on the dark brand", () => {
  assert.match(html, /#191629/);
  assert.match(html, /#231F33/);
  assert.match(html, /#5EEAD4/);
  assert.match(html, /#0D9488/);
  assert.equal(html.includes("background:#ffffff"), false);
  assert.equal(html.includes("background:#f6f7fb"), false);
  assert.equal(html.includes("View on CareersPal"), false);
});

test("company cards and role cards both render", () => {
  assert.match(html, /Northline/);
  assert.match(html, /1 new role/);
  assert.match(html, />Verified</);
  assert.match(html, /RevOps lead/);
  assert.match(html, /Systems analyst/);
  assert.match(html, /\$90k–\$110k/);
  assert.match(html, /Remote/);
});

test("an unverified company does not get a verified mark", () => {
  const plain = renderAlertEmail({
    title: "Companies you follow",
    preheader: "One company.",
    introHtml: "<p>Premium.</p>",
    companies: [
      {
        name: "Plain Co",
        href: "https://www.careerspal.com/companies/plain-co",
        detail: "1 new role",
        verified: false,
        roles: [{ title: "Ops manager", salary: "Pay is not on the listing.", href: "https://www.careerspal.com/jobs/ops--3" }],
      },
    ],
    unsubscribeUrl: "https://www.careerspal.com/account?tab=alerts",
  });
  assert.equal(plain.includes(">Verified<"), false);
  assert.match(plain, /Plain Co/);
});
