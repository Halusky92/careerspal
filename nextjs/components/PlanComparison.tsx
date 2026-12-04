"use client";

import Link from "next/link";
import { BOARD_PREMIUM_PRICE, formatPremiumUsd } from "../lib/boardAccess";
import { trackFunnel } from "../lib/funnelTrack";

type PlanId = "guest" | "account" | "premium";

const CARDS: {
  id: PlanId;
  title: string;
  price: string;
  note: string;
  lines: { ok: boolean; text: string }[];
}[] = [
  {
    id: "guest",
    title: "Free",
    price: "$0",
    note: "",
    lines: [
      { ok: true, text: "Public board" },
      { ok: true, text: "Search and filters" },
      { ok: true, text: "Apply on the company site" },
      { ok: false, text: "Saved search" },
      { ok: false, text: "Tuesday and Friday email" },
      { ok: false, text: "First 24 hours" },
    ],
  },
  {
    id: "account",
    title: "Free Account",
    price: "$0",
    note: "",
    lines: [
      { ok: true, text: "Public board" },
      { ok: true, text: "Search and filters" },
      { ok: true, text: "Apply on the company site" },
      { ok: true, text: "One saved search" },
      { ok: true, text: "Tuesday and Friday email" },
      { ok: false, text: "First 24 hours" },
    ],
  },
  {
    id: "premium",
    title: "Premium",
    price: "",
    note: "",
    lines: [
      { ok: true, text: "Public board" },
      { ok: true, text: "Search and filters" },
      { ok: true, text: "Apply on the company site" },
      { ok: true, text: "More than one saved search" },
      { ok: true, text: "Email after each search" },
      { ok: true, text: "First 24 hours" },
    ],
  },
];

export default function PlanComparison({
  current = "guest",
  onCreateAccount,
  memberName,
}: {
  current?: PlanId;
  onCreateAccount?: () => void;
  memberName?: string | null;
}) {
  if (current === "premium") {
    const greeting = (memberName || "").trim() || "Your Premium account";
    const owned = [
      { title: "First 24 hours", text: "New roles as soon as they are published." },
      { title: "Email after each search", text: "When a saved search matches." },
      { title: "More than one search", text: "Keep a separate search for each kind of role." },
    ];
    return (
      <section className="overflow-hidden rounded-xl bg-[#2A2344] text-white">
        <div className="border-b border-white/10 px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-indigo-200">Premium</p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight">{greeting}</h3>
          <p className="mt-1 text-sm text-indigo-100/80">Premium is active.</p>
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-3">
          {owned.map((item) => (
            <li key={item.title} className="border-t border-white/10 px-4 py-3.5 sm:border-l sm:border-t-0 first:sm:border-l-0">
              <p className="text-sm font-semibold text-white">{item.title}</p>
              <p className="mt-1 text-xs leading-5 text-indigo-100/80">{item.text}</p>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {CARDS.map((card) => {
        const premium = card.id === "premium";
        const yours = current !== "guest" && current === card.id;
        const body = (
          <>
            <div>
              <h3 className={`text-lg font-semibold ${premium ? "text-white" : "text-slate-950"}`}>{card.title}</h3>
              <p className={`text-xs font-semibold ${yours ? (premium ? "text-white" : "text-indigo-800") : "invisible"}`}>Your plan</p>
            </div>
            <ul className="mt-3 w-full space-y-2 text-base font-semibold leading-6">
              {card.lines.map((line) => (
                <li key={line.text} className="flex items-center justify-center gap-2">
                  <span
                    aria-hidden="true"
                    className={line.ok ? (premium ? "text-white" : "text-emerald-700") : premium ? "text-red-100" : "text-red-700"}
                  >
                    {line.ok ? "✓" : "×"}
                  </span>
                  <span className={premium ? "text-white" : "text-slate-950"}>{line.text}</span>
                </li>
              ))}
            </ul>
            <p className={`mt-4 text-3xl font-semibold tracking-tight ${premium ? "text-white" : "text-slate-950"}`}>
              {premium ? formatPremiumUsd(BOARD_PREMIUM_PRICE) : card.price}
              {!premium && card.note ? <span className="text-base font-medium text-slate-600">{card.note}</span> : null}
            </p>
            <div className="mt-4 h-10 w-full">
              {premium ? (
                <span className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-white text-sm font-medium text-[#2A2344]">
                  See Premium
                </span>
              ) : card.id === "account" && current === "guest" && onCreateAccount ? (
                <button type="button" onClick={onCreateAccount} className="h-10 w-full rounded-lg bg-indigo-500 text-sm font-medium text-white hover:bg-indigo-600">
                  Create account
                </button>
              ) : null}
            </div>
          </>
        );
        const shell = `grid h-full grid-rows-[auto_minmax(0,1fr)_auto_auto] rounded-xl border p-4 text-center ${premium ? "border-indigo-500 bg-indigo-500 text-white hover:bg-indigo-600" : "border-[#c8c2dc] bg-white"}`;
        if (premium) {
          return (
            <Link
              key={card.id}
              href="/upgrade"
              onClick={() => trackFunnel("premium_click", { from: "home_card" })}
              className={shell}
            >
              {body}
            </Link>
          );
        }
        return (
          <article key={card.id} className={shell}>
            {body}
          </article>
        );
      })}
    </div>
  );
}
