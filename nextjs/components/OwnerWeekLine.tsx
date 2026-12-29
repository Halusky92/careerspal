"use client";

import { useEffect, useState } from "react";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";

type Metric = {
  key: string;
  label: string;
  display: string;
  missing: boolean;
  detail: string;
};

type Row = {
  windowLabel: string;
  note: string;
  metrics: Metric[];
};

export default function OwnerWeekLine() {
  const { accessToken, profile, loading } = useSupabaseAuth();
  const [row, setRow] = useState<Row | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (loading || profile?.role !== "admin" || !accessToken) return;
    let cancel = false;
    authFetch("/api/admin/owner-week", {}, accessToken)
      .then(async (response) => {
        if (!response.ok) throw new Error("unavailable");
        return (await response.json()) as Row;
      })
      .then((data) => {
        if (!cancel) setRow(data);
      })
      .catch(() => {
        if (!cancel) setFailed(true);
      });
    return () => {
      cancel = true;
    };
  }, [accessToken, loading, profile?.role]);

  if (profile?.role !== "admin") return null;

  const placeholders = ["Visits", "Registrations", "Confirmed alerts", "Paying subscribers", "Churn", "MRR"].map((label) => ({
    key: label,
    label,
    display: "…",
    missing: true,
    detail: "",
  }));

  return (
    <section aria-label="Owner week">
      <div className="mb-3">
        <h1 className="text-2xl font-semibold tracking-tight text-[#F4F1FA]">Admin overview</h1>
        <p className="mt-1 text-sm text-[#BDB7CD]">{row?.windowLabel || (failed ? "This week could not be read." : "Reading this week…")}</p>
      </div>
      {failed ? (
        <p className="text-sm text-[#E2DFEB]">Missing. The weekly figures were not loaded.</p>
      ) : (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {(row?.metrics || placeholders).map((item) => (
            <div key={item.key} className="rounded-2xl border border-[#514A68] bg-[#3A3454] px-3 py-3">
              <dt className="flex items-center gap-1 text-[11px] font-medium text-[#BDB7CD]">
                <span>{item.label}</span>
                {item.detail ? (
                  <span className="group relative inline-flex">
                    <button
                      type="button"
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#6B6484] text-[10px] leading-none text-[#BDB7CD]"
                      aria-label={`${item.label} definition`}
                      title={item.detail}
                    >
                      i
                    </button>
                    <span className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 hidden w-56 -translate-x-1/2 rounded-lg border border-[#514A68] bg-[#2C2740] px-2 py-1.5 text-[11px] font-normal normal-case tracking-normal text-[#E2DFEB] shadow-lg group-hover:block group-focus-within:block">
                      {item.detail}
                    </span>
                  </span>
                ) : null}
              </dt>
              <dd className={`mt-1 text-2xl font-semibold tabular-nums ${item.missing && item.display !== "…" ? "text-[#BDB7CD]" : "text-white"}`}>
                {item.display}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {row ? (
        <details className="mt-3 rounded-2xl border border-[#514A68] bg-[#3A3454] px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium text-[#5EEAD4]">Metric definitions</summary>
          <ul className="mt-2 space-y-1 text-xs leading-5 text-[#BDB7CD]">
            {row.metrics.map((item) => (
              <li key={`${item.key}-detail`}>
                <span className="font-medium text-[#E2DFEB]">{item.label}.</span> {item.detail}
              </li>
            ))}
            <li>{row.note}</li>
          </ul>
        </details>
      ) : (
        <p className="mt-3 text-xs text-[#9A94AE]">Site measurement since 22 Dec 2026.</p>
      )}
    </section>
  );
}
