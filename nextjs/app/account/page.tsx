"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSupabaseAuth } from "../../components/Providers";
import { authFetch } from "../../lib/authFetch";
import { createJobSlug } from "../../lib/jobs";
import { Job } from "../../types";
import { formatJobSalary } from "../../lib/formatSalary";
import { getCategoryHub, parseAlertQuery, serializeAlertQuery } from "../../lib/categories";
import AlertCategoryPicker from "../../components/AlertCategoryPicker";
import AlertToolPicker from "../../components/AlertToolPicker";
import { ALERT_MIN_SALARIES, ALERT_REGIONS, ALERT_WORK_MODES, alertPrefsLabel, parseAlertPrefs, savedSearchLabel, type AlertPrefs, type AlertRegion, type AlertWorkMode } from "../../lib/alertPrefs";
import ProfileVisibilitySelect from "../../components/ProfileVisibilitySelect";
import AdminDeskBar from "../../components/AdminDeskBar";
import { trackFunnel } from "../../lib/funnelTrack";
import { BOARD_PREMIUM_PRICE } from "../../lib/boardAccess";
import { primaryPress } from "../../lib/sitePress";
import { cardPlaceLabel, shownWorkMode } from "../../lib/workMode";
import WorkModeMark from "../../components/WorkModeMark";

type AccountUser = {
  name?: string;
  email?: string;
  image?: string;
  role?: string;
  isOnboarded?: boolean;
  headline?: string;
  bio?: string;
  hobbies?: string;
  visibility?: string;
  shareToken?: string;
  newsletterOptIn?: boolean;
  subscriptionStatus?: string;
  hasStripeCustomer?: boolean;
  premiumUntil?: string;
};

type UserFile = {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  url: string;
  createdAt: string;
};

type Tab = "overview" | "profile" | "saved" | "alerts" | "documents" | "settings";

async function loadMatchJobs(prefs: AlertPrefs | null, accessToken: string) {
  const slugs = prefs ? parseAlertQuery(prefs.categories).filter((slug) => slug !== "all") : [];
  const queries = slugs.length > 0 ? slugs : [""];
  const pages = await Promise.all(
    queries.map(async (slug) => {
      const params = new URLSearchParams();
      params.set("limit", "3");
      if (slug) params.set("category", slug);
      if (prefs?.region === "us" || prefs?.region === "europe") params.set("location", prefs.region);
      if (prefs?.workMode === "remote") params.set("workMode", "Remote");
      if (prefs?.workMode === "hybrid") params.set("workMode", "Hybrid");
      if (prefs?.minSalary) params.set("salaryMin", String(prefs.minSalary));
      if (prefs?.tools?.length) params.set("tools", prefs.tools.join(","));
      const res = await authFetch(`/api/jobs?${params}`, {}, accessToken);
      const data = (await res.json()) as { jobs?: Job[]; total?: number };
      return { jobs: data.jobs || [], total: Number(data.total) || 0 };
    }),
  );
  const seen = new Set<string>();
  const jobs: Job[] = [];
  for (const page of pages) {
    for (const job of page.jobs) {
      if (seen.has(job.id)) continue;
      seen.add(job.id);
      jobs.push(job);
      if (jobs.length >= 3) break;
    }
    if (jobs.length >= 3) break;
  }
  return { jobs, total: pages.reduce((sum, page) => sum + page.total, 0) };
}

function preferenceChips(raw?: string | null) {
  if (!raw) return [];
  const prefs = parseAlertPrefs(raw);
  const chips: string[] = [];
  for (const slug of parseAlertQuery(prefs.categories)) {
    if (slug === "all") continue;
    chips.push(getCategoryHub(slug)?.label || slug);
  }
  if (prefs.region !== "anywhere") {
    chips.push(ALERT_REGIONS.find((item) => item.id === prefs.region)?.label || prefs.region);
  }
  if (prefs.workMode === "remote" || prefs.workMode === "hybrid") {
    chips.push(prefs.workMode === "remote" ? "Remote" : "Hybrid");
  }
  if (prefs.minSalary) chips.push(`$${Math.round(prefs.minSalary / 1000)}k+`);
  for (const tool of prefs.tools || []) chips.push(tool);
  return chips;
}

function seesPremium(user?: AccountUser | null) {
  if (user?.role === "admin") return true;
  const status = user?.subscriptionStatus || "";
  const until = user?.premiumUntil ? Date.parse(user.premiumUntil) : 0;
  return (
    status === "active" ||
    status === "trialing" ||
    status === "past_due" ||
    (Number.isFinite(until) && until > Date.now())
  );
}

