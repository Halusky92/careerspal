"use client";

import Link from "next/link";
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
      <section className="overflow-hidden rounded-lg bg-[#2A2344] text-white">
        <div className="border-b border-white/10 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-indigo-200">Premium</p>
          <h3 className="mt-0.5 text-sm font-semibold tracking-tight">{greeting}</h3>
          <p className="text-xs text-indigo-100/80">Premium is active.</p>
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-3">
          {owned.map((item) => (
            <li key={item.title} className="border-t border-white/10 px-3 py-2.5 sm:border-l sm:border-t-0 first:sm:border-l-0">
              <p className="text-xs font-semibold text-white">{item.title}</p>
              <p className="mt-0.5 text-[11px] leading-4 text-indigo-100/75">{item.text}</p>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {CARDS.map((card) => {
        const premium = card.id === "premium";
        const yours = current !== "guest" && current === card.id;
        const body = (
          <>
            <h3 className="text-sm font-semibold">{card.title}</h3>
            {yours ? <p className={`text-[10px] font-medium ${premium ? "text-indigo-100" : "text-indigo-700"}`}>Your plan</p> : null}
            <ul className="mt-2 flex-1 space-y-1 text-[11px] leading-4">
              {card.lines.map((line) => (
                <li key={line.text} className="flex gap-1.5">
                  <span
                    aria-hidden="true"
                    className={line.ok ? (premium ? "text-white" : "text-emerald-600") : premium ? "text-red-200" : "text-red-600"}
                  >
                    {line.ok ? "✓" : "×"}
                  </span>
                  <span className={premium ? "text-indigo-50" : "text-slate-600"}>{line.text}</span>
                </li>
              ))}
            </ul>
            {premium ? (
              <span className="mt-3 text-xs font-semibold text-indigo-100">See Premium</span>
            ) : (
              <p className="mt-3 text-lg font-semibold tracking-tight">
                {card.price}
                {card.note ? <span className="text-xs font-medium text-slate-500">{card.note}</span> : null}
              </p>
            )}
            {card.id === "account" && current === "guest" && onCreateAccount ? (
              <button type="button" onClick={onCreateAccount} className="mt-2 h-7 w-full rounded-md bg-indigo-600 text-xs font-medium text-white hover:bg-indigo-700">
                Create account
              </button>
            ) : null}
          </>
        );
        const shell = `flex h-full flex-col rounded-lg border p-3 ${premium ? "border-indigo-500 bg-indigo-500 text-white hover:bg-indigo-400" : "border-[#c8c2dc] bg-white"}`;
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
