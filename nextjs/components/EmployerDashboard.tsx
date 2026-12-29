"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Job } from "../types";
import { createJobSlug } from "../lib/jobs";
import { formatJobSalary } from "../lib/formatSalary";
import { formatShortPostedDate } from "../lib/formatPosted";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import { primaryPress, quietPress } from "../lib/sitePress";
import StartPackMeter from "./StartPackMeter";
import type { StartPackStatus } from "../lib/founding";
import type { PublicPerson } from "../lib/publicPerson";
import Link from "next/link";
import { EMPLOYER_PLAN_DAYS } from "../lib/employerPlans";
import { applyClickRate, formatApplyClickRate, type DailyTraffic } from "../lib/jobListingStats";
import JobViewCount from "./JobViewCount";
import ListingPlanBadge from "./ListingPlanBadge";
import { companyPackKey, countCompanyPackUsage } from "../lib/listingPlan";
import EmployerListingStats, { type ListingStatsPayload } from "./EmployerListingStats";
import AdminDeskBar from "./AdminDeskBar";
import AdminDeskPulse from "./AdminDeskPulse";
import type { SiteDayTraffic } from "../lib/siteTraffic";
import { trackPublicEvent } from "../lib/publicEvents";

type TrafficSource = { source: string; label?: string; views: number; applyClicks: number };

interface EmployerDashboardProps {
  onUpgrade: () => void;
  onPostJob: () => void;
}

type FoundingStatus = StartPackStatus;

type ClaimHit = {
  id: string;
  name: string;
  slug?: string | null;
  claimed?: boolean;
  owned?: boolean;
};

const statusLabel = (status?: string) => {
  switch (status) {
    case "published":
      return "Active";
    case "pending_review":
      return "In review";
    case "paused":
      return "Paused";
    case "closed":
      return "Closed";
    case "archived":
      return "Archived";
    case "draft":
      return "Draft";
    default:
      return status || "Draft";
  }
};

const statusTone = (status?: string) => {
  switch (status) {
    case "published":
      return "text-emerald-700 bg-emerald-50";
    case "pending_review":
      return "text-indigo-700 bg-indigo-50";
    case "paused":
      return "text-amber-700 bg-amber-50";
    default:
      return "text-slate-600 bg-slate-100";
  }
};

function EmployerWindowNote({ job }: { job: Job }) {
  if (job.origin && job.origin !== "employer") return null;
  const raw = job.publishedAt ? Date.parse(job.publishedAt) : job.timestamp && job.timestamp > 0 ? (job.timestamp < 1e12 ? job.timestamp * 1000 : job.timestamp) : NaN;
  const ended = job.status === "archived" || job.postedAt === "Expired";
  if (!Number.isFinite(raw)) {
    return ended ? <p className="mt-1 text-xs text-slate-500">Off the board. Renew puts it back for another 30 days.</p> : null;
  }
  const left = Math.ceil((raw + EMPLOYER_PLAN_DAYS * 24 * 60 * 60 * 1000 - Date.now()) / (24 * 60 * 60 * 1000));
  if (job.status === "published" && left > 0 && left <= 7) {
    return (
      <p className="mt-1 text-xs text-slate-500">
        Leaves the board in {left} {left === 1 ? "day" : "days"}. After that it waits here and Renew puts it back.
      </p>
    );
  }
  if (ended) {
    return <p className="mt-1 text-xs text-slate-500">Off the board after 30 days. Renew puts it back for another 30 days.</p>;
  }
  return null;
}

function listingDaysLeft(job: Job): number | null {
  if (job.origin && job.origin !== "employer") return null;
  const raw = job.publishedAt
    ? Date.parse(job.publishedAt)
    : job.timestamp && job.timestamp > 0
      ? job.timestamp < 1e12
        ? job.timestamp * 1000
        : job.timestamp
      : NaN;
  if (!Number.isFinite(raw)) return null;
  return Math.ceil((raw + EMPLOYER_PLAN_DAYS * 24 * 60 * 60 * 1000 - Date.now()) / (24 * 60 * 60 * 1000));
}

