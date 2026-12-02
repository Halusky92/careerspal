import Link from "next/link";

type BoardAccess = "guest" | "registered" | "paid";

const PREMIUM_HREF: Record<Exclude<BoardAccess, "paid">, string> = {
  guest: "/auth?from=%2Fupgrade",
  registered: "/upgrade",
};

function formatCount(value: number) {
  const n = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  return n.toLocaleString("en-US");
}

function Stat({
  label,
  value,
  accent = false,
  divided = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
  divided?: boolean;
}) {
  return (
    <div
      className={[
        "min-w-0 px-2.5 py-3 sm:px-3.5",
        divided ? (accent ? "border-l border-indigo-100 bg-indigo-50/80" : "border-l border-slate-100") : "",
      ].join(" ")}
    >
      <dt
        className={[
          "truncate text-[10px] font-medium uppercase tracking-[0.12em] sm:tracking-[0.14em]",
          accent ? "text-indigo-500" : "text-slate-400",
        ].join(" ")}
      >
        {label}
      </dt>
      <dd
        className={[
          "mt-1 text-[1.35rem] font-semibold leading-none tabular-nums tracking-tight",
          accent ? "text-indigo-700" : "text-slate-900",
        ].join(" ")}
      >
        {value}
      </dd>
    </div>
  );
}

export default function BoardStatsStrip({
  active,
  companies,
  newThisWeek,
  access = "guest",
  onPremiumClick,
  className,
}: {
  active: number;
  companies: number;
  newThisWeek: number;
  access?: BoardAccess;
  onPremiumClick?: () => void;
  className?: string;
}) {
  const paid = access === "paid";
  return (
    <section aria-label="Live board" className={["overflow-hidden rounded-xl border border-slate-200 bg-white", className].filter(Boolean).join(" ")}>
      <dl className="grid grid-cols-3">
        <Stat label="Active jobs" value={formatCount(active)} />
        <Stat label="Companies" value={formatCount(companies)} divided />
        <Stat label="New this week" value={`+${formatCount(newThisWeek)}`} accent divided />
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-slate-100 px-3 py-2.5 sm:px-3.5">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold leading-snug text-slate-900">
            {paid ? "You're seeing new roles first" : "New roles are on Premium for 24 hours"}
          </p>
          <p className="mt-0.5 text-[12px] leading-snug text-slate-500">
            {paid ? (
              "A new role is on your board as soon as it is published. It joins the public board after 24 hours."
            ) : (
              <>
                Premium sees a new role for its first 24 hours. Then it is on the public board.{" "}
                <Link
                  href="/upgrade"
                  onClick={onPremiumClick}
                  className="font-medium text-indigo-700 underline decoration-indigo-200 underline-offset-2 hover:text-indigo-900"
                >
                  See Premium
                </Link>
              </>
            )}
          </p>
        </div>
        {paid ? null : (
          <Link
            href={PREMIUM_HREF[access]}
            onClick={onPremiumClick}
            className="inline-flex h-8 shrink-0 items-center rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700"
          >
            Get Premium
          </Link>
        )}
      </div>
    </section>
  );
}
