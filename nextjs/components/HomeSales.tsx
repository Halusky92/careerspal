import Link from "next/link";
import CompanyLogo from "./CompanyLogo";
import Compass from "./Compass";
import { BOARD_PREMIUM_PRICE, formatPremiumUsd } from "../lib/boardAccess";
import type { HiringEmployer } from "../lib/companyBoard";

function RolesMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="5" y="6" width="22" height="20" rx="2" />
      <path d="M9 12h14M9 16h10M9 20h12" strokeLinecap="round" />
    </svg>
  );
}

function PayMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="6" y="8" width="20" height="16" rx="2" />
      <path d="M6 13h20" />
      <path d="M11 18h6" strokeLinecap="round" />
    </svg>
  );
}

function WindowMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="16" cy="16" r="9" />
      <path d="M16 11v5.2l3.2 2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const REASONS = [
  {
    title: "Operations roles",
    body: "The board is Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff.",
    mark: <RolesMark />,
  },
  {
    title: "Published pay",
    body: "A listing shows the pay the employer included.",
    mark: <PayMark />,
  },
  {
    title: "72-hour window",
    body: "A new role from a company board stays with Premium for the first 72 hours.",
    mark: <WindowMark />,
  },
] as const;

const FACTS = [
  ["Board", "Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff."],
  ["Pay", "The pay on the listing is the pay the employer included."],
  ["Apply", "You apply on the company site."],
  ["72-hour window", "A new role from a company board stays with Premium for the first 72 hours, then it joins the public board."],
  ["Employer posts", "A role an employer posts is public once it is approved."],
  ["Premium", `Premium is ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month.`],
] as const;

function SearchMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="5.5" />
      <path d="M15 15l4 4" strokeLinecap="round" />
    </svg>
  );
}

function CheckedMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M6 12.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AlertMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M6.5 16.5h11l-1.2-2.1V10a4.3 4.3 0 0 0-8.6 0v4.4L6.5 16.5z" strokeLinejoin="round" />
      <path d="M10 16.5a2 2 0 0 0 4 0" strokeLinecap="round" />
    </svg>
  );
}

const FIND_STEPS = [
  { title: "We search hundreds of companies daily", mark: <SearchMark /> },
  { title: "Each role is checked", mark: <CheckedMark /> },
  { title: "Your fast apply alert", mark: <AlertMark /> },
] as const;

const FAQ = [
  {
    q: "How does this differ from a general board?",
    a: "CareersPal lists Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff. It is not a general job board.",
  },
  {
    q: "Where do roles come from?",
    a: "From company career boards, and from employers who post a role here. A listing is checked before it is published.",
  },
  {
    q: "Are the roles remote?",
    a: "Remote, hybrid, and onsite all appear when the listing says so. The board is not limited to remote roles.",
  },
  {
    q: "What is Premium?",
    a: `Premium is ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month. A new role from a company board stays with Premium for the first 72 hours, then it joins the public board. A role an employer posts is public once it is approved.`,
  },
] as const;

export type HomeLink = { href: string; label: string };

function withLogos(employers: HiringEmployer[]) {
  return employers.filter((employer) => employer.logo && employer.name);
}

