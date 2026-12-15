import Link from "next/link";
import { HomeCategoryChip } from "./HomeCategoryChip";
import HoverLink from "./HoverLink";
import CompanyLogo from "./CompanyLogo";
import Compass from "./Compass";
import { BOARD_PREMIUM_PRICE, formatPremiumUsd } from "../lib/boardAccess";
import type { HiringEmployer } from "../lib/companyBoard";

function RolesMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="5" y="6" width="22" height="20" rx="2" />
      <path d="M9 12h14M9 16h10M9 20h12" strokeLinecap="round" />
    </svg>
  );
}

function PayMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="6" y="8" width="20" height="16" rx="2" />
      <path d="M6 13h20" />
      <path d="M11 18h6" strokeLinecap="round" />
    </svg>
  );
}

function FreshMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="7" y="8" width="18" height="16" rx="2" />
      <path d="M7 13h18" />
      <path d="M12 6.5v3M20 6.5v3" strokeLinecap="round" />
    </svg>
  );
}

const REASONS = [
  {
    title: "Know what it pays.",
    body: "See published salary ranges before you apply. No more guessing.",
    mark: <PayMark />,
  },
  {
    title: "Built for Ops.",
    body: "Discover relevant remote and hybrid roles without sorting through unrelated jobs.",
    mark: <RolesMark />,
  },
  {
    title: "New jobs every day.",
    body: "Find fresh opportunities and apply directly on the company's website.",
    mark: <FreshMark />,
  },
] as const;

function FilterGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M4 6h16l-6 7v5l-4 2v-7L4 6z" strokeLinejoin="round" />
    </svg>
  );
}

function PayGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <rect x="4" y="6" width="16" height="12" rx="2" />
      <path d="M4 10h16" />
    </svg>
  );
}

function CheckedGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <circle cx="12" cy="12" r="7" />
      <path d="M8.5 12.2l2.4 2.4 4.6-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function WindowGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <circle cx="12" cy="12" r="7" />
      <path d="M12 8.5V12l2.4 1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const REQUIREMENTS = [
  {
    title: "Strict Operations filter",
    detail: "Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff.",
    mark: <FilterGlyph />,
  },
  {
    title: "Published pay",
    detail: "A listing shows the pay the employer included.",
    mark: <PayGlyph />,
  },
  {
    title: "Each role checked",
    detail: "A role is reviewed before it is published.",
    mark: <CheckedGlyph />,
  },
  {
    title: "Tuesday email",
    detail: "A free account gets one email on Tuesday. Instant alerts are Premium, and they stop when the membership ends.",
    mark: <WindowGlyph />,
  },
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
    a: `Premium is ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month. Every live role stays on the board. A free account gets one email on Tuesday. Instant alerts are Premium, and they stop when the membership ends.`,
  },
] as const;

export type HomeLink = { href: string; label: string; slug?: string };

function withLogos(employers: HiringEmployer[]) {
  return employers.filter((employer) => employer.logo && employer.name);
}

