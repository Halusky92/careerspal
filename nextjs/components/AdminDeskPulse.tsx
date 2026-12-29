"use client";

import { useState } from "react";
import type { SiteDayTraffic } from "../lib/siteTraffic";
import { authFetch } from "../lib/authFetch";

function weekday(date: string) {
  const day = new Date(`${date}T00:00:00.000Z`);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day.getUTCDay()] || date.slice(5);
}

function sparkPath(values: number[], width: number, height: number) {
  const max = Math.max(1, ...values);
  if (values.length === 0) return "";
  const step = values.length > 1 ? width / (values.length - 1) : width;
  return values
    .map((value, index) => {
      const x = index * step;
      const y = height - (value / max) * (height - 4) - 2;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export default function AdminDeskPulse({
  days,
  subscribers,
  loading,
  accessToken,
  variant = "terminal",
}: {
  days?: SiteDayTraffic[] | null;
  subscribers?: number | null;
  loading?: boolean;
  accessToken?: string | null;
  variant?: "terminal" | "admin";
}) {
  const points = days || [];
  const visitors = points.reduce((sum, day) => sum + day.visitors, 0);
  const applies = points.reduce((sum, day) => sum + day.applyClicks, 0);
  const views = points.reduce((sum, day) => sum + day.views, 0);
  const visitorPath = sparkPath(points.map((day) => day.visitors), 280, 64);
  const applyPath = sparkPath(points.map((day) => day.applyClicks), 280, 64);
  const viewsPath = sparkPath(points.map((day) => day.views), 280, 64);
  const [pipeBusy, setPipeBusy] = useState(false);
  const [hygieneBusy, setHygieneBusy] = useState(false);
  const [digestBusy, setDigestBusy] = useState(false);
  const [pipeLog, setPipeLog] = useState("");
  const admin = variant === "admin";

  const runCommand = async (label: string, path: string, body?: Record<string, unknown>) => {
    if (!accessToken || pipeBusy || hygieneBusy || digestBusy) return;
    if (path.includes("hygiene")) setHygieneBusy(true);
    else if (path.includes("alerts")) setDigestBusy(true);
    else setPipeBusy(true);
    setPipeLog(`> ${label}\nrunning…`);
    try {
      const response = await authFetch(
        path,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body || {}),
        },
        accessToken,
      );
      const data = await response.json();
      const text = JSON.stringify(data.summary || data, null, 2);
      setPipeLog(`> ${label}\nexit ${response.status}\n${text.slice(0, 4000)}`);
    } catch (error) {
      setPipeLog(`> ${label}\n${error instanceof Error ? error.message : "failed"}`);
    } finally {
      setPipeBusy(false);
      setHygieneBusy(false);
      setDigestBusy(false);
    }
  };

  const actions = (
    <>
      <button
        type="button"
        onClick={() =>
          void runCommand("pipeline --next", "/api/admin/sourcing/pipeline/greenhouse", { maxSources: 1 })
        }
        disabled={pipeBusy || hygieneBusy || digestBusy || !accessToken}
        className={
          admin
            ? "flex h-11 w-full items-center justify-center rounded-xl bg-[#0F766E] px-4 text-sm font-medium text-white hover:bg-[#0D9488] disabled:opacity-50"
            : "h-10 px-4 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-mono font-semibold hover:bg-emerald-400 disabled:opacity-50"
        }
      >
        {pipeBusy ? (admin ? "Running pipeline…" : "pipeline…") : admin ? "Run pipeline" : "$ run pipeline"}
      </button>
      <button
        type="button"
        onClick={() => void runCommand("sweep --dead", "/api/admin/hygiene")}
        disabled={pipeBusy || hygieneBusy || digestBusy || !accessToken}
        className={
          admin
            ? "flex h-11 w-full items-center justify-center rounded-xl border border-[#6B6484] bg-[#322C4A] px-4 text-sm font-medium text-[#F4F1FA] hover:border-[#0D9488] disabled:opacity-50"
            : "h-10 px-4 rounded-lg border border-zinc-600 text-zinc-100 text-xs font-mono font-semibold hover:border-emerald-400 hover:text-emerald-300 disabled:opacity-50"
        }
      >
        {hygieneBusy ? (admin ? "Sweeping…" : "sweep…") : admin ? "Sweep dead" : "$ sweep dead"}
      </button>
      <button
        type="button"
        onClick={() => void runCommand("digest --trial", "/api/admin/alerts/send")}
        disabled={pipeBusy || hygieneBusy || digestBusy || !accessToken}
        className={
          admin
            ? "flex h-11 w-full items-center justify-center rounded-xl border border-[#6B6484] bg-[#322C4A] px-4 text-sm font-medium text-[#F4F1FA] hover:border-[#0D9488] disabled:opacity-50"
            : "h-10 px-4 rounded-lg border border-zinc-600 text-zinc-100 text-xs font-mono font-semibold hover:border-emerald-400 hover:text-emerald-300 disabled:opacity-50"
        }
      >
        {digestBusy ? (admin ? "Sending digest…" : "digest…") : admin ? "Send digest" : "$ send digest"}
      </button>
    </>
  );

  if (admin) {
    return (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(16rem,0.8fr)]">
        <section className="rounded-2xl border border-[#514A68] bg-[#3A3454] p-4 sm:p-5">
          <h2 className="text-base font-semibold text-white">Traffic · alerts · pipeline</h2>
          <p className="mt-1 text-xs text-[#BDB7CD]">
            Pipeline: next ATS board. Sweep: close dead apply links. Digest: live roles to alert opt-ins, candidates, and you – not to employers who never subscribed.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#514A68] bg-[#322C4A] px-3 py-3">
              <div className="text-[11px] text-[#BDB7CD]">People / 7d</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-white">{loading ? "—" : visitors}</div>
            </div>
            <div className="rounded-xl border border-[#514A68] bg-[#322C4A] px-3 py-3">
              <div className="text-[11px] text-[#BDB7CD]">Apply / 7d</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-white">{loading ? "—" : applies}</div>
            </div>
            <div className="rounded-xl border border-[#514A68] bg-[#322C4A] px-3 py-3">
              <div className="text-[11px] text-[#BDB7CD]">Views / 7d</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-white">{loading ? "—" : views}</div>
            </div>
            <div className="rounded-xl border border-[#0F766E] bg-[#0F766E] px-3 py-3">
              <div className="text-[11px] text-teal-50">Alert people</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-white">
                {loading || subscribers == null ? "—" : subscribers}
              </div>
            </div>
          </div>
          {loading ? (
            <p className="mt-4 text-sm text-[#BDB7CD]">Loading week…</p>
          ) : points.length === 0 ? (
            <p className="mt-4 text-sm text-[#BDB7CD]">No hits this week.</p>
          ) : (
            <div className="mt-4 rounded-xl border border-[#514A68] bg-[#322C4A] p-3">
              <svg viewBox="0 0 280 64" className="h-24 w-full" preserveAspectRatio="none" aria-hidden>
                <path d={viewsPath} fill="none" stroke="#5EEAD4" strokeWidth="2" />
                <path d={visitorPath} fill="none" stroke="#C4B5FD" strokeWidth="2" />
                <path d={applyPath} fill="none" stroke="#A78BFA" strokeWidth="2" />
              </svg>
              <div className="mt-2 grid grid-cols-7 gap-1">
                {points.map((day) => (
                  <div key={day.date} className="min-w-0 text-center">
                    <p className="text-[10px] text-[#BDB7CD]">{weekday(day.date)}</p>
                    <p className="text-[10px] tabular-nums text-[#E2DFEB]">{day.visitors}</p>
                    <p className="text-[10px] tabular-nums text-[#C4B5FD]">{day.applyClicks}</p>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[10px] text-[#9A94AE]">lavender people · purple apply · teal views · UTC</p>
            </div>
          )}
        </section>
        <section className="rounded-2xl border border-[#514A68] bg-[#3A3454] p-4 sm:p-5">
          <h2 className="text-base font-semibold text-white">Pipeline actions</h2>
          <div className="mt-4 flex flex-col gap-3">
            {actions}
            <p className="text-xs text-[#BDB7CD]">Pipeline: next ATS board.</p>
            <p className="text-xs text-[#BDB7CD]">Sweep: close dead apply links.</p>
            <p className="text-xs text-[#BDB7CD]">
              Digest: live roles to alert opt-ins, candidates, and you – not to employers who never subscribed.
            </p>
          </div>
          {pipeLog ? (
            <pre className="mt-3 max-h-48 overflow-auto rounded-xl border border-[#514A68] bg-[#2C2740] p-3 text-[11px] leading-relaxed text-[#E2DFEB] whitespace-pre-wrap">
              {pipeLog}
            </pre>
          ) : null}
        </section>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5 text-zinc-100 shadow-lg">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-emerald-400">desk://pulse</p>
          <h2 className="mt-1 text-base font-semibold text-white">Traffic · alerts · pipeline</h2>
        </div>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
      <p className="mt-1 text-[11px] font-mono text-zinc-500">
        Pipeline: next ATS board. Sweep: close dead apply links. Digest: live roles to alert opt-ins, candidates, and you — not to employers who never subscribed.
      </p>

      <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-2">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-3">
          <div className="font-mono text-[10px] uppercase tracking-wide text-zinc-500">People / 7d</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-white">{loading ? "—" : visitors}</div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-3">
          <div className="font-mono text-[10px] uppercase tracking-wide text-indigo-300">Apply / 7d</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-indigo-300">{loading ? "—" : applies}</div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-3">
          <div className="font-mono text-[10px] uppercase tracking-wide text-zinc-500">Views / 7d</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-white">{loading ? "—" : views}</div>
        </div>
        <div className="rounded-xl border border-emerald-900/60 bg-emerald-950/40 px-3 py-3">
          <div className="font-mono text-[10px] uppercase tracking-wide text-emerald-400">Alert people</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-300">
            {loading || subscribers == null ? "—" : subscribers}
          </div>
        </div>
      </div>

      {loading ? (
        <p className="mt-4 font-mono text-sm text-zinc-500">loading week…</p>
      ) : points.length === 0 ? (
        <p className="mt-4 font-mono text-sm text-zinc-500">no hits this week</p>
      ) : (
        <div className="mt-4 rounded-xl border border-zinc-800 bg-black/40 p-3">
          <svg viewBox="0 0 280 64" className="h-20 w-full" preserveAspectRatio="none" aria-hidden>
            <path d={visitorPath} fill="none" stroke="#a1a1aa" strokeWidth="2" />
            <path d={applyPath} fill="none" stroke="#6366f1" strokeWidth="2" />
          </svg>
          <div className="mt-2 grid grid-cols-7 gap-1">
            {points.map((day) => (
              <div key={day.date} className="min-w-0 text-center">
                <p className="font-mono text-[10px] text-zinc-400">{weekday(day.date)}</p>
                <p className="font-mono text-[10px] tabular-nums text-zinc-200">{day.visitors}</p>
                <p className="font-mono text-[10px] tabular-nums text-indigo-400">{day.applyClicks}</p>
              </div>
            ))}
          </div>
          <p className="mt-2 font-mono text-[10px] text-zinc-500">grey people · indigo apply · UTC</p>
        </div>
      )}

      {pipeLog ? (
        <pre className="mt-3 max-h-48 overflow-auto rounded-xl border border-emerald-900/50 bg-black p-3 font-mono text-[11px] leading-relaxed text-emerald-300 whitespace-pre-wrap">
          {pipeLog}
        </pre>
      ) : null}
    </section>
  );
}
