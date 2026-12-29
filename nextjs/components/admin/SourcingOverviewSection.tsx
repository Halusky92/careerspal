"use client";

import { useEffect, useState } from "react";
import { useSupabaseAuth } from "../Providers";
import { authFetch } from "../../lib/authFetch";

type WindowCounts = { sources: number; companies: number; published: number | null; closed: number | null };
type Overview = {
  windows: { today: WindowCounts; days7: WindowCounts; days30: WindowCounts } | null;
  discoveredBoards: number | null;
  pendingReview: number | null;
  autoApproved: number | null;
  approvals?: Array<{ at: string; identifier: string | null; title: string }>;
  publishedJobs: number | null;
  tavily: { used: number | null; cap: number };
  runs: Array<{ createdAt: string; trigger: string | null; error: string | null }>;
};

function cell(value: number | null | undefined) {
  return value == null ? "—" : String(value);
}

export default function SourcingOverviewSection() {
  const { accessToken } = useSupabaseAuth();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!accessToken) return;
    let cancel = false;
    authFetch("/api/admin/sourcing/overview", {}, accessToken)
      .then(async (response) => {
        if (!response.ok) throw new Error("unavailable");
        return response.json() as Promise<Overview>;
      })
      .then((data) => {
        if (!cancel) setOverview(data);
      })
      .catch(() => {
        if (!cancel) setError("Sourcing overview is unavailable.");
      });
    return () => {
      cancel = true;
    };
  }, [accessToken]);

  const windows = overview?.windows;

  return (
    <section className="rounded-xl border border-[#514A68] bg-[#3A3454] p-4">
      <p className="text-sm font-medium text-[#F4F1FA]">Sourcing overview</p>
      <p className="mt-0.5 text-xs text-[#BDB7CD]">UTC. A dash means the history was not recorded.</p>
      {error ? <p className="mt-3 text-sm text-rose-300">{error}</p> : null}
      {!overview && !error ? <p className="mt-3 text-sm text-[#BDB7CD]">Loading…</p> : null}
      {overview ? (
        <div className="mt-3 space-y-3 text-sm">
          {windows ? (
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["Today", windows.today],
                  ["7 days", windows.days7],
                  ["30 days", windows.days30],
                ] as Array<[string, WindowCounts]>
              ).map(([label, item]) => (
                <div key={label} className="rounded-lg bg-[#322C4A] px-3 py-2">
                  <div className="text-xs text-[#9A94AE]">{label}</div>
                  <div className="mt-1 text-[#E2DFEB]">{cell(item.companies)} companies</div>
                  <div className="text-[#E2DFEB]">{cell(item.sources)} ATS sources</div>
                  <div className="text-[#E2DFEB]">{cell(item.published)} published</div>
                  <div className="text-[#E2DFEB]">{cell(item.closed)} closed</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[#BDB7CD]">Period counts are unavailable.</p>
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div><div className="text-xs text-[#9A94AE]">Boards seen</div><div className="font-medium text-[#F4F1FA]">{cell(overview.discoveredBoards)}</div></div>
            <div><div className="text-xs text-[#9A94AE]">Waiting review</div><div className="font-medium text-[#F4F1FA]">{cell(overview.pendingReview)}</div></div>
            <div><div className="text-xs text-[#9A94AE]">Auto-approved</div><div className="font-medium text-[#F4F1FA]">{cell(overview.autoApproved)}</div></div>
            <div><div className="text-xs text-[#9A94AE]">Live jobs</div><div className="font-medium text-[#F4F1FA]">{cell(overview.publishedJobs)}</div></div>
          </div>
          {(overview.approvals || []).length > 0 ? (
            <div>
              <div className="text-xs text-[#9A94AE]">Auto-approved sources</div>
              {overview.approvals?.map((item) => (
                <p key={`${item.at}-${item.identifier}`} className="text-[#E2DFEB]">
                  {item.at.slice(0, 16).replace("T", " ")} UTC · {item.identifier || "source"} · {item.title}
                </p>
              ))}
            </div>
          ) : null}
          <p className="text-[#E2DFEB]">Tavily {cell(overview.tavily.used)} / {overview.tavily.cap} this month</p>
          <div>
            <div className="text-xs text-[#9A94AE]">Recent runs</div>
            {overview.runs.length === 0 ? <p className="text-[#BDB7CD]">No pipeline runs recorded.</p> : null}
            {overview.runs.map((run) => (
              <p key={run.createdAt} className="text-[#E2DFEB]">
                {new Date(run.createdAt).toISOString().slice(0, 16).replace("T", " ")} UTC · {run.trigger || "run"}
                {run.error ? ` · ${run.error}` : ""}
              </p>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
