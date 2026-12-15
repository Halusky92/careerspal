"use client";

import Link from "next/link";

const deskLinks = [
  { href: "/dashboard/ops", label: "Ops console" },
  { href: "/dashboard/admin?tab=review", label: "Confirm jobs" },
  { href: "/dashboard/admin?tab=jobs", label: "All jobs" },
  { href: "/dashboard/admin?tab=people", label: "Inbox" },
  { href: "/dashboard/admin?tab=sourcing", label: "Pipeline" },
  { href: "/dashboard/admin?tab=more", label: "Traffic" },
  { href: "/dashboard/employer", label: "My listings" },
];

type AdminDeskBarProps = {
  pendingCount?: number;
  onAutoCheck?: () => void;
  autoCheckBusy?: boolean;
};

const AdminDeskBar = ({ pendingCount, onAutoCheck, autoCheckBusy }: AdminDeskBarProps) => {
  return (
    <div className="mb-6 rounded-xl border border-[#D5CDE3] bg-[#F1EEF7] px-4 py-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
        <div>
          <p className="text-sm font-medium text-[#231F33]">Admin desk</p>
          <p className="text-xs text-[#5F5A6B]">
            Confirm, pipeline, traffic, and your listings. {typeof pendingCount === "number" ? `${pendingCount} waiting.` : ""}
          </p>
        </div>
        <Link
          href="/dashboard/admin?tab=review"
          className="inline-flex h-9 items-center rounded-lg bg-[#0F766E] px-3 text-sm font-medium text-white"
        >
          Open desk
        </Link>
      </div>
      <div className="flex flex-wrap gap-2">
        {deskLinks.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="inline-flex h-8 items-center rounded-lg border border-[#D5CDE3] bg-[#F8F7FC] px-3 text-xs font-medium text-[#231F33] hover:border-[#0F766E]"
          >
            {item.label}
          </Link>
        ))}
        {onAutoCheck ? (
          <button
            type="button"
            onClick={onAutoCheck}
            disabled={autoCheckBusy}
            className="h-8 rounded-lg border border-[#D5CDE3] bg-[#F8F7FC] px-3 text-xs font-medium text-[#231F33] disabled:opacity-50"
          >
            {autoCheckBusy ? "Checking…" : "Auto-check queue"}
          </button>
        ) : null}
      </div>
    </div>
  );
};

export default AdminDeskBar;