function VisitChart({ days }: { days: DailyTraffic[] }) {
  const quiet = days.length === 0 || days.every((day) => day.views === 0 && day.applyClicks === 0);
  if (quiet) return <p className="text-sm text-slate-500">No visits in the last 7 days.</p>;
  const width = 560;
  const height = 112;
  const max = Math.max(1, ...days.map((day) => day.views));
  const step = width / Math.max(1, days.length - 1);
  const points = days.map((day, index) => {
    const x = index * step;
    const y = height - 8 - (day.views / max) * (height - 16);
    return `${x},${y}`;
  });
  const line = `M${points.join(" L")}`;
  const area = `${line} L${width},${height} L0,${height} Z`;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-28 w-full" role="img" aria-label="Visits over the last 7 days">
      <path d={area} fill="#e0e7ff" />
      <path d={line} fill="none" stroke="#4f46e5" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

const postedDate = (job: Job) => {
  if (job.timestamp) {
    const label = formatShortPostedDate(job.timestamp);
    if (label) return label;
  }
  return job.postedAt || "—";
};

const EmployerDashboard: React.FC<EmployerDashboardProps> = ({ onPostJob }) => {
  const { accessToken, profile } = useSupabaseAuth();
  const isAdmin = profile?.role === "admin";
  const [myJobs, setMyJobs] = useState<Job[]>([]);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [stats, setStats] = useState({ jobs: 0, views: 0, matches: 0, applyClicks: 0, sources: [] as TrafficSource[] });
  const [founding, setFounding] = useState<FoundingStatus | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [messageTone, setMessageTone] = useState<"ok" | "error">("ok");
  const [showOlderJobs, setShowOlderJobs] = useState(false);
  const [claimQuery, setClaimQuery] = useState("");
  const [claimHits, setClaimHits] = useState<ClaimHit[]>([]);
  const [shortlist, setShortlist] = useState<{ id: string; jobId: string; jobTitle: string; person: PublicPerson | null }[]>([]);
  const [openJobId, setOpenJobId] = useState<string | null>(null);
  const [listingStats, setListingStats] = useState<Record<string, ListingStatsPayload>>({});
  const [statsLoadingId, setStatsLoadingId] = useState<string | null>(null);
  const [deskDays, setDeskDays] = useState<SiteDayTraffic[] | null>(null);
  const [deskSubscribers, setDeskSubscribers] = useState<number | null>(null);
  const [deskLoading, setDeskLoading] = useState(false);
  const [days, setDays] = useState<DailyTraffic[]>([]);
  const [tab, setTab] = useState<"overview" | "jobs" | "company" | "billing">("overview");

  const reload = useCallback(async () => {
    if (!accessToken) return;
    const [jobsRes, statsRes, foundingRes, shortRes] = await Promise.all([
      authFetch("/api/employer/jobs", {}, accessToken),
      authFetch("/api/employer/stats", {}, accessToken),
      authFetch("/api/employer/founding", {}, accessToken),
      authFetch("/api/people/shortlist", {}, accessToken),
    ]);
    if (jobsRes.ok) {
      const data = (await jobsRes.json()) as { jobs?: Job[]; summary?: Record<string, number> };
      setMyJobs(data.jobs || []);
      setSummary(data.summary || {});
    }
    if (statsRes.ok) {
      const data = (await statsRes.json()) as {
        jobs?: number;
        views?: number;
        matches?: number;
        applyClicks?: number;
        sources?: TrafficSource[];
        days?: DailyTraffic[];
      };
      setStats({
        jobs: data.jobs || 0,
        views: data.views || 0,
        matches: data.matches || 0,
        applyClicks: data.applyClicks ?? data.matches ?? 0,
        sources: data.sources || [],
      });
      setDays(Array.isArray(data.days) ? data.days : []);
    }
    if (foundingRes.ok) {
      setFounding((await foundingRes.json()) as FoundingStatus);
    }
    if (shortRes.ok) {
      const data = (await shortRes.json()) as {
        items?: { id: string; jobId: string; jobTitle: string; person: PublicPerson | null }[];
      };
      setShortlist(data.items || []);
    }
  }, [accessToken]);

  useEffect(() => {
    reload().catch(() => undefined);
  }, [reload]);

  useEffect(() => {
    if (!isAdmin || !accessToken) return;
    let cancelled = false;
    setDeskLoading(true);
    authFetch("/api/admin/analytics", {}, accessToken)
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { weekDays?: SiteDayTraffic[]; subscribers?: number };
        if (cancelled) return;
        setDeskDays(data.weekDays || []);
        setDeskSubscribers(typeof data.subscribers === "number" ? data.subscribers : null);
      })
      .finally(() => {
        if (!cancelled) setDeskLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, accessToken]);

  useEffect(() => {
    if (!accessToken || !openJobId || listingStats[openJobId]) return;
    let cancelled = false;
    setStatsLoadingId(openJobId);
    authFetch(`/api/employer/jobs/${openJobId}/stats`, {}, accessToken)
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as ListingStatsPayload;
        if (!cancelled) setListingStats((prev) => ({ ...prev, [openJobId]: data }));
      })
      .finally(() => {
        if (!cancelled) setStatsLoadingId(null);
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, openJobId, listingStats]);

  useEffect(() => {
    const q = claimQuery.trim();
    if (!accessToken || q.length < 2) {
      setClaimHits([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const res = await authFetch(`/api/employer/company/search?q=${encodeURIComponent(q)}`, {}, accessToken);
      if (!res.ok) return;
      const data = (await res.json()) as { companies?: ClaimHit[] };
      setClaimHits(data.companies || []);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [accessToken, claimQuery]);

  const activeCount = useMemo(
    () => myJobs.filter((job) => job.status === "published").length,
    [myJobs],
  );
  const newestJobs = myJobs.slice(0, 5);
  const olderJobs = myJobs.slice(5);
  const packUsedByCompany = useMemo(() => {
    const used = countCompanyPackUsage(myJobs);
    const fromApi = founding?.usedJobs || 0;
    if (!fromApi) return used;
    const keys = new Set([...used.keys(), ...myJobs.map((job) => companyPackKey(job))]);
    for (const key of keys) used.set(key, Math.max(used.get(key) || 0, fromApi));
    return used;
  }, [myJobs, founding]);

  const openCheckout = async (job: Job, purpose?: string) => {
    const pay = await authFetch(
      "/api/stripe/checkout",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id, purpose }),
      },
      accessToken,
    );
    const payJson = (await pay.json()) as { url?: string; error?: string };
    if (!pay.ok || !payJson.url) {
      setMessageTone("error");
      setMessage(payJson.error || "Could not open checkout.");
      return;
    }
    trackPublicEvent("checkout_started", "listing");
    window.location.href = payJson.url;
  };

  const runAction = async (job: Job, action: "pause" | "close" | "republish" | "archive" | "delete" | "publish") => {
    if (!accessToken) return;
    if (action === "delete" && !window.confirm("Remove this listing? This cannot be undone.")) return;
    setBusyId(job.id);
    setMessage(null);
    try {
      if (action === "delete") {
        const res = await authFetch(`/api/employer/jobs/${job.id}`, { method: "DELETE" }, accessToken);
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setMessageTone("error");
          setMessage(data.error || "Could not remove listing.");
          return;
        }
        setMessageTone("ok");
        setMessage("Listing removed.");
        setMyJobs((prev) => prev.filter((item) => item.id !== job.id));
      } else if (action === "publish" && (job.status === "draft" || job.status === "pending_review")) {
        const submit = await authFetch(
          `/api/employer/jobs/${job.id}/submit`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) },
          accessToken,
        );
        const submitData = (await submit.json()) as { error?: string; checkoutRequired?: boolean };
        if (submit.status === 402 || submitData.checkoutRequired) {
          await openCheckout(job);
          return;
        }
        if (!submit.ok) {
          setMessageTone("error");
          setMessage(submitData.error || "Could not publish listing.");
          return;
        }
        setMessageTone("ok");
        setMessage("Listing is live.");
        setMyJobs((prev) => prev.map((item) => (item.id === job.id ? { ...item, status: "published" } : item)));
      } else {
        const res = await authFetch(
          `/api/employer/jobs/${job.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action }),
          },
          accessToken,
        );
        const data = (await res.json()) as {
          error?: string;
          checkoutRequired?: boolean;
          submitRequired?: boolean;
          price?: number;
          planName?: string;
          purpose?: string;
        };
        if (res.status === 409 && data.submitRequired) {
          const submit = await authFetch(
            `/api/employer/jobs/${job.id}/submit`,
            { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) },
            accessToken,
          );
          const submitData = (await submit.json()) as { error?: string; checkoutRequired?: boolean };
          if (submit.status === 402 || submitData.checkoutRequired) {
            await openCheckout(job);
            return;
          }
          if (!submit.ok) {
            setMessageTone("error");
            setMessage(submitData.error || "Could not publish listing.");
            return;
          }
          setMessageTone("ok");
          setMessage("Listing is live.");
          await reload();
          return;
        }
        if (res.status === 402 && data.checkoutRequired) {
          await openCheckout(job, data.purpose || "republish");
          return;
        }
        if (!res.ok) {
          setMessageTone("error");
          setMessage(data.error || "Could not update listing.");
          return;
        }
        setMessageTone("ok");
        const nextStatus =
          action === "publish"
            ? "published"
            : action === "close"
              ? "closed"
              : action === "pause"
                ? "paused"
                : action === "archive"
                  ? "archived"
                  : job.status;
        setMyJobs((prev) => prev.map((item) => (item.id === job.id ? { ...item, status: nextStatus } : item)));
        setMessage(
          action === "publish"
            ? "Listing is live."
            : action === "close"
              ? "Listing closed."
              : action === "pause"
                ? "Listing paused."
                : "Listing updated.",
        );
      }
      await reload();
    } finally {
      setBusyId(null);
    }
  };

  const renderJobCard = (job: Job) => {
    const busy = busyId === job.id;
    const canSubmit = job.status === "draft" || job.status === "pending_review";
    const paymentDue =
      canSubmit &&
      job.stripePaymentStatus !== "paid" &&
      job.stripePaymentStatus !== "founding" &&
      typeof job.plan?.price === "number" &&
      job.plan.price > 0;
    const canEdit = job.status === "draft" || job.status === "pending_review";
    const canClose = job.status === "published" || job.status === "paused" || job.status === "pending_review";
    const btn = `h-9 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 ${quietPress}`;
    const detailOpen = openJobId === job.id;
    const toggleDetail = () => setOpenJobId((current) => (current === job.id ? null : job.id));
    return (
      <article key={job.id} className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={toggleDetail}
            className="min-w-0 text-left"
            aria-expanded={detailOpen}
          >
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-slate-900 leading-snug">{job.title}</p>
              <ListingPlanBadge job={job} packUsedByCompany={packUsedByCompany} />
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {[job.company, formatJobSalary(job), postedDate(job)].filter(Boolean).join(" · ")} ·{" "}
              <JobViewCount views={job.views} forOwner />
              {" · "}
              {job.matches === 1 ? "1 apply click" : `${job.matches || 0} apply clicks`}
            </p>
            <EmployerWindowNote job={job} />
          </button>
          <span className={`shrink-0 inline-flex text-xs font-medium px-2 py-0.5 rounded ${statusTone(job.status)}`}>
            {statusLabel(job.status)}
          </span>
        </div>
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={toggleDetail}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-white"
            aria-expanded={detailOpen}
          >
            {detailOpen ? "Hide detail" : "View detail"}
            <svg viewBox="0 0 20 20" className={`h-3.5 w-3.5 transition ${detailOpen ? "rotate-180" : ""}`} fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
            </svg>
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {canSubmit ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction(job, "publish")}
              className="h-9 px-3 rounded-lg bg-emerald-600 text-xs font-medium text-white transition-colors duration-200 ease-out hover:bg-emerald-700 active:bg-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {paymentDue ? "Continue to payment" : "Submit listing"}
            </button>
          ) : null}
          {job.status === "pending_review" ? (
            <span className="h-9 px-3 inline-flex items-center text-xs font-medium text-indigo-700">
              Waiting for admin approval
            </span>
          ) : null}
          {canEdit ? (
            <a
              href={`/post-a-job?jobId=${job.id}`}
              className="h-9 px-3 inline-flex items-center rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
            >
              Edit
            </a>
          ) : null}
          {job.status === "published" ? (
            <a
              href={`/jobs/${createJobSlug(job)}`}
              className="h-9 px-3 inline-flex items-center rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
            >
              View
            </a>
          ) : null}
          {job.status === "published" ? (
            <button type="button" disabled={busy} onClick={() => runAction(job, "pause")} className={btn}>
              Pause
            </button>
          ) : null}
          {(job.status === "paused" || job.status === "closed" || job.status === "archived") ? (
            <button type="button" disabled={busy} onClick={() => runAction(job, "republish")} className="h-9 px-3 rounded-lg bg-emerald-600 text-xs font-medium text-white transition-colors duration-200 ease-out hover:bg-emerald-700 active:bg-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60">
              Renew
            </button>
          ) : null}
          {canClose ? (
            <button type="button" disabled={busy} onClick={() => runAction(job, "close")} className={btn}>
              Close
            </button>
          ) : null}
          <button type="button" disabled={busy} onClick={() => runAction(job, "delete")} className="h-9 px-3 rounded-lg text-xs font-medium text-rose-600 disabled:opacity-50">
            Remove
          </button>
        </div>
        {detailOpen ? (
          <div className="mt-4 pt-4 border-t border-slate-100">
            <EmployerListingStats
              loading={statsLoadingId === job.id}
              stats={listingStats[job.id] || null}
              seekers={shortlist.filter((item) => item.jobId === job.id)}
            />
          </div>
        ) : null}
      </article>
    );
  };

  const renderOverviewRow = (job: Job) => {
    const busy = busyId === job.id;
    const left = listingDaysLeft(job);
    const ended = job.status === "archived" || job.status === "closed" || job.status === "paused" || (left != null && left <= 0);
    const canRenew = job.status === "paused" || job.status === "closed" || job.status === "archived";
    const canEdit = job.status === "draft" || job.status === "pending_review";
    const paymentDue =
      (job.status === "draft" || job.status === "pending_review") &&
      job.stripePaymentStatus !== "paid" &&
      job.stripePaymentStatus !== "founding" &&
      typeof job.plan?.price === "number" &&
      job.plan.price > 0;
    const detailOpen = openJobId === job.id;
    const dayLabel =
      job.status === "published" && left != null && left > 0
        ? `${left} ${left === 1 ? "day" : "days"} left`
        : ended
          ? "Off the board"
          : statusLabel(job.status);
    return (
      <article key={job.id} className="rounded-xl border border-slate-200 px-3 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-slate-900">{job.title}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <ListingPlanBadge job={job} packUsedByCompany={packUsedByCompany} />
              <span>{dayLabel}</span>
            </div>
          </div>
          <div className="shrink-0 text-right text-xs text-slate-500">
            <div>{job.views || 0} views</div>
            <div>{job.matches || 0} apply clicks</div>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium">
          {canEdit ? (
            <a href={`/post-a-job?jobId=${job.id}`} className="text-indigo-700">
              Edit job
            </a>
          ) : null}
          {paymentDue ? (
            <button type="button" disabled={busy} onClick={() => runAction(job, "publish")} className="text-indigo-700 disabled:opacity-50">
              Continue to payment
            </button>
          ) : job.status === "draft" || job.status === "pending_review" ? (
            <button type="button" disabled={busy} onClick={() => runAction(job, "publish")} className="text-indigo-700 disabled:opacity-50">
              Submit listing
            </button>
          ) : null}
          <button type="button" onClick={() => setOpenJobId((current) => (current === job.id ? null : job.id))} className="text-slate-600">
            {detailOpen ? "Hide performance" : "View performance"}
          </button>
          {canRenew ? (
            <button type="button" disabled={busy} onClick={() => runAction(job, "republish")} className="text-indigo-700 disabled:opacity-50">
              Renew for 30 days
            </button>
          ) : null}
          {job.status === "published" ? (
            <a href={`/jobs/${createJobSlug(job)}`} className="text-slate-600">
              Open listing
            </a>
          ) : null}
        </div>
        {detailOpen ? (
          <div className="mt-3 border-t border-slate-100 pt-3">
            <EmployerListingStats
              loading={statsLoadingId === job.id}
              stats={listingStats[job.id] || null}
              seekers={shortlist.filter((item) => item.jobId === job.id)}
            />
          </div>
        ) : null}
      </article>
    );
  };

  const claimCompany = async (companyId: string) => {
    if (!accessToken) return;
    const res = await authFetch(
      "/api/employer/company/access",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId }),
      },
      accessToken,
    );
    const data = (await res.json()) as { error?: string; message?: string };
    setMessage(data.error || data.message || "Request sent.");
    setMessageTone(res.ok ? "ok" : "error");
    if (res.ok) {
      setClaimQuery("");
      setClaimHits([]);
    }
  };

  const claimBox = (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-4">
      <p className="text-sm font-semibold text-indigo-950">Claim your company profile</p>
      <p className="mt-1 text-sm text-indigo-900/80">
        Search the company. This sends a request. An admin approves it before you can post under that profile.
      </p>
      <input
        value={claimQuery}
        onChange={(event) => setClaimQuery(event.target.value)}
        placeholder="Company name"
        className="mt-3 h-10 w-full rounded-lg border border-indigo-200 bg-white px-3 text-sm"
      />
      {claimHits.length > 0 && (
        <div className="mt-2 space-y-1">
          {claimHits.map((hit) => (
            <div key={hit.id} className="flex items-center justify-between gap-3 border-b border-indigo-100 py-2 last:border-0">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-slate-900">{hit.name}</div>
                <div className="text-xs text-slate-500">{hit.owned ? "Already yours" : "Listed"}</div>
              </div>
              <button
                disabled={Boolean(hit.owned)}
                onClick={() => claimCompany(hit.id)}
                className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold ${primaryPress}`}
              >
                {hit.owned ? "Yours" : "Claim profile"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
      {isAdmin ? (
        <div className="mb-5 space-y-4">
          <AdminDeskBar />
          <AdminDeskPulse
            days={deskDays}
            subscribers={deskSubscribers}
            loading={deskLoading}
            accessToken={accessToken}
          />
        </div>
      ) : null}
      <div className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">CareersPal</p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">Hiring overview</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              {activeCount} live · {summary.total ?? myJobs.length} total. Visits are people who opened a listing here.
            </p>
          </div>
          <button onClick={onPostJob} className={`h-9 shrink-0 rounded-lg px-3 text-sm font-medium ${primaryPress}`}>
            Post a job
          </button>
        </div>
        <div className="flex gap-4 overflow-x-auto border-b border-slate-100 px-4">
          {(
            [
              ["overview", "Overview"],
              ["jobs", "My jobs"],
              ["company", "Company profile"],
              ["billing", "Billing"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-10 border-b-2 text-sm font-medium ${tab === id ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="px-4 py-4">
          {tab === "overview" ? (
            <div className="space-y-4">
              {claimBox}
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                {[
                  { label: "Active jobs", value: String(activeCount) },
                  { label: "Job views", value: String(stats.views || 0) },
                  { label: "Apply clicks", value: String(stats.applyClicks || 0) },
                  { label: "Click-through", value: formatApplyClickRate(applyClickRate(stats.views || 0, stats.applyClicks || 0)) },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-slate-200 px-3 py-3">
                    <div className="text-[11px] uppercase tracking-wide text-slate-400">{item.label}</div>
                    <div className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{item.value}</div>
                  </div>
                ))}
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                  <span>Last 7 days</span>
                  <span>Today</span>
                </div>
                <VisitChart days={days} />
                <p className="mt-1 text-[11px] text-slate-400">Visits to your listings. Apply clicks stay in the counts above.</p>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Your job listings</h2>
                <div className="mt-2 space-y-2">
                  {myJobs.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">No listings yet.</p>
                  ) : (
                    myJobs.map((job) => renderOverviewRow(job))
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {message && (
            <div
              className={`mb-4 rounded-lg border px-3 py-2 text-sm ${
                messageTone === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {message}
            </div>
          )}

          {tab === "jobs" ? (
            <div className="space-y-3">
              {myJobs.length === 0 ? (
                <div className="px-2 py-8 text-center">
                  <p className="font-medium text-slate-900">No listings yet</p>
                  <button onClick={onPostJob} className={`mt-4 h-10 rounded-xl px-4 text-sm font-medium ${primaryPress}`}>
                    Post a job
                  </button>
                </div>
              ) : (
                newestJobs.map((job) => renderJobCard(job))
              )}
              {olderJobs.length > 0 ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowOlderJobs((prev) => !prev)}
                    className={`h-11 w-full rounded-xl border border-slate-200 text-sm font-medium text-slate-700 ${quietPress}`}
                  >
                    {showOlderJobs ? "Hide older listings" : `Older listings (${olderJobs.length})`}
                  </button>
                  {showOlderJobs ? <div className="mt-3 space-y-3">{olderJobs.map((job) => renderJobCard(job))}</div> : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === "company" ? (
            <div>
              {claimBox}
              {shortlist.length > 0 ? (
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <p className="text-sm font-medium text-slate-900">Suggested seekers</p>
                  <ul className="mt-3 space-y-2">
                    {shortlist.slice(0, 3).map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-slate-900">{item.person?.name || "Seeker"}</div>
                          <div className="truncate text-xs text-slate-500">{item.jobTitle}</div>
                        </div>
                        {item.person?.token ? (
                          <Link href={`/p/${item.person.token}`} className="text-xs font-medium text-indigo-600">
                            Open
                          </Link>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === "billing" ? (
            <div className="space-y-3 text-sm text-slate-700">
              {founding?.enabled ? <StartPackMeter status={founding} /> : null}
              <p>A listing stays on the board for 30 days. Renew is Standard, $79, then review.</p>
              <p>Featured Pro is chosen when you post. Renew does not change that plan.</p>
              <Link href="/pricing" className="inline-flex text-sm font-medium text-indigo-700">
                Pricing
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default EmployerDashboard;
