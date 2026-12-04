import Link from "next/link";
import CompanyLogo from "./CompanyLogo";
import type { HiringEmployer } from "../lib/companyBoard";

const BACK = [
  "border-slate-200 bg-white text-slate-900",
  "border-teal-200 bg-teal-50 text-teal-950",
  "border-teal-700 bg-teal-600 text-white",
];

export default function EmployerFlipGrid({ employers }: { employers: HiringEmployer[] }) {
  if (employers.length === 0) return null;
  return (
    <section className="mt-6" aria-label="Most relevant companies">
      <h2 className="text-base font-semibold text-slate-900">Most relevant companies</h2>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {employers.map((employer, index) => {
          const roleLabel = `${employer.roles} open ${employer.roles === 1 ? "role" : "roles"}`;
          return (
            <li key={employer.slug}>
              <Link
                href={`/companies/${employer.slug}`}
                aria-label={`${employer.name}, ${roleLabel}`}
                className="group block h-16 [perspective:800px]"
              >
                <span className="pointer-events-none relative block h-full w-full rounded-xl transition-transform duration-500 [transform-style:preserve-3d] group-hover:[transform:rotateY(180deg)] group-focus-visible:[transform:rotateY(180deg)] motion-reduce:transition-none motion-reduce:group-hover:[transform:none]">
                  <span className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white [backface-visibility:hidden]">
                    <CompanyLogo
                      name={employer.name}
                      logoUrl={employer.logo}
                      website={employer.website}
                      className="h-full w-full"
                      imageClassName="h-full w-full object-contain"
                      fallbackClassName="text-sm"
                    />
                  </span>
                  <span
                    className={`absolute inset-0 flex flex-col items-center justify-center rounded-xl border px-3 text-center [transform:rotateY(180deg)] [backface-visibility:hidden] ${BACK[index % BACK.length]}`}
                  >
                    <span className="text-base font-semibold tracking-tight">{employer.roles}</span>
                    <span className="text-[10px] font-medium leading-tight">{roleLabel.replace(/^\d+\s/, "")}</span>
                    <span className="mt-0.5 line-clamp-1 text-[10px] font-medium leading-tight opacity-80">{employer.name}</span>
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