type AlertRow = { id: string; query: string; created_at?: string };
type SubscriberRow = { email: string; preference: string; created_at?: string };

const initialsFrom = (name?: string, email?: string) => {
  const source = (name || email || "C").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
};

const AccountPageInner = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { accessToken, loading: authLoading, signOut } = useSupabaseAuth();
  const [user, setUser] = useState<AccountUser | null>(null);
  const [name, setName] = useState("");
  const [image, setImage] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [hobbies, setHobbies] = useState("");
  const [visibility, setVisibility] = useState<"private" | "employers" | "link">("private");
  const [shareToken, setShareToken] = useState("");
  const [photoMsg, setPhotoMsg] = useState("");
  const [files, setFiles] = useState<UserFile[]>([]);
  const [savedJobs, setSavedJobs] = useState<string[]>([]);
  const [allJobs, setAllJobs] = useState<Job[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [subscriber, setSubscriber] = useState<SubscriberRow | null>(null);
  const [alertQuery, setAlertQuery] = useState<string>("all");
  const [alertMinSalary, setAlertMinSalary] = useState(0);
  const [alertRegion, setAlertRegion] = useState<AlertRegion>("anywhere");
  const [alertWorkMode, setAlertWorkMode] = useState<AlertWorkMode>("any");
  const [alertTools, setAlertTools] = useState<string[]>([]);
  const [alertBusy, setAlertBusy] = useState(false);
  const [alertMsg, setAlertMsg] = useState("");
  const [newsletterOptIn, setNewsletterOptIn] = useState(false);
  const [billingBusy, setBillingBusy] = useState(false);
  const [matchJobs, setMatchJobs] = useState<Job[]>([]);
  const [matchTotal, setMatchTotal] = useState(0);

  const tab = (searchParams.get("tab") as Tab) || "overview";
  const setTab = (next: Tab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "overview") params.delete("tab");
    else params.set("tab", next);
    const qs = params.toString();
    router.replace(qs ? `/account?${qs}` : "/account");
  };

  useEffect(() => {
    const load = async () => {
      if (authLoading) return;
      if (!accessToken) {
        router.replace("/auth");
        return;
      }
      try {
        const response = await authFetch("/api/account", {}, accessToken);
        if (response.status === 401) {
          router.replace("/auth");
          return;
        }
        const data = (await response.json()) as { user?: AccountUser };
        if (data.user) {
          setUser(data.user);
          setName(data.user.name || "");
          setImage(data.user.image || "");
          setHeadline(data.user.headline || "");
          setBio(data.user.bio || "");
          setHobbies(data.user.hobbies || "");
          if (data.user.visibility === "employers" || data.user.visibility === "link" || data.user.visibility === "private") {
            setVisibility(data.user.visibility);
          }
          setShareToken(data.user.shareToken || "");
          setNewsletterOptIn(Boolean(data.user.newsletterOptIn));
        }
        const filesRes = await authFetch("/api/files", {}, accessToken);
        const filesData = (await filesRes.json()) as { files?: UserFile[] };
        setFiles(filesData.files || []);
        const savedRes = await authFetch("/api/saved-jobs", {}, accessToken);
        const savedData = (await savedRes.json()) as { savedJobs?: { jobId: string }[] };
        setSavedJobs(savedData.savedJobs?.map((item) => item.jobId) || []);
        const savedDetails = await Promise.all(
          (savedData.savedJobs || []).slice(0, 30).map(async (item) => {
            const res = await fetch(`/api/jobs/${encodeURIComponent(item.jobId)}`);
            if (!res.ok) return null;
            const body = (await res.json()) as { job?: Job };
            return body.job || null;
          }),
        );
        const alertsRes = await authFetch("/api/alerts", {}, accessToken);
        const alertsData = (await alertsRes.json()) as { alerts?: AlertRow[] };
        setAlerts(alertsData.alerts || []);
        const subRes = await authFetch("/api/subscribers", {}, accessToken);
        const subData = (await subRes.json()) as { subscriber?: SubscriberRow | null };
        setSubscriber(subData.subscriber || null);
        const prefs = subData.subscriber?.preference ? parseAlertPrefs(subData.subscriber.preference) : null;
        if (prefs) {
          setAlertQuery(prefs.categories);
          setAlertMinSalary(prefs.minSalary || 0);
          setAlertRegion(prefs.region);
          setAlertWorkMode(prefs.workMode);
          setAlertTools(prefs.tools || []);
        }
        const matched = await loadMatchJobs(prefs, accessToken);
        setMatchJobs(matched.jobs);
        setMatchTotal(matched.total);
        const merged = new Map<string, Job>();
        for (const job of [...savedDetails.filter((job): job is Job => Boolean(job)), ...matched.jobs]) {
          merged.set(job.id, job);
        }
        setAllJobs(Array.from(merged.values()));
      } catch {
        // keep empty
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [accessToken, authLoading, router]);

  const savedJobRows = useMemo(
    () =>
      savedJobs.map((jobId) => {
        const job = allJobs.find((j) => j.id === jobId);
        return { jobId, job };
      }),
    [savedJobs, allJobs],
  );

  const firstName = (name || "").trim().split(/\s+/)[0] || "";
  const chips = preferenceChips(subscriber?.preference);
  const premium = seesPremium(user);
  const activeAlerts = alerts.length > 0 ? alerts.length : subscriber ? 1 : 0;
  const jobsHref = (() => {
    const params = new URLSearchParams();
    const slugs = parseAlertQuery(alertQuery).filter((slug) => slug !== "all");
    if (slugs.length === 1) params.set("category", slugs[0]);
    if (alertRegion === "us" || alertRegion === "europe") params.set("location", alertRegion);
    if (alertWorkMode === "remote") params.set("workMode", "Remote");
    if (alertWorkMode === "hybrid") params.set("workMode", "Hybrid");
    if (alertMinSalary > 0) params.set("salaryMin", String(alertMinSalary));
    if (alertTools.length > 0) params.set("tools", alertTools.join(","));
    const qs = params.toString();
    return qs ? `/jobs?${qs}` : "/jobs";
  })();

  const handlePhotoFile = async (file: File | undefined) => {
    if (!file || !accessToken) return;
    if (!file.type.startsWith("image/")) {
      setPhotoMsg("Choose a photo file.");
      return;
    }
    setPhotoMsg("");
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      const response = await authFetch(
        "/api/account/avatar",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dataUrl }),
        },
        accessToken,
      );
      const data = (await response.json()) as { user?: AccountUser; error?: string };
      if (data.user?.image) setImage(data.user.image);
      else setPhotoMsg(data.error || "Could not save photo.");
    };
    reader.readAsDataURL(file);
  };

  const handleCvFile = async (file: File | undefined) => {
    if (!file || !accessToken) return;
    setIsUploading(true);
    try {
      const reader = new FileReader();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => reject(new Error("read_failed"));
        reader.readAsDataURL(file);
      });
      if (!dataUrl) return;
      const response = await authFetch(
        "/api/files",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: file.name,
            url: dataUrl,
            mimeType: file.type || "application/pdf",
            size: file.size || 1,
          }),
        },
        accessToken,
      );
      const data = (await response.json()) as { file?: UserFile };
      if (data.file) setFiles((prev) => [data.file!, ...prev]);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);
    try {
      const response = await authFetch(
        "/api/account",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, headline, bio, hobbies, visibility }),
        },
        accessToken,
      );
      const data = (await response.json()) as { user?: AccountUser };
      if (data.user) {
        setUser(data.user);
        setName(data.user.name || "");
        setImage(data.user.image || "");
        setHeadline(data.user.headline || headline);
        setBio(data.user.bio || bio);
        setHobbies(data.user.hobbies || hobbies);
        if (data.user.visibility === "employers" || data.user.visibility === "link" || data.user.visibility === "private") {
          setVisibility(data.user.visibility);
        }
        if (data.user.shareToken) setShareToken(data.user.shareToken);
      }
      setEditingName(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveSaved = async (jobId: string) => {
    try {
      await authFetch(
        "/api/saved-jobs",
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobId }),
        },
        accessToken,
      );
    } catch {
      // noop
    } finally {
      setSavedJobs((prev) => prev.filter((id) => id !== jobId));
    }
  };

  const handleDeleteAccount = async () => {
    if (
      !confirm(
        "This closes your login. Listings can stay on the board. We keep your email and company so the free start-pack listing cannot be reset with a new account. Continue?",
      )
    )
      return;
    await authFetch("/api/account/delete", { method: "DELETE" }, accessToken);
    await signOut();
    router.replace("/auth");
  };

  const handleSaveAlert = async () => {
    setAlertBusy(true);
    setAlertMsg("");
    try {
      const email = (user?.email || "").trim();
      if (!email) {
        setAlertMsg("Add an email on your profile first.");
        return;
      }
      if (accessToken) {
        await authFetch(
          "/api/alerts",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query: alertQuery, minSalary: alertMinSalary, region: alertRegion, workMode: alertWorkMode, tools: alertTools }),
          },
          accessToken,
        );
      }
      const subRes = await fetch("/api/alerts/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          categories: parseAlertQuery(alertQuery),
          minSalary: alertMinSalary,
          region: alertRegion,
          workMode: alertWorkMode,
          tools: alertTools,
        }),
      });
      const subData = (await subRes.json()) as { subscriber?: SubscriberRow; error?: string; pendingConfirm?: boolean };
      if (!subRes.ok) {
        setAlertMsg(subData.error || "Unable to save alert.");
        return;
      }
      const refresh = await authFetch("/api/subscribers", {}, accessToken);
      const refreshed = (await refresh.json()) as { subscriber?: SubscriberRow | null };
      if (refreshed.subscriber) setSubscriber(refreshed.subscriber);
      const nextPrefs = refreshed.subscriber?.preference ? parseAlertPrefs(refreshed.subscriber.preference) : null;
      const matched = await loadMatchJobs(nextPrefs, accessToken || "");
      setMatchJobs(matched.jobs);
      setMatchTotal(matched.total);
      setAlertMsg(
        subData.pendingConfirm
          ? "Check your email. Click the confirm link before we send roles."
          : seesPremium(user)
            ? "Alert saved. It goes out after each search, including roles from the first 24 hours."
            : "Alert saved. Tuesday and Friday, after a role is on the public board.",
      );
    } finally {
      setAlertBusy(false);
    }
  };

  const handleDeleteAlert = async (id: string) => {
    await authFetch(
      "/api/alerts",
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      },
      accessToken,
    );
    setAlerts((prev) => prev.filter((row) => row.id !== id));
  };

  const handleStopEmail = async () => {
    setAlertBusy(true);
    try {
      await authFetch("/api/subscribers", { method: "DELETE" }, accessToken);
      setSubscriber(null);
      setAlerts([]);
      setAlertMsg("Email alerts stopped.");
    } finally {
      setAlertBusy(false);
    }
  };

  const handleSwitchRole = async (nextRole: "candidate" | "employer") => {
    try {
      const res = await authFetch(
        "/api/account/role",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: nextRole }),
        },
        accessToken,
      );
      if (!res.ok) return;
      router.replace(nextRole === "employer" ? "/dashboard/employer" : "/account");
    } catch {
      // The account stays on the current role when the switch does not save.
    }
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "saved", label: "Saved jobs" },
    { id: "alerts", label: "Job alerts" },
    { id: "profile", label: "Profile" },
    { id: "settings", label: "Settings" },
  ];

  return (
    <div className="bg-white min-h-[calc(100vh-3.5rem)]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {isLoading ? (
          <div className="text-center py-16 text-sm text-slate-500">Loading profile…</div>
        ) : (
          <>
            <div className="rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                <p className="text-sm font-semibold text-slate-900">CareersPal</p>
                <span className="rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600">
                  {premium ? "Premium" : "Free account"}
                </span>
              </div>
              <div className="px-4 pt-4">
                <h1 className="text-lg font-semibold text-slate-900">Your career dashboard</h1>
                <p className="mt-1 text-sm text-slate-500">Find better opportunities. Stay ahead of your next career move.</p>
              </div>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-b border-slate-200 px-4">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`h-10 text-sm font-medium border-b-2 -mb-px ${
                    tab === item.id
                      ? "border-indigo-600 text-indigo-700"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {item.label}
                  {item.id === "saved" && savedJobs.length > 0 ? ` (${savedJobs.length})` : ""}
                </button>
              ))}
            </div>

            <div className="px-4 py-4">
              {tab === "overview" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: "Saved jobs", value: String(savedJobs.length), href: "", next: "saved" as Tab },
                      { label: chips.length > 0 ? "Matching jobs" : "Open roles", value: String(matchTotal), href: jobsHref, next: "overview" as Tab },
                      { label: "Active alerts", value: String(activeAlerts), href: "", next: "alerts" as Tab },
                    ].map((item) =>
                      item.href ? (
                        <Link key={item.label} href={item.href} className="rounded-xl border border-slate-200 px-3 py-3 hover:border-indigo-200">
                          <div className="text-[11px] text-slate-400">{item.label}</div>
                          <div className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{item.value}</div>
                        </Link>
                      ) : (
                        <button key={item.label} type="button" onClick={() => setTab(item.next)} className="rounded-xl border border-slate-200 px-3 py-3 text-left hover:border-indigo-200">
                          <div className="text-[11px] text-slate-400">{item.label}</div>
                          <div className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{item.value}</div>
                        </button>
                      ),
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-slate-900">Your job preferences</p>
                      <button type="button" onClick={() => setTab("alerts")} className="text-sm font-medium text-indigo-600">
                        Edit
                      </button>
                    </div>
                    {chips.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {chips.map((chip) => (
                          <span key={chip} className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                            {chip}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-slate-500">No preferences yet. Set them once and the next visit opens on those roles.</p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-slate-900">
                        {chips.length > 0 ? "New jobs matching your preferences" : "Latest on the board"}
                      </p>
                      <Link href={jobsHref} className="text-sm font-medium text-indigo-600">
                        View all
                      </Link>
                    </div>
                    <div className="mt-2 divide-y divide-slate-100">
                      {matchJobs.length === 0 ? (
                        <p className="py-4 text-sm text-slate-500">No live roles to show yet.</p>
                      ) : (
                        matchJobs.map((job) => {
                          const mode = shownWorkMode(job);
                          const place = cardPlaceLabel(job);
                          const salary = formatJobSalary(job);
                          return (
                            <Link key={job.id} href={`/jobs/${createJobSlug(job)}`} className="flex items-start justify-between gap-3 py-3">
                              <div className="min-w-0">
                                <div className="truncate text-sm font-medium text-slate-900">{job.title}</div>
                                <div className="truncate text-xs text-slate-500">{job.company}</div>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  {mode ? <WorkModeMark mode={mode} /> : null}
                                  {place ? <span className="text-xs text-slate-500">{place}</span> : null}
                                </div>
                              </div>
                              {salary ? <div className="shrink-0 text-sm font-semibold text-emerald-600">{salary}</div> : null}
                            </Link>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 px-4 py-4">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-700">CareersPal Premium</p>
                    <p className="mt-1 text-base font-semibold text-slate-950">Stay one step ahead.</p>
                    <p className="mt-1 text-sm text-slate-600">
                      {premium
                        ? "New roles are on your board for the first 24 hours, and a match goes to your email after each search."
                        : "New roles for the first 24 hours, and an email after each search when a role matches your preferences."}
                    </p>
                    <ul className="mt-3 space-y-2 text-sm text-slate-700">
                      {["24 hour early access", "Email after each search", "More than one saved search"].map((item) => (
                        <li key={item} className="flex items-center gap-2">
                          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white" aria-hidden>
                            <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.2">
                              <path d="M3.5 8.2 6.4 11.1 12.5 4.8" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </span>
                          {item}
                        </li>
                      ))}
                    </ul>
                    {premium ? (
                      user?.hasStripeCustomer ? (
                        <button type="button" onClick={() => setTab("settings")} className="mt-4 text-sm font-medium text-indigo-700 transition-colors duration-200 hover:text-indigo-800">
                          Manage subscription
                        </button>
                      ) : null
                    ) : (
                      <>
                        <p className="mt-4 text-slate-950">
                          <span className="text-2xl font-semibold">${BOARD_PREMIUM_PRICE}</span>
                          <span className="text-sm text-slate-500"> / month</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            trackFunnel("premium_click", { from: "account_plan" });
                            router.push("/upgrade");
                          }}
                          className={`mt-3 inline-flex h-11 w-full items-center justify-center rounded-lg text-sm font-semibold ${primaryPress}`}
                        >
                          Unlock Premium
                        </button>
                        <p className="mt-2 text-center text-xs text-slate-500">Cancel anytime.</p>
                      </>
                    )}
                  </div>

                  {user?.role === "admin" ? (
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: "Ops console", href: "/dashboard/ops" },
                        { label: "Admin", href: "/dashboard/admin" },
                        { label: "My listings", href: "/dashboard/employer" },
                      ].map((item) => (
                        <Link key={item.href} href={item.href} className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 inline-flex items-center">
                          {item.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}

              {tab === "profile" && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="relative h-16 w-16 shrink-0">
                      <div className="h-16 w-16 rounded-full bg-indigo-50 text-indigo-700 overflow-hidden border border-indigo-100 flex items-center justify-center text-lg font-semibold">
                        {image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={image} alt="" className="h-full w-full object-cover" />
                        ) : (
                          initialsFrom(name, user?.email)
                        )}
                      </div>
                      <label htmlFor="cp-avatar-upload" className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-full bg-indigo-600 text-white text-sm leading-6 text-center cursor-pointer" title="Upload photo">
                        +
                      </label>
                      <input
                        id="cp-avatar-upload"
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          void handlePhotoFile(file);
                        }}
                      />
                    </div>
                    <div className="min-w-0">
                      {editingName ? (
                        <input
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          onBlur={handleSaveProfile}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSaveProfile();
                          }}
                          autoFocus
                          className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-900"
                        />
                      ) : (
                        <div className="flex items-center gap-2">
                          <p className="truncate text-base font-semibold text-slate-900">{name || firstName || "Your name"}</p>
                          <button type="button" onClick={() => setEditingName(true)} className="text-slate-400 hover:text-indigo-600" aria-label="Edit name">
                            ✎
                          </button>
                        </div>
                      )}
                      {user?.email ? <p className="truncate text-sm text-slate-500">{user.email}</p> : null}
                      {photoMsg ? <p className="text-xs text-rose-600">{photoMsg}</p> : null}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                    <p className="text-sm font-medium text-slate-900">Who can see this profile</p>
                    <ProfileVisibilitySelect
                      value={visibility}
                      onChange={(next) => {
                        setVisibility(next);
                        void (async () => {
                          const response = await authFetch(
                            "/api/account",
                            {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ visibility: next, name, headline, bio, hobbies }),
                            },
                            accessToken,
                          );
                          const data = (await response.json()) as { user?: AccountUser };
                          if (data.user?.shareToken) setShareToken(data.user.shareToken);
                        })();
                      }}
                    />
                    {visibility !== "private" && shareToken && (
                      <p className="text-xs text-slate-500">
                        Preview:{" "}
                        <Link href={`/p/${shareToken}`} className="text-indigo-600 font-medium">
                          Open my public profile
                        </Link>
                      </p>
                    )}

                    <p className="text-sm font-medium text-slate-900 pt-2">About you</p>
                    <p className="text-xs text-slate-500">
                      {visibility === "private"
                        ? "Saved on your account only until you change who can see this."
                        : visibility === "employers"
                          ? "Employers signed in on CareersPal can see the fields below. Email stays private."
                          : "People with your link can see the fields below. Email stays private."}
                    </p>
                    <input
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder="e.g. RevOps manager · Notion & Salesforce"
                      className="cp-field w-full h-10 rounded-lg px-3 text-sm"
                    />
                    <textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="What you work on. Tools you like. What you’re looking for next."
                      rows={4}
                      className="cp-field w-full rounded-lg px-3 py-2 text-sm min-h-[6rem]"
                    />
                    <input
                      value={hobbies}
                      onChange={(e) => setHobbies(e.target.value)}
                      placeholder="Outside work: cycling, chess, cooking…"
                      className="cp-field w-full h-10 rounded-lg px-3 text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleSaveProfile}
                      disabled={isSaving}
                      className={`h-9 px-4 rounded-lg text-sm font-medium ${primaryPress}`}
                    >
                      {isSaving ? "Saving…" : "Save profile"}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setTab("documents")} className="h-9 px-4 rounded-lg border border-slate-200 text-sm font-medium">
                      CV files ({files.length})
                    </button>
                    <button type="button" onClick={() => setTab("settings")} className="h-9 px-4 rounded-lg border border-slate-200 text-sm font-medium">
                      Account settings
                    </button>
                  </div>
                </div>
              )}

              {tab === "saved" && (
                <div className="space-y-2">
                  {savedJobRows.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
                      <p className="text-sm text-slate-600">No saved roles yet.</p>
                      <Link href="/jobs" className="mt-3 inline-flex text-sm font-medium text-indigo-600">
                        Browse jobs
                      </Link>
                    </div>
                  ) : (
                    savedJobRows.map(({ jobId, job }) => (
                      <div key={jobId} className="rounded-xl border border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <Link
                            href={job ? `/jobs/${createJobSlug(job)}` : "/jobs"}
                            className="block text-sm font-medium text-slate-900 truncate hover:text-indigo-700"
                          >
                            {job?.title || jobId}
                          </Link>
                          <p className="text-xs text-slate-500 truncate">
                            {[job?.company, job?.location, job ? formatJobSalary(job) : ""]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveSaved(jobId)}
                          className="text-xs text-slate-500 hover:text-red-600 shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === "alerts" && (
                <div className="space-y-5">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-700">Email alerts</p>
                    <p className="mt-1 text-base font-semibold text-slate-950">New roles by email</p>
                    <ul className="mt-3 space-y-1.5 text-sm text-slate-600">
                      <li className="flex items-start gap-2">
                        <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white" aria-hidden>
                          <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.2">
                            <path d="M3.5 8.2 6.4 11.1 12.5 4.8" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </span>
                        <span>
                          {seesPremium(user)
                            ? "An email after each search, including the first 24 hours."
                            : "Tuesday and Friday, after a role is public."}
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white" aria-hidden>
                          <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.2">
                            <path d="M3.5 8.2 6.4 11.1 12.5 4.8" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </span>
                        <span>{user?.email ? `Goes to ${user.email}.` : "Uses the email on this account."}</span>
                      </li>
                    </ul>
                  </div>

                  <AlertCategoryPicker
                    selected={parseAlertQuery(alertQuery)}
                    onChange={(next) => setAlertQuery(serializeAlertQuery(next))}
                  />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Minimum salary</span>
                      <select
                        value={alertMinSalary}
                        onChange={(event) => setAlertMinSalary(Number(event.target.value))}
                        className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
                      >
                        {ALERT_MIN_SALARIES.map((amount) => (
                          <option key={amount} value={amount}>
                            {amount === 0 ? "Any listed salary" : `$${Math.round(amount / 1000)}k+ a year`}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Region</span>
                      <select
                        value={alertRegion}
                        onChange={(event) => setAlertRegion(event.target.value as AlertRegion)}
                        className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
                      >
                        {ALERT_REGIONS.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Work mode</span>
                      <select
                        value={alertWorkMode}
                        onChange={(event) => setAlertWorkMode(event.target.value as AlertWorkMode)}
                        className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
                      >
                        {ALERT_WORK_MODES.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <AlertToolPicker selected={alertTools} onChange={setAlertTools} label="Tools, optional" />
                  <button
                    type="button"
                    onClick={handleSaveAlert}
                    disabled={alertBusy}
                    className={`inline-flex h-11 w-full items-center justify-center rounded-lg text-sm font-semibold ${primaryPress}`}
                  >
                    {alertBusy ? "Saving…" : subscriber ? "Save alert" : "Turn on alerts"}
                  </button>
                  {alertMsg ? <p className="text-sm text-slate-600">{alertMsg}</p> : null}
                  {subscriber ? (
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <p className="min-w-0 truncate text-slate-500">{alertPrefsLabel(parseAlertPrefs(subscriber.preference))}</p>
                      <button type="button" onClick={handleStopEmail} disabled={alertBusy} className="shrink-0 text-slate-500 hover:text-rose-600">
                        Stop
                      </button>
                    </div>
                  ) : null}

                  {alerts.length > 0 ? (
                    <div className="border-t border-slate-100 pt-4">
                      <p className="text-sm font-medium text-slate-900">Saved searches</p>
                      <div className="mt-2 divide-y divide-slate-100">
                        {alerts.map((row) => (
                          <div key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                            <p className="min-w-0 truncate text-sm text-slate-800">{savedSearchLabel(row.query)}</p>
                            <button type="button" onClick={() => handleDeleteAlert(row.id)} className="shrink-0 text-xs text-slate-500 hover:text-rose-600">
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <label className="flex items-start gap-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={newsletterOptIn}
                      onChange={async (event) => {
                        const next = event.target.checked;
                        setNewsletterOptIn(next);
                        await authFetch(
                          "/api/account",
                          {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ newsletterOptIn: next }),
                          },
                          accessToken,
                        );
                      }}
                    />
                    <span>Weekly newsletter of live roles. Off until you tick this.</span>
                  </label>
                </div>
              )}

              {tab === "documents" && (
                <div className="space-y-3">
                  <p className="text-sm text-slate-500">
                    Keep a CV here for yourself. We don’t send files to employers — you apply on their link.
                  </p>
                  <label className={`inline-flex h-10 cursor-pointer items-center rounded-lg px-4 text-sm font-medium ${primaryPress}`}>
                    {isUploading ? "Uploading…" : "Upload CV"}
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,application/pdf"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        void handleCvFile(file);
                      }}
                    />
                  </label>
                  {files.map((file) => (
                    <div key={file.id} className="rounded-xl border border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">{file.name}</div>
                        <div className="text-xs text-slate-500">
                          {file.createdAt ? new Date(file.createdAt).toLocaleDateString() : ""}
                        </div>
                      </div>
                      <a href={file.url} target="_blank" rel="noreferrer" className="text-sm text-indigo-600">
                        Open
                      </a>
                    </div>
                  ))}
                </div>
              )}

              {tab === "settings" && (
                <div className="space-y-4">
                  {user?.role === "admin" ? <AdminDeskBar /> : null}
                  <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                    <p className="text-sm font-medium text-slate-900">Premium</p>
                    <p className="text-sm text-slate-600">
                      {user?.role === "admin"
                        ? "This admin account sees new roles and the same alerts as Premium. There is no separate charge."
                        : user?.subscriptionStatus
                        ? `Stripe status: ${user.subscriptionStatus.replace(/_/g, " ")}. $11.99 renews each month until you cancel. Canceling keeps Premium until the end of the paid period.`
                        : "Premium is $11.99 a month and renews until you cancel. The email goes out after each search, uses the same category, salary floor, and stored tools, and includes roles from the first 24 hours. Canceling keeps it until the end of the paid period."}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {!seesPremium(user) ? (
                      <Link href="/upgrade" className={`inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium ${primaryPress}`}>
                        Get Premium
                      </Link>
                      ) : null}
                      {user?.hasStripeCustomer ? (
                        <button
                          type="button"
                          disabled={billingBusy}
                          onClick={async () => {
                            setBillingBusy(true);
                            try {
                              const response = await authFetch("/api/stripe/portal", { method: "POST" }, accessToken);
                              const data = (await response.json()) as { url?: string };
                              if (data.url) window.location.href = data.url;
                            } finally {
                              setBillingBusy(false);
                            }
                          }}
                          className="h-9 px-3 rounded-lg border border-slate-200 text-sm font-medium text-slate-700"
                        >
                          {billingBusy ? "Opening…" : "Manage in Stripe"}
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                    <p className="text-sm font-medium text-slate-900">Photo</p>
                    <p className="text-sm text-slate-500">Change it with the + on your avatar. No URL needed.</p>
                    {image && (
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch("/api/account/avatar", { method: "DELETE" }, accessToken);
                          setImage("");
                        }}
                        className="h-9 px-3 text-sm text-slate-500"
                      >
                        Remove photo
                      </button>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-sm font-medium text-slate-900">Account type</p>
                    {user?.role === "admin" ? (
                      <>
                        <p className="mt-1 text-sm text-slate-500">This account is admin. Role switch is off so you keep dashboard access.</p>
                        <div className="mt-3 h-9 rounded-lg border border-slate-800 bg-slate-800 text-white text-sm inline-flex items-center px-3">
                          Admin
                        </div>
                      </>
                    ) : (
                      <>
                    <p className="mt-1 text-sm text-slate-500">Switch only if you also hire on the board.</p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleSwitchRole("candidate")}
                        disabled={user?.role === "candidate"}
                        className={`h-9 rounded-lg border text-sm ${
                          user?.role === "candidate"
                            ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                            : "border-slate-200 text-slate-600"
                        }`}
                      >
                        Candidate
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchRole("employer")}
                        disabled={user?.role === "employer"}
                        className={`h-9 rounded-lg border text-sm ${
                          user?.role === "employer"
                            ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                            : "border-slate-200 text-slate-600"
                        }`}
                      >
                        Employer
                      </button>
                    </div>
                      </>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                    <a
                      href="/api/account/activity"
                      target="_blank"
                      rel="noreferrer"
                      className="block h-9 px-3 rounded-lg border border-slate-200 text-sm text-slate-700 inline-flex items-center"
                    >
                      Download my data
                    </a>
                    <button
                      type="button"
                      onClick={handleDeleteAccount}
                      className="block w-full h-9 rounded-lg border border-red-200 text-sm text-red-600"
                    >
                      Delete account
                    </button>
                    <p className="text-xs text-slate-500">
                      Closing the login does not reset the free listing. We keep the email and company for that quota.
                    </p>
                  </div>
                </div>
              )}
            </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default function AccountPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm text-slate-500">Loading profile…</div>}>
      <AccountPageInner />
    </Suspense>
  );
}
