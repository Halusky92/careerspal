import Link from "next/link";

export default function EmailAlertBar({ href }: { href: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-indigo-950">Email alert</p>
        <p className="mt-0.5 text-xs text-indigo-800/80">New roles in the categories you pick. Tuesday and Friday.</p>
      </div>
      <Link
        href={href}
        className="inline-flex h-9 shrink-0 items-center rounded-full bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
      >
        Set alert
      </Link>
    </div>
  );
}
