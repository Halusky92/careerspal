import Link from "next/link";
import PublicBoardHeader from "./PublicBoardHeader";

export default function FamilyBoardHeader({
  title,
  line,
  detail = null,
  count,
  countAttribute,
  salaryCount = null,
  alertsHref,
  active,
  newThisWeek,
  companies,
}: {
  title: string;
  line: string;
  detail?: string | null;
  count: number;
  countAttribute:
    | "data-remote-role-count"
    | "data-profession-count"
    | "data-title-hub-count"
    | "data-us-market-count"
    | "data-seo-slice-count";
  salaryCount?: number | null;
  alertsHref: string;
  active: number;
  newThisWeek: number;
  companies: number;
}) {
  return (
    <section className="border-b border-white/10 bg-[#282241] text-white">
      <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/categories" className="inline-flex items-center gap-2 text-sm font-medium text-teal-100 hover:text-white">
            <span aria-hidden="true">←</span> Categories
          </Link>
          <Link
            href={alertsHref}
            className="inline-flex h-9 items-center rounded-md bg-teal-600 px-3 text-sm font-semibold text-white hover:bg-teal-500"
          >
            Email alerts
          </Link>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        <p
          className="mt-1 max-w-2xl text-sm leading-6 text-indigo-100/80"
          {...(countAttribute === "data-profession-count"
            ? { "data-profession-count": count }
            : countAttribute === "data-title-hub-count"
              ? { "data-title-hub-count": count }
              : countAttribute === "data-seo-slice-count"
                ? { "data-seo-slice-count": count }
                : countAttribute === "data-us-market-count"
                  ? { "data-us-market-count": count }
                  : { "data-remote-role-count": count })}
        >
          {line}
        </p>
        {detail ? (
          <p
            className="mt-1 max-w-2xl text-sm leading-6 text-indigo-100/80"
            {...(typeof salaryCount === "number" ? { "data-profession-salary": salaryCount } : {})}
          >
            {detail}
          </p>
        ) : null}
        <PublicBoardHeader
          variant="inline"
          className="mt-4"
          active={active}
          newThisWeek={newThisWeek}
          companies={companies}
        />
      </div>
    </section>
  );
}
