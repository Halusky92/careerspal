import Link from "next/link";
import { HERO_COMPANY_FACES } from "../lib/heroCompanies";
import { heroCompanyLine } from "../lib/heroProof";

function HeroFaces() {
  return (
    <ul className="flex items-center" aria-label="Companies hiring on the board">
      {HERO_COMPANY_FACES.map((face, index) => (
        <li
          key={face.slug}
          className="cp-hero-face is-in relative h-8 w-8 overflow-hidden rounded-full border-2 border-[#fffdf8] bg-[#fffdf8] shadow-[0_4px_12px_rgba(8,6,18,0.35)]"
          style={{ zIndex: HERO_COMPANY_FACES.length - index, marginLeft: index === 0 ? 0 : -8, animationDelay: `${index * 90}ms` }}
        >
          <Link href={`/companies/${face.slug}`} aria-label={face.name} className="block h-full w-full">
            <img src={face.logo} alt="" className="h-full w-full object-contain" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The homepage company sticker: six pinned logo files and a company line. */
export default function HeroCompanyProof({
  companies = 0,
  line,
  className = "",
}: {
  companies?: number;
  line?: string;
  className?: string;
}) {
  const companyLine = line ?? heroCompanyLine(companies);
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`.trim()}>
      <HeroFaces />
      {companyLine ? <p className="text-sm font-medium text-white/90">{companyLine}</p> : null}
    </div>
  );
}