export function WhyLookHere() {
  return (
    <section className="bg-[#2A2344] pb-16 pt-6" aria-label="Why look here">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 className="text-center text-3xl font-semibold tracking-tight text-white">Why look here</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-3">
          {REASONS.map((reason) => (
            <li key={reason.title} className="rounded-md border border-white/15 bg-[#1c1733] px-5 py-6">
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-md bg-white/10 text-[#d5cef0]">
                {reason.mark}
              </div>
              <h3 className="text-base font-semibold text-white">{reason.title}</h3>
              <p className="mt-2 text-sm leading-6 text-white/70">{reason.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function HowYouFind() {
  return (
    <section className="bg-[#2A2344] py-16 sm:py-20" aria-label="How you find a role first">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <h2 className="text-center text-3xl font-semibold tracking-tight text-white">How you find a role first</h2>
        <ol className="relative mt-12 grid grid-cols-3 gap-3 sm:gap-8">
          <div className="pointer-events-none absolute top-7 right-[16.67%] left-[16.67%] h-px bg-white/30" aria-hidden="true" />
          {FIND_STEPS.map((step) => (
            <li key={step.title} className="relative flex flex-col items-center text-center">
              <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full border border-white/30 bg-[#2A2344] text-[#d5cef0]">
                {step.mark}
              </div>
              <h3 className="mt-4 max-w-[12rem] text-sm font-semibold leading-5 text-white sm:text-base">{step.title}</h3>
            </li>
          ))}
        </ol>
        <div className="mx-auto mt-12 flex max-w-3xl items-center gap-4 rounded-2xl border border-white/15 bg-[#1c1733] px-5 py-4">
          <Compass className="h-9 w-9 shrink-0 text-[#6ee7b7]" />
          <p className="text-sm leading-6 text-white sm:text-base">
            A short list of Operations roles. The pay shown is the pay the employer included.
          </p>
        </div>
      </div>
    </section>
  );
}

export function LogoRow({ employers }: { employers: HiringEmployer[] }) {
  const logos = withLogos(employers);
  if (logos.length === 0) return null;
  const loop = logos.length > 3 ? [...logos, ...logos] : logos;
  return (
    <section className="bg-[#fffdf8] py-16">
      <p className="text-center text-sm text-slate-600">Companies hiring on the board.</p>
      <div className="cp-logo-fade mt-6 overflow-hidden">
        <ul className={logos.length > 3 ? "cp-logo-marquee flex w-max gap-3" : "flex flex-wrap justify-center gap-3"}>
          {loop.map((employer, index) => (
            <li key={`${employer.slug}-${index}`}>
              <Link
                href={`/companies/${employer.slug}`}
                aria-label={employer.name}
                className="flex h-20 w-40 items-center justify-center rounded-2xl border border-[#e7e2f2] bg-[#fffdf8] px-4 shadow-[0_8px_20px_rgba(42,35,68,0.05)]"
              >
                <CompanyLogo
                  name={employer.name}
                  logoUrl={employer.logo}
                  website={employer.website}
                  className="h-8 w-full"
                  imageClassName="mx-auto h-8 max-w-[6rem] object-contain"
                  fallbackClassName="text-[10px]"
                />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function FactsTable() {
  return (
    <section className="mx-auto max-w-2xl px-4 py-16" aria-label="What CareersPal publishes">
      <div className="overflow-hidden rounded-2xl border border-[#e7e2f2] bg-[#fffdf8] shadow-[0_8px_24px_rgba(42,35,68,0.05)]">
        <h2 className="px-5 pt-5 text-lg font-semibold text-slate-950">What CareersPal publishes</h2>
        <table className="mt-3 w-full text-left text-sm">
          <tbody>
            {FACTS.map(([fact, detail]) => (
              <tr key={fact} className="border-t border-[#e7e2f2]">
                <th scope="row" className="w-[38%] px-5 py-3 align-top font-semibold text-slate-900">
                  {fact}
                </th>
                <td className="px-5 py-3 text-slate-600">{detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function FindRoleAgain() {
  return (
    <div className="mx-auto max-w-2xl px-4 pb-4 text-center">
      <Link
        href="/compass"
        className="inline-flex h-12 items-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-700"
      >
        <Compass className="h-4 w-4" />
        Find my next role
      </Link>
    </div>
  );
}

export function HomeFaq() {
  return (
    <section className="mx-auto max-w-2xl px-4 py-16" aria-label="FAQ">
      <div className="cp-faq rounded-3xl border border-[#e7e2f2] bg-[#fffdf8] px-6 py-7 shadow-[0_8px_24px_rgba(42,35,68,0.05)] sm:px-8">
        <h2 className="text-2xl font-semibold text-slate-950">FAQ</h2>
        <div className="mt-4">
          {FAQ.map((item, index) => (
            <details key={item.q} open={index === 0} className="border-t border-[#e7e2f2] py-4 first:border-t-0">
              <summary className="text-base font-semibold text-slate-900">{item.q}</summary>
              <p className="mt-2 pr-6 text-sm leading-6 text-slate-600">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HomeJobLinks({ categories, professions }: { categories: HomeLink[]; professions: HomeLink[] }) {
  if (categories.length === 0 && professions.length === 0) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16" aria-label="Jobs on the board">
      {categories.length > 0 ? (
        <div>
          <h2 className="text-sm font-semibold text-slate-950">Categories</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {categories.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="inline-flex h-9 items-center rounded-full border border-[#c8c2dc] bg-[#fffdf8] px-3 text-sm font-medium text-slate-800 hover:border-teal-700/40">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {professions.length > 0 ? (
        <div className="mt-6">
          <h2 className="text-sm font-semibold text-slate-950">Professions</h2>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
            {professions.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-sm font-medium text-teal-800 hover:text-teal-950">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
