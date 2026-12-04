import Link from "next/link";
import CompanyLogo from "./CompanyLogo";
import type { HiringEmployer } from "../lib/companyBoard";

const BACK = [
  "border-slate-200 bg-white text-slate-900",
  "border-indigo-200 bg-indigo-50 text-indigo-950",
  "border-indigo-600 bg-indigo-600 text-white",
];

export default function EmployerFlipGrid({ employers }: { employers: HiringEmployer[] }) {
  if (employers.length === 0) return null;
  return (
    <section className="mt-4" aria-label="Most relevant companies">
      <h2 className="text-xs font-medium text-slate-500">Most relevant companies</h2>
      <ul className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
        {employers.map((employer, index) => {
          const roleLabel = `${employer.roles} open ${employer.roles === 1 ? "role" : "roles"}`;
          return (
            <li key={employer.slug}>
              <Link
                href={`/companies/${employer.slug}`}
                aria-label={`${employer.name}, ${roleLabel}`}
                className="group block h-14 [perspective:800px]"
              >
                <span className="pointer-events-none relative block h-full w-full rounded-md transition-transform duration-500 [transform-style:preserve-3d] group-hover:[transform:rotateY(180deg)] group-focus-visible:[transform:rotateY(180deg)] motion-reduce:transition-none motion-reduce:group-hover:[transform:none]">
                  <span className="absolute inset-0 flex items-center justify-center rounded-md border border-[#c8c2dc] bg-white px-2 [backface-visibility:hidden]">
                    <CompanyLogo
                      name={employer.name}
                      logoUrl={employer.logo}
                      website={employer.website}
                      className="h-6 w-full"
                      imageClassName="mx-auto h-6 max-w-[4.5rem] object-contain"
                      fallbackClassName="text-[10px]"
                    />
                  </span>
                  <span
                    className={`absolute inset-0 flex flex-col items-center justify-center rounded-md border px-2 text-center [transform:rotateY(180deg)] [backface-visibility:hidden] ${BACK[index % BACK.length]}`}
                  >
                    <span className="text-sm font-semibold tracking-tight">{employer.roles}</span>
                    <span className="text-[10px] font-medium leading-3">{roleLabel.replace(/^\d+\s/, "")}</span>
                    <span className="mt-0.5 line-clamp-1 text-[10px] font-medium opacity-80">{employer.name}</span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
