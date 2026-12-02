import Link from "next/link";

type AlertAudience = "guest" | "account" | "premium";

export default function EmailAlertBar({
  href,
  audience,
  variant = "compact",
}: {
  href: string;
  audience: AlertAudience;
  /** Jobs board only. Homepage and companies keep the compact bar. */
  variant?: "compact" | "board";
}) {
  const line =
    audience === "premium"
      ? "A new match goes to your email right away."
      : "Tuesday and Friday, after a role is public.";
  if (variant === "board") {
    return (
      <div className="flex h-full flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="min-w-0">
          <p className="text-base font-semibold text-indigo-950">Email alert</p>
          <p className="mt-1 text-sm leading-snug text-indigo-800/80">{line}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {audience === "account" ? (
            <Link
              href="/upgrade"
              className="inline-flex h-10 items-center rounded-full border border-indigo-300 bg-white px-4 text-sm font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              Instant email
            </Link>
          ) : null}
          <Link
            href={href}
            className="inline-flex h-10 items-center rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Set alert
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-indigo-950">Email alert</p>
        <p className="mt-0.5 text-xs text-indigo-800/80">{line}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {audience === "account" ? (
          <Link
            href="/upgrade"
            className="inline-flex h-9 items-center rounded-full border border-indigo-300 bg-white px-3.5 text-sm font-semibold text-indigo-800 hover:bg-indigo-100"
          >
            Instant email
          </Link>
        ) : null}
        <Link
          href={href}
          className="inline-flex h-9 items-center rounded-full bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Set alert
        </Link>
      </div>
    </div>
  );
}
