import Link from "next/link";
import CompanyLogo from "./CompanyLogo";
import type { HiringEmployer } from "../lib/companyBoard";

const BACK = [
  "bg-[#fffdf8] text-[#2A2344]",
  "bg-[#E4E1EE] text-[#2A2344]",
  "bg-[#2A2344] text-white",
];

export default function EmployerFlipGrid({ employers }: { employers: HiringEmployer[] }) {
  if (employers.length === 0) return null;
  return (
    <section className="mt-6" aria-label="Most relevant companies">
      <h2 className="text-base font-semibold text-slate-900">Most relevant companies</h2>
      <ul className="mt-3 grid grid-cols-2 border-l border-t border-[#c8c2dc] bg-[#fffdf8] sm:grid-cols-3 lg:grid-cols-6">
        {employers.map((employer, index) => {
          const roleLabel = `${employer.roles} open ${employer.roles === 1 ? "role" : "roles"}`;
          return (
            <li key={employer.slug} className="border-b border-r border-[#c8c2dc]">
              <Link
                href={`/companies/${employer.slug}`}
                aria-label={`${employer.name}, ${roleLabel}`}
                className="group block aspect-[3/2] [perspective:800px]"
              >
                <span className="pointer-events-none relative block h-full w-full transition-transform duration-500 [transform-style:preserve-3d] group-hover:[transform:rotateY(180deg)] group-focus-visible:[transform:rotateY(180deg)] motion-reduce:transition-none motion-reduce:group-hover:[transform:none]">
                  <span className="absolute inset-0 flex items-center justify-center overflow-hidden bg-[#fffdf8] [backface-visibility:hidden]">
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
                    className={`absolute inset-0 flex flex-col items-center justify-center px-2 text-center [transform:rotateY(180deg)] [backface-visibility:hidden] ${BACK[index % BACK.length]}`}
                  >
                    <span className="text-lg font-semibold tracking-tight">{employer.roles}</span>
                    <span className="text-[11px] font-medium leading-tight">{roleLabel.replace(/^\d+\s/, "")}</span>
                    <span className="mt-0.5 line-clamp-1 text-[11px] font-medium leading-tight opacity-80">{employer.name}</span>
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
