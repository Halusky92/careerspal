import Link from "next/link";
import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "../lib/boardAccess";

export default function BoardPremiumCard({
  access,
  earlyCount,
}: {
  access?: "guest" | "registered" | "paid" | null;
  earlyCount: number;
}) {
  if (access === "paid") {
    return (
      <Link
        href="/alerts"
        className="mt-3 block rounded-xl border border-[#e7d7a8] bg-[#fbf8f2] p-3.5 shadow-[0_8px_20px_rgba(42,35,68,0.05)] hover:border-[#c6a15b]"
      >
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8a6a2f]">Premium</p>
        <p className="mt-2 text-sm font-semibold leading-5 text-slate-900">Your first 24 hours are open.</p>
        <p className="mt-1 text-xs leading-5 text-slate-600">Saved searches email after each search.</p>
      </Link>
    );
  }

  const count = Number.isFinite(earlyCount) ? Math.max(0, Math.floor(earlyCount)) : 0;
  const monthly = formatPremiumUsd(BOARD_PREMIUM_PRICE);
  const yearly = formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE);

  return (
    <Link
      href="/upgrade"
      className="group mt-3 block rounded-xl bg-slate-950 p-3.5 text-white shadow-[0_12px_28px_rgba(15,23,42,0.18)] ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:ring-teal-400/40"
    >
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#e4c56a]">Premium</p>
      {count > 0 ? (
        <>
          <p className="mt-2 text-[1.65rem] font-semibold leading-none tracking-tight tabular-nums">{count.toLocaleString("en-US")}</p>
          <p className="mt-1 text-sm font-medium leading-5 text-slate-100">
            {count === 1 ? "role is in its first 24 hours" : "roles are in their first 24 hours"}
          </p>
        </>
      ) : (
        <p className="mt-2 text-lg font-semibold leading-6 tracking-tight">See a role in its first 24 hours.</p>
      )}
      <p className="mt-2 text-xs leading-5 text-slate-300">
        Ops and Systems roles before a free account can open them. An email after each search you save.
      </p>
      <p className="mt-3 text-sm font-semibold text-white">
        {monthly}
        <span className="font-normal text-slate-400"> / month</span>
      </p>
      <p className="text-xs text-slate-400">or {yearly} a year</p>
      <span className="mt-3 inline-flex h-9 w-full items-center justify-center rounded-md bg-teal-600 text-sm font-semibold text-white group-hover:bg-teal-500">
        See Premium
      </span>
    </Link>
  );
}
