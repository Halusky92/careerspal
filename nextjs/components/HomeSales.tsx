import Link from "next/link";
import CompanyLogo from "./CompanyLogo";
import Compass from "./Compass";
import { BOARD_PREMIUM_PRICE, formatPremiumUsd } from "../lib/boardAccess";
import type { HiringEmployer } from "../lib/companyBoard";

const FACTS = [
  ["Operations roles", "The board is Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff."],
  ["Published pay", "A listing shows the pay the employer included."],
  ["72-hour window", "A new role from a company board stays with Premium for the first 72 hours."],
] as const;

const FAQ = [
  {
    q: "What is on the board?",
    a: "Operations roles, with the pay the employer included. Remote and hybrid both appear when the listing says so.",
  },
  {
    q: "How are roles found?",
    a: "Roles are read from company boards, then checked before they are published. You apply on the company site.",
  },
  {
    q: "What is the 72-hour window?",
    a: "A new role we add from a company board stays with Premium for the first 72 hours, then it joins the public board. A role an employer posts is public once it is approved.",
  },
  {
    q: "Do I need an account?",
    a: "Career Compass does not require one. You can skip the account step and still see the matching public roles. The homepage shows five roles, then Compass continues.",
  },
  {
    q: "What does Premium cost?",
    a: `Premium is ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month. It includes roles from the first 72 hours, an email after each search when a role matches, and more than one saved search.`,
  },
] as const;

export function LogoRow({ employers }: { employers: HiringEmployer[] }) {
  const logos = employers.filter((employer) => employer.logo && employer.name);
  if (logos.length === 0) return null;
  const loop = logos.length > 3 ? [...logos, ...logos] : logos;
  return (
    <div className="mx-auto max-w-6xl px-4 pt-8">
      <p className="text-center text-sm text-white/80">Companies hiring on the board.</p>
      <div className="mt-4 overflow-hidden">
        <ul className={logos.length > 3 ? "cp-logo-marquee flex w-max gap-3" : "flex flex-wrap justify-center gap-3"}>
          {loop.map((employer, index) => (
            <li key={`${employer.slug}-${index}`}>
              <Link
                href={`/companies/${employer.slug}`}
                aria-label={employer.name}
                className="flex h-14 w-28 items-center justify-center rounded-xl border border-[#e7e2f2] bg-[#fffdf8] px-3"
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
    </div>
  );
}

export function FactsTable() {
  return (
    <section className="mx-auto mt-8 max-w-xl px-4" aria-label="What CareersPal publishes">
      <div className="overflow-hidden rounded-2xl border border-[#e7e2f2] bg-[#fffdf8]">
        <h2 className="px-5 pt-5 text-lg font-semibold text-slate-950">What CareersPal publishes</h2>
        <table className="mt-3 w-full text-left text-sm">
          <tbody>
            {FACTS.map(([fact, detail]) => (
              <tr key={fact} className="border-t border-[#e7e2f2]">
                <th scope="row" className="px-5 py-3 align-top font-semibold text-slate-900">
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
    <div className="mx-auto mt-8 max-w-xl px-4 text-center">
      <Link
        href="/compass"
        className="inline-flex h-11 items-center gap-2 rounded-md bg-teal-600 px-5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-700"
      >
        <Compass className="h-4 w-4" />
        Find my next role
      </Link>
    </div>
  );
}

export function HomeFaq() {
  return (
    <section className="mx-auto mt-8 max-w-xl px-4 pb-10" aria-label="FAQ">
      <div className="rounded-2xl border border-[#e7e2f2] bg-[#fffdf8] px-5 py-5">
        <h2 className="text-lg font-semibold text-slate-950">FAQ</h2>
        <dl className="mt-4 space-y-4">
          {FAQ.map((item) => (
            <div key={item.q}>
              <dt className="text-sm font-semibold text-slate-900">{item.q}</dt>
              <dd className="mt-1 text-sm leading-6 text-slate-600">{item.a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
