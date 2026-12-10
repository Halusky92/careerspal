import Link from "next/link";
import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "../lib/boardAccess";

export default function BoardPremiumCard({
  access,
}: {
  access?: "guest" | "registered" | "paid" | null;
}) {
  if (access == null) return null;
  if (access === "paid") {
    return (
      <Link
        href="/alerts"
        className="mt-3 block rounded-xl border border-[#e7d7a8] bg-[#fbf8f2] p-3.5 shadow-[0_8px_20px_rgba(42,35,68,0.05)] hover:border-[#c6a15b]"
      >
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8a6a2f]">Premium</p>
        <p className="mt-2 text-sm font-semibold leading-5 text-slate-900">Your first 72 hours are open.</p>
        <p className="mt-1 text-xs leading-5 text-slate-600">Saved searches email after each search.</p>
      </Link>
    );
  }

  const monthly = formatPremiumUsd(BOARD_PREMIUM_PRICE);
  const yearly = formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE);

  return (
    <Link
      href="/upgrade"
      className="group mt-3 block rounded-xl bg-[#625A90] p-3.5 text-white shadow-[0_8px_18px_rgba(74,66,116,0.16)] ring-1 ring-white/15 transition hover:bg-[#6E66A0]"
    >
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#e4c56a]">Premium</p>
      <p className="mt-2 text-lg font-semibold leading-6 tracking-tight">Be first for 72 hours.</p>
      <p className="mt-3 text-sm font-semibold text-white">
        {monthly}
        <span className="font-normal text-white/55"> / month</span>
      </p>
      <p className="text-xs text-white/55">or {yearly} a year</p>
      <span className="mt-3 inline-flex h-9 w-full items-center justify-center rounded-md bg-teal-600 text-sm font-semibold text-white group-hover:bg-teal-500">
        See Premium
      </span>
    </Link>
  );
}
