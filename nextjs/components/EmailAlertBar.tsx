import Link from "next/link";

export type AlertAudience = "guest" | "account" | "premium";

export function emailAlertCadence(audience: AlertAudience) {
  if (audience === "premium") return null;
  return "Tuesday and Friday, after a role is public.";
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-indigo-700" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="M4 7.5 12 13l8-5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function InlineEmailAlert({ href }: { href: string }) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <p className="flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-indigo-950">
        <MailIcon />
        Email alert
      </p>
      <Link
        href={href}
        className="inline-flex h-8 items-center rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700"
      >
        Set alert
      </Link>
    </div>
  );
}

export default function EmailAlertBar({
  href,
  audience,
  layout = "banner",
}: {
  href: string;
  audience: AlertAudience;
  layout?: "banner" | "inline";
}) {
  if (layout === "inline") return <InlineEmailAlert href={href} />;
  const line = emailAlertCadence(audience);
  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-indigo-950">
            <MailIcon />
            Email alert
          </p>
          {line ? <p className="mt-0.5 text-xs text-indigo-800/80">{line}</p> : null}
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
    </div>
  );
}
