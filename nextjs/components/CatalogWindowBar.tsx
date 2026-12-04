import Link from "next/link";

function formatCount(value: number) {
  return Math.max(0, Math.floor(value)).toLocaleString("en-US");
}

/** Live catalog window. Visible is what this visitor can open. Premium is the paid catalog. */
export default function CatalogWindowBar({
  visible,
  premium,
}: {
  visible: number | null;
  premium: number | null;
}) {
  if (visible == null || premium == null || !Number.isFinite(visible) || !Number.isFinite(premium) || premium < 1) {
    return null;
  }
  const seen = Math.max(0, Math.min(Math.floor(visible), Math.floor(premium)));
  const total = Math.floor(premium);
  const width = total > 0 ? Math.max(0, Math.min(100, (seen / total) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm text-slate-700">
          You see <span className="font-semibold tabular-nums text-slate-900">{formatCount(seen)}</span> of{" "}
          <span className="font-semibold tabular-nums text-slate-900">{formatCount(total)}</span> live jobs
        </p>
        {seen < total ? (
          <Link href="/upgrade" className="shrink-0 text-sm font-medium text-indigo-700 hover:text-indigo-900">
            See Premium
          </Link>
        ) : null}
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#ddd6f3]" aria-hidden="true">
        <div className="h-full rounded-full bg-[#c4b5fd]" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}