export function WhyLookHere() {
  return (
    <section className="bg-[#302943] pb-16 pt-6" aria-label="Why look here">
      <div className="mx-auto max-w-3xl px-4">
        <h2 className="text-center text-3xl font-semibold tracking-tight text-white">Why look here</h2>
        <ul className="mt-5 grid gap-2.5 sm:grid-cols-3">
          {REASONS.map((reason) => (
            <li key={reason.title} className="rounded-md border border-[#0D9488] bg-[#302943] px-3 py-3 shadow-[0_0_18px_rgba(13,148,136,0.35)]">
              <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-md border border-[#0D9488] bg-[#0F766E]/20 text-[#6ee7b7]">
                {reason.mark}
              </div>
              <h3 className="text-sm font-semibold leading-5 text-white">{reason.title}</h3>
              <p className="mt-1 text-xs leading-4 text-white/90">{reason.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function HowYouFind() {
  return (
    <section className="bg-[#302943] py-16 sm:py-20" aria-label="How you find a role first">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <h2 className="text-center text-3xl font-semibold tracking-tight text-white">How you find a role first</h2>
        <ol className="relative mt-12 grid grid-cols-3 gap-3 sm:gap-8">
          <div className="cp-teal-line pointer-events-none absolute top-11 right-[16.67%] left-[16.67%] z-0 h-px" aria-hidden="true" />
          {FIND_STEPS.map((step) => (
            <li key={step.title} className="cp-teal-halo relative z-10 flex flex-col items-center rounded-2xl border bg-[#302943] px-3 pb-5 pt-4 text-center">
              <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full border border-white/30 bg-[#302943] text-[#d5cef0]">
                {step.mark}
              </div>
              <h3 className="mt-4 max-w-[12rem] text-sm font-semibold leading-5 text-white sm:text-base">{step.title}</h3>
            </li>
          ))}
        </ol>
        <div className="cp-teal-halo mx-auto mt-12 flex max-w-3xl items-center gap-4 rounded-2xl border bg-[#302943] px-5 py-4">
          <Compass className="h-9 w-9 shrink-0 text-[#6ee7b7]" />
          <p className="text-sm leading-6 text-white sm:text-base">
            A short list of Operations roles. The pay shown is the pay the employer included.
          </p>
        </div>
      </div>
    </section>
  );
}

const LOGO_GRID = 15;

function logoGrid(employers: HiringEmployer[]) {
  return withLogos(employers)
    .sort((a, b) => b.roles - a.roles || a.name.localeCompare(b.name))
    .slice(0, LOGO_GRID);
}

export function LogoRow({ employers }: { employers: HiringEmployer[] }) {
  const logos = logoGrid(employers);
  if (logos.length === 0) return null;
  return (
    <section className="bg-[#282241] py-16" aria-label="Companies hiring on the board">
      <h2 className="mx-auto max-w-3xl px-4 text-center text-3xl font-semibold tracking-tight text-white">
        Specialists in their field, hiring for the work you do.
      </h2>
      <ul className="mx-auto mt-10 grid max-w-5xl grid-cols-5 justify-center gap-3 px-4">
        {logos.map((employer) => {
          const roleWord = employer.roles === 1 ? "role" : "roles";
          const roleLabel = `${employer.roles} ${roleWord}`;
          return (
            <li key={employer.slug}>
              <HoverLink
                href={`/companies/${employer.slug}`}
                aria-label={`${employer.name}, ${roleLabel}`}
                className="group block h-20 [perspective:800px] sm:h-24"
              >
                <span className="pointer-events-none relative block h-full w-full transition-transform duration-500 [transform-style:preserve-3d] group-hover:[transform:rotateY(180deg)] group-focus-visible:[transform:rotateY(180deg)] motion-reduce:transition-none motion-reduce:group-hover:[transform:rotateY(180deg)] motion-reduce:group-focus-visible:[transform:rotateY(180deg)]">
                  <span className="absolute inset-0 flex items-center justify-center rounded-xl border border-[#e4dff2] bg-white px-2 shadow-[0_10px_24px_rgba(0,0,0,0.28)] [backface-visibility:hidden]">
                    <CompanyLogo
                      name={employer.name}
                      logoUrl={employer.logo}
                      website={employer.website}
                      className="h-6 w-full sm:h-8"
                      imageClassName="mx-auto h-6 max-w-full object-contain sm:h-8"
                      fallbackClassName="text-[10px]"
                    />
                  </span>
                  <span className="absolute inset-0 flex flex-col items-center justify-center rounded-xl border border-[#e4dff2] bg-white px-2 text-center shadow-[0_10px_24px_rgba(0,0,0,0.28)] [transform:rotateY(180deg)] [backface-visibility:hidden]">
                    <span className="text-lg font-semibold leading-none text-[#231F33] sm:text-2xl">{employer.roles}</span>
                    <span className="mt-1 text-[10px] font-medium uppercase tracking-wide text-[#231F33]/70 sm:text-xs">{roleWord}</span>
                  </span>
                </span>
              </HoverLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function FactsTable() {
  return (
    <section className="bg-[#282241] py-16" aria-label="What CareersPal requires">
      <div className="mx-auto max-w-3xl px-4">
        <h2 className="text-center text-3xl font-semibold tracking-tight text-white">What CareersPal requires</h2>
        <div className="mt-8 overflow-hidden rounded-2xl border border-white/15 bg-[#302943]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/15">
                <th scope="col" className="px-5 py-4 text-sm font-medium text-white/60">
                  <span className="sr-only">Requirement</span>
                </th>
                <th scope="col" className="w-28 px-4 py-4 text-center text-sm font-semibold text-white">
                  CareersPal
                </th>
              </tr>
            </thead>
            <tbody>
              {REQUIREMENTS.map((row) => (
                <tr key={row.title} className="border-t border-white/10">
                  <th scope="row" className="px-5 py-4 font-semibold text-white">
                    <span className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#282241] text-[#d5cef0]">
                        {row.mark}
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-white">{row.title}</span>
                        <span className="mt-1 block text-sm font-normal leading-5 text-white/90">{row.detail}</span>
                      </span>
                    </span>
                  </th>
                  <td className="px-4 py-4 text-center">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-white">
                      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span className="sr-only">Required</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export function FindRoleAgain() {
  return (
    <section className="bg-[#302943] px-4 py-16 text-center" aria-label="Find my next role">
      <p className="text-lg font-semibold tracking-tight text-white">Click through and fill the compass.</p>
      <Link
        href="/onboard"
        className="mt-5 inline-flex h-12 items-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-700"
      >
        <Compass className="h-5 w-5" />
        Find my next role
      </Link>
    </section>
  );
}

export function HomeFaq() {
  return (
    <section className="bg-[#282241] py-16" aria-label="FAQ">
      <div className="cp-faq cp-faq-dark mx-auto max-w-3xl px-4">
        {FAQ.map((item) => (
          <details key={item.q} className="border-t border-white/15 last:border-b">
            <summary className="py-5 text-base font-semibold text-white">{item.q}</summary>
            <p className="pb-5 pr-8 text-sm leading-6 text-white/90">{item.a}</p>
          </details>
        ))}
        <div className="pt-10 text-center">
          <Link
            href="/onboard"
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-700"
          >
            <Compass className="h-5 w-5" />
            Find my next role
          </Link>
        </div>
      </div>
    </section>
  );
}

export function StartCompass() {
  return (
    <section className="bg-[#302943] px-4 pb-4 pt-16 text-center" aria-label="Start the compass">
      <Link
        href="/onboard"
        className="inline-flex h-12 items-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-700"
      >
        <Compass className="h-5 w-5" />
        Start the compass
      </Link>
    </section>
  );
}

const chipClass =
  "flex h-full min-h-10 w-full items-center rounded-lg border border-[#D5CDE3] bg-[#E9E5F0] px-3 py-2 text-sm font-medium leading-5 text-[#231F33] hover:bg-[#F1EEF7]";

export function HomeJobLinks({ categories, professions }: { categories: HomeLink[]; professions: HomeLink[] }) {
  if (categories.length === 0 && professions.length === 0) return null;
  const columns: { title: string; items: HomeLink[] }[] = [];
  if (categories.length > 0) columns.push({ title: "Categories", items: categories });
  if (professions.length > 0) columns.push({ title: "Professions", items: professions });
  return (
    <section className="bg-[#302943] px-4 pb-16" aria-label="Jobs on the board">
      <div className="mx-auto max-w-3xl">
        <p className="text-center text-base font-semibold text-white">
          Categories and professions with roles on the board.
        </p>
        <div className="mt-8 space-y-8">
          {columns.map((column) => (
            <div key={column.title}>
              <h2 className="text-sm font-semibold text-white">{column.title}</h2>
              <ul className="mt-3 grid grid-cols-2 gap-2">
                {column.items.map((item) => (
                  <li key={item.slug || item.href} className="min-w-0">
                    {item.slug ? (
                      <HomeCategoryChip slug={item.slug} label={item.label} />
                    ) : (
                      <HoverLink href={item.href} className={chipClass}>
                        {item.label}
                      </HoverLink>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
