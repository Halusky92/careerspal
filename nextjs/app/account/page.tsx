"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import PublicRoleCard from "../../components/PublicRoleCard";
import { useRouter, useSearchParams } from "next/navigation";
import { useSupabaseAuth } from "../../components/Providers";
import { authFetch } from "../../lib/authFetch";
import { createJobSlug } from "../../lib/jobs";
import { Job } from "../../types";
import { formatJobSalary } from "../../lib/formatSalary";
import { parseAlertQuery, serializeAlertQuery } from "../../lib/categories";
import AlertCategoryPicker from "../../components/AlertCategoryPicker";
import AlertToolPicker from "../../components/AlertToolPicker";
import { ALERT_MIN_SALARIES, ALERT_WORK_MODES, alertLocations, alertPrefsLabel, parseAlertPrefs, savedSearchLabel, type AlertToolMatch, type AlertWorkMode } from "../../lib/alertPrefs";
import AlertPlacePicker from "../../components/AlertPlacePicker";
import ProfileVisibilitySelect from "../../components/ProfileVisibilitySelect";
import AdminDeskBar from "../../components/AdminDeskBar";
import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "../../lib/boardAccess";
import PremiumPlanChoices from "../../components/PremiumPlanChoices";
import { noteCompanySaved } from "../../components/SaveCompanyButton";
import { readLocalSavedCompanies, savedCompaniesFromAccount, writeLocalSavedCompanies } from "../../lib/savedCompanies";
import { RESUME_MAX_BYTES, resumeMimeFromName } from "../../lib/accountFile";
const accountButton =
  "bg-[#0F766E] text-white transition-colors duration-200 hover:bg-[#0D9488] disabled:cursor-not-allowed disabled:opacity-60";
const accountField =
  "rounded-lg border border-[#D5CDE3] bg-[#F8F7FC] text-sm text-[#231F33] outline-none placeholder:text-[#5F5A6B] focus:border-[#0F766E]";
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

function BenefitMark() {
  return (
    <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#0F766E] text-white" aria-hidden>
      <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path d="M3.5 8.2 6.4 11.1 12.5 4.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

const initialsFrom = (name?: string, email?: string) => {
  const source = (name || email || "C").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
};

const AccountPageInner = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { accessToken, loading: authLoading, signOut, profile: sessionProfile } = useSupabaseAuth();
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
  const [detailsReady, setDetailsReady] = useState(false);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [subscriber, setSubscriber] = useState<SubscriberRow | null>(null);
  const [alertQuery, setAlertQuery] = useState<string>("all");
  const [alertMinSalary, setAlertMinSalary] = useState(0);
  const [alertLocationsChosen, setAlertLocationsChosen] = useState<string[]>([]);
  const [alertWorkMode, setAlertWorkMode] = useState<AlertWorkMode>("any");
  const [alertTools, setAlertTools] = useState<string[]>([]);
  const [alertToolsMatch, setAlertToolsMatch] = useState<AlertToolMatch>("any");
  const [alertBusy, setAlertBusy] = useState(false);
  const [alertMsg, setAlertMsg] = useState("");
  const [alertSheet, setAlertSheet] = useState<"jobs" | "companies">("jobs");
  const [followed, setFollowed] = useState<{ slug: string; name: string }[]>([]);
  const [resumeMsg, setResumeMsg] = useState("");
  const [newsletterOptIn, setNewsletterOptIn] = useState(false);
  const [billingBusy, setBillingBusy] = useState(false);

  const tab = (searchParams.get("tab") as Tab) || "overview";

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
          setAlertLocationsChosen(alertLocations(prefs));
          setAlertWorkMode(prefs.workMode);
          setAlertTools(prefs.tools || []);
          setAlertToolsMatch(prefs.toolsMatch === "all" ? "all" : "any");
        }
        setAllJobs(savedDetails.filter((job): job is Job => Boolean(job)));
        const companiesRes = await authFetch("/api/saved-companies", { cache: "no-store" }, accessToken);
        if (companiesRes.ok) {
          const companiesData = (await companiesRes.json()) as {
            savedCompanies?: { slug?: string; name?: string }[];
            storage?: string;
          };
          setFollowed(savedCompaniesFromAccount(companiesData).companies);
        }
      } catch {
        // keep empty
      } finally {
        setDetailsReady(true);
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

  const sessionAccount: AccountUser | null = sessionProfile?.email
    ? {
        name: sessionProfile.name || "",
        email: sessionProfile.email || "",
        image: sessionProfile.image || "",
        role: sessionProfile.role || "",
        premiumUntil: sessionProfile.premiumUntil || undefined,
        subscriptionStatus: sessionProfile.subscriptionStatus || undefined,
      }
    : null;
  const account = user ?? sessionAccount;
  const shownName = user ? name : name || sessionAccount?.name || "";
  const shownImage = user ? image : image || sessionAccount?.image || "";
  const premium = seesPremium(account);

  useEffect(() => {
    const body = document.body;
    body.setAttribute("data-hide-site-footer", "");
    body.style.position = "";
    body.style.top = "";
    body.style.left = "";
    body.style.right = "";
    body.style.width = "";
    return () => {
      body.removeAttribute("data-hide-site-footer");
    };
  }, []);

  useEffect(() => {
    const target =
      tab === "alerts"
        ? "job-alerts"
        : tab === "settings"
          ? "account-settings"
          : tab === "saved"
            ? "saved-jobs"
            : tab === "documents"
              ? "account-documents"
              : "";
    if (!target) return;
    document.getElementById(target)?.scrollIntoView({ block: "start" });
  }, [tab]);

  useEffect(() => {
    if (searchParams.get("sheet") === "companies") setAlertSheet("companies");
  }, [searchParams]);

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
    const mime = resumeMimeFromName(file.name, file.type || "");
    if (!mime) {
      setResumeMsg("Use a PDF or Word file.");
      return;
    }
    if (file.size > RESUME_MAX_BYTES) {
      setResumeMsg("Résumé must be 5 MB or smaller.");
      return;
    }
    setResumeMsg("");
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
            mimeType: mime,
            size: file.size,
          }),
        },
        accessToken,
      );
      const data = (await response.json()) as { file?: UserFile; error?: string };
      if (!response.ok || !data.file) {
        setResumeMsg(data.error || "Could not save the résumé.");
        return;
      }
      setFiles([data.file]);
      setResumeMsg("Résumé saved.");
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
      const email = (account?.email || "").trim();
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
            body: JSON.stringify({ query: alertQuery, minSalary: alertMinSalary, locations: alertLocationsChosen, workMode: alertWorkMode, tools: alertTools, toolsMatch: alertToolsMatch }),
          },
          accessToken,
        );
      }
      const subRes = await authFetch(
        "/api/alerts/subscribe",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            categories: parseAlertQuery(alertQuery),
            minSalary: alertMinSalary,
            locations: alertLocationsChosen,
            workMode: alertWorkMode,
            tools: alertTools,
            toolsMatch: alertToolsMatch,
          }),
        },
        accessToken,
      );
      const subData = (await subRes.json()) as { subscriber?: SubscriberRow; error?: string; pendingConfirm?: boolean };
      if (!subRes.ok) {
        setAlertMsg(subData.error || "Unable to save alert.");
        return;
      }
      const refresh = await authFetch("/api/subscribers", {}, accessToken);
      const refreshed = (await refresh.json()) as { subscriber?: SubscriberRow | null };
      if (refreshed.subscriber) setSubscriber(refreshed.subscriber);
      setAlertMsg(
        subData.pendingConfirm
          ? "Check your email. Click the confirm link before we send roles."
          : seesPremium(user)
            ? "Alert saved. Instant alerts run until the membership ends."
            : "Alert saved. A free account gets one email on Tuesday.",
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

  const stopFollowing = async (slug: string) => {
    const previous = followed;
    setFollowed((rows) => rows.filter((row) => row.slug !== slug));
    writeLocalSavedCompanies(readLocalSavedCompanies().filter((row) => row.slug !== slug));
    noteCompanySaved(slug, false);
    const response = await authFetch(
      "/api/saved-companies",
      { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug }) },
      accessToken,
    );
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { storage?: string };
      if (body.storage === "missing") return;
      setFollowed(previous);
      noteCompanySaved(slug, true);
    }
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-[#282241]">
      <div className="mx-auto max-w-xl px-4 py-8 sm:px-6 sm:py-10">
          <div className="space-y-4">
            <section className="rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33] sm:p-5">
              <div className="flex items-center gap-4">
                <div className="relative h-16 w-16 shrink-0">
                  <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-[#D5CDE3] bg-white text-lg font-semibold text-[#231F33]">
                    {shownImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={shownImage} alt="" className="h-full w-full object-cover" />
                    ) : (
                      initialsFrom(shownName, account?.email)
                    )}
                  </div>
                  <label htmlFor="cp-avatar-upload" className="absolute -bottom-0.5 -right-0.5 h-6 w-6 cursor-pointer rounded-full bg-[#282241] text-center text-sm leading-6 text-white" title="Upload photo">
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
                <div className="min-w-0 flex-1">
                  <h1 className="text-xl font-semibold tracking-tight text-[#231F33]">Account</h1>
                  {editingName ? (
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      onBlur={handleSaveProfile}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveProfile();
                      }}
                      autoFocus
                      className="mt-1 h-9 w-full rounded-lg border border-[#D5CDE3] px-3 text-sm font-semibold text-[#231F33]"
                    />
                  ) : (
                    <div className="mt-1 flex items-center gap-2">
                      <p className="truncate text-sm font-medium text-[#231F33]">{shownName || "Your name"}</p>
                      <button type="button" onClick={() => setEditingName(true)} className="text-[#5F5A6B] hover:text-[#0F766E]" aria-label="Edit name">
                        ✎
                      </button>
                    </div>
                  )}
                  {account?.email ? <p className="truncate text-sm text-[#5F5A6B]">{account.email}</p> : null}
                  {photoMsg ? <p className="text-xs text-rose-600">{photoMsg}</p> : null}
                  {shownImage ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch("/api/account/avatar", { method: "DELETE" }, accessToken);
                        setImage("");
                      }}
                      className="mt-1 text-xs text-[#5F5A6B] hover:text-[#231F33]"
                    >
                      Remove photo
                    </button>
                  ) : null}
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${premium ? "bg-[#191629] text-[#E5D69E] ring-1 ring-[#BDA66B]" : "bg-[#F1EEF7] text-[#5F5A6B] ring-1 ring-[#D5CDE3]"}`}>
                  {premium ? "Premium" : "Free"}
                </span>
              </div>
            </section>

            <section id="membership" className="scroll-mt-20 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33] sm:p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0F766E]">Membership</p>
              <h2 className="mt-1 text-base font-semibold text-[#231F33]">{premium ? "Premium" : "Free account"}</h2>
              <p className="mt-3 text-sm leading-6 text-[#5F5A6B]">
                {account?.role === "admin"
                  ? "This admin account sees new roles and the same alerts as Premium. There is no separate charge."
                  : premium
                    ? `Premium is ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month or ${formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year. Instant alerts run until the membership ends.${account?.subscriptionStatus ? ` Stripe status: ${account.subscriptionStatus.replace(/_/g, " ")}.` : ""}`
                    : `A free account gets one email on Tuesday. Premium is ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month or ${formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year.`}
              </p>
              <div className="mt-4 rounded-xl border border-[#0D9488] bg-[#F8F7FC] px-3.5 py-3.5 shadow-[0_0_0_1px_#0F766E,0_10px_22px_rgba(15,118,110,0.2)]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">Premium includes</p>
                <ul className="mt-2 space-y-2 text-sm font-medium text-[#231F33]">
                  {[
                    "Every salary is open",
                    "An instant email when a new role matches",
                    "Save and follow companies",
                    "Visible to employers",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <BenefitMark />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              {premium ? (
                user?.hasStripeCustomer ? (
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
                    className={`mt-4 inline-flex h-9 items-center rounded-lg border border-[#D5CDE3] px-3 text-sm font-medium text-[#231F33] hover:border-[#0F766E]`}
                  >
                    {billingBusy ? "Opening…" : "Manage in Stripe"}
                  </button>
                ) : null
              ) : (
                <>
                  <PremiumPlanChoices from="account_plan" layout="cards" className="mt-4" />
                  <p className="mt-2 text-center text-xs text-[#5F5A6B]">Cancel anytime.</p>
                </>
              )}
            </section>

            <section id="job-alerts" className="scroll-mt-20 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33] sm:p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0F766E]">Alerts</p>
              <h2 className="mt-1 text-base font-semibold text-[#231F33]">Email</h2>
              <div className="mt-4 flex items-end gap-1 pl-3" role="tablist" aria-label="Alert sheets">
                {(
                  [
                    { id: "jobs" as const, label: "Jobs" },
                    { id: "companies" as const, label: "Companies" },
                  ]
                ).map((item) => {
                  const active = alertSheet === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      id={`account-alert-tab-${item.id}`}
                      aria-selected={active}
                      aria-controls="account-alert-sheet"
                      onClick={() => setAlertSheet(item.id)}
                      className={[
                        "rounded-t-lg border px-4 pb-2 pt-1.5 text-sm font-semibold",
                        active
                          ? "relative z-10 -mb-px border-[#D5CDE3] border-b-[#F1EEF7] bg-[#F1EEF7] text-[#231F33]"
                          : "mb-px border-[#C4BDD2] bg-[#D9D3E4] text-[#5F5A6B] hover:bg-[#E4DFEC]",
                      ].join(" ")}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <div id="account-alert-sheet" role="tabpanel" aria-labelledby={`account-alert-tab-${alertSheet}`} className="rounded-lg border border-[#D5CDE3] bg-[#F1EEF7] p-4">
              {alertSheet === "companies" ? (
                <div className="space-y-4">
                  <p className="text-sm leading-6 text-[#5F5A6B]">
                    A free account can follow 1 to 3 companies and hears about them in the one Tuesday email. Premium follows with no cap and gets that news instantly. Instant alerts stop when the membership ends. Premium is {formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month or {formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year.
                  </p>
                  {followed.length === 0 ? (
                    <p className="text-sm text-[#231F33]">None followed yet.</p>
                  ) : (
                    <div className="divide-y divide-[#D5CDE3]">
                      {followed.map((company) => (
                        <div key={company.slug} className="flex items-center justify-between gap-3 py-2.5">
                          <p className="min-w-0 truncate text-sm text-[#231F33]">{company.name || company.slug}</p>
                          <button type="button" onClick={() => void stopFollowing(company.slug)} className="shrink-0 text-xs text-[#5F5A6B] hover:text-rose-600">
                            Stop following
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <Link href="/companies" className="inline-flex text-sm font-medium text-[#0F766E]">
                    Browse companies
                  </Link>
                </div>
              ) : (
              <div>
              <ul className="space-y-1.5 text-sm text-[#5F5A6B]">
                <li className="flex items-start gap-2">
                  <BenefitMark />
                  <span>
                    {seesPremium(user)
                      ? "Instant alerts until the membership ends."
                      : "One email on Tuesday."}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <BenefitMark />
                  <span>{account?.email ? `Goes to ${account.email}.` : "Uses the email on this account."}</span>
                </li>
              </ul>
              <div className="mt-4 space-y-4">
                <AlertCategoryPicker
                  selected={parseAlertQuery(alertQuery)}
                  onChange={(next) => setAlertQuery(serializeAlertQuery(next))}
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">Minimum salary</span>
                    <select
                      value={alertMinSalary}
                      onChange={(event) => setAlertMinSalary(Number(event.target.value))}
                      className="mt-1.5 h-11 w-full rounded-lg border border-[#D5CDE3] bg-[#F8F7FC] px-3 text-sm text-[#231F33]"
                    >
                      {ALERT_MIN_SALARIES.map((amount) => (
                        <option key={amount} value={amount}>
                          {amount === 0 ? "Any listed salary" : `$${Math.round(amount / 1000)}k+ a year`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">Work mode</span>
                    <select
                      value={alertWorkMode}
                      onChange={(event) => setAlertWorkMode(event.target.value as AlertWorkMode)}
                      className="mt-1.5 h-11 w-full rounded-lg border border-[#D5CDE3] bg-[#F8F7FC] px-3 text-sm text-[#231F33]"
                    >
                      {ALERT_WORK_MODES.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">Locations</span>
                  <p className="mt-1 text-xs leading-5 text-[#5F5A6B]">Same places as the jobs board. Anywhere includes every location.</p>
                  <div className="mt-1.5 rounded-lg border border-[#D5CDE3] bg-[#F8F7FC] px-3 py-2">
                    <AlertPlacePicker selected={alertLocationsChosen} onChange={setAlertLocationsChosen} />
                  </div>
                </div>
                <AlertToolPicker
                  selected={alertTools}
                  onChange={setAlertTools}
                  label="Tools, optional"
                  matchAll={alertToolsMatch === "all"}
                  onMatchAllChange={(next) => setAlertToolsMatch(next ? "all" : "any")}
                />
                <button
                  type="button"
                  onClick={handleSaveAlert}
                  disabled={alertBusy}
                  className={`inline-flex h-11 w-full items-center justify-center rounded-lg text-sm font-semibold ${accountButton}`}
                >
                  {alertBusy ? "Saving…" : subscriber ? "Save alert" : "Turn on alerts"}
                </button>
                {alertMsg ? <p className="text-sm text-[#5F5A6B]">{alertMsg}</p> : null}
                {subscriber ? (
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <p className="min-w-0 truncate text-[#5F5A6B]">{alertPrefsLabel(parseAlertPrefs(subscriber.preference))}</p>
                    <button type="button" onClick={handleStopEmail} disabled={alertBusy} className="shrink-0 text-[#5F5A6B] hover:text-rose-600">
                      Stop
                    </button>
                  </div>
                ) : null}
                {alerts.length > 0 ? (
                  <div className="border-t border-[#D5CDE3] pt-4">
                    <p className="text-sm font-medium text-[#231F33]">Saved searches</p>
                    <div className="mt-2 divide-y divide-[#D5CDE3]">
                      {alerts.map((row) => (
                        <div key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                          <p className="min-w-0 truncate text-sm text-[#231F33]">{savedSearchLabel(row.query)}</p>
                          <button type="button" onClick={() => handleDeleteAlert(row.id)} className="shrink-0 text-xs text-[#5F5A6B] hover:text-rose-600">
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
              </div>
              )}
              </div>
            </section>

            <section id="account-settings" className="scroll-mt-20 space-y-4 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33] sm:p-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0F766E]">Profile</p>
                <h2 className="mt-1 text-base font-semibold text-[#231F33]">Settings</h2>
              </div>
              {account?.role === "admin" ? <AdminDeskBar /> : null}
              <div className="space-y-3">
                <p className="text-sm font-medium text-[#231F33]">Who can see this profile</p>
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
                {visibility !== "private" && shareToken ? (
                  <p className="text-xs text-[#5F5A6B]">
                    Preview:{" "}
                    <Link href={`/p/${shareToken}`} className="font-medium text-[#0F766E]">
                      Open my public profile
                    </Link>
                  </p>
                ) : null}
                <p className="pt-2 text-sm font-medium text-[#231F33]">About you</p>
                <p className="text-xs text-[#5F5A6B]">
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
                  className={`h-10 w-full px-3 ${accountField}`}
                />
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="What you work on. Tools you like. What you’re looking for next."
                  rows={4}
                  className={`min-h-[6rem] w-full px-3 py-2 ${accountField}`}
                />
                <input
                  value={hobbies}
                  onChange={(e) => setHobbies(e.target.value)}
                  placeholder="Outside work: cycling, chess, cooking…"
                  className={`h-10 w-full px-3 ${accountField}`}
                />
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  disabled={isSaving}
                  className={`h-9 rounded-lg px-4 text-sm font-medium ${accountButton}`}
                >
                  {isSaving ? "Saving…" : "Save profile"}
                </button>
              </div>

              <label className="flex items-start gap-2 border-t border-[#D5CDE3] pt-4 text-sm text-[#5F5A6B]">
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

              <div className="space-y-2 border-t border-[#D5CDE3] pt-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <label className={`inline-flex h-9 cursor-pointer items-center rounded-lg px-3 text-sm font-medium ${accountButton}`}>
                    {isUploading ? "Uploading…" : files[0] ? "Replace résumé" : "Upload résumé"}
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        void handleCvFile(file);
                      }}
                    />
                  </label>
                  <span className="text-xs text-[#5F5A6B]">PDF or Word. 5 MB max.</span>
                </div>
                {files[0] ? <p className="text-sm text-[#231F33]">{files[0].name}</p> : null}
                {resumeMsg ? <p className="text-sm text-[#5F5A6B]">{resumeMsg}</p> : null}
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  className="block h-9 w-full rounded-lg border border-red-200 text-sm text-red-600"
                >
                  Delete account
                </button>
                <p className="text-xs text-[#5F5A6B]">
                  Closing the login does not reset the free listing. We keep the email and company for that quota.
                </p>
              </div>
            </section>

            {tab === "saved" ? (
              <section id="saved-jobs" className="scroll-mt-20 space-y-2 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33] sm:p-5">
                <h2 className="text-base font-semibold text-[#231F33]">Saved jobs</h2>
                {!detailsReady ? null : savedJobRows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#D5CDE3] p-8 text-center">
                    <p className="text-sm text-[#5F5A6B]">No saved roles yet.</p>
                    <Link href="/jobs" className="mt-3 inline-flex text-sm font-medium text-[#0F766E]">
                      Browse jobs
                    </Link>
                  </div>
                ) : (
                  savedJobRows.map(({ jobId, job }) => (
                    job ? (
                      <div key={jobId} className="cp-dark-board">
                        <PublicRoleCard job={job} />
                      </div>
                    ) : (
                      <div key={jobId} className="flex items-center justify-between gap-3 rounded-xl border border-[#D5CDE3] px-4 py-3">
                        <p className="truncate text-sm font-medium text-[#231F33]">{jobId}</p>
                        <button
                          type="button"
                          onClick={() => handleRemoveSaved(jobId)}
                          className="shrink-0 text-xs text-[#5F5A6B] hover:text-red-600"
                        >
                          Remove
                        </button>
                      </div>
                    )
                  ))
                )}
              </section>
            ) : null}

            {tab === "documents" ? (
              <section id="account-documents" className="scroll-mt-20 space-y-3 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33] sm:p-5">
                <h2 className="text-base font-semibold text-[#231F33]">Résumé</h2>
                <p className="text-sm text-[#5F5A6B]">
                  One file. An employer can download it when this profile is visible to them.
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <label className={`inline-flex h-10 cursor-pointer items-center rounded-lg px-4 text-sm font-medium ${accountButton}`}>
                    {isUploading ? "Uploading…" : files[0] ? "Replace résumé" : "Upload résumé"}
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        void handleCvFile(file);
                      }}
                    />
                  </label>
                  <span className="text-xs text-[#5F5A6B]">PDF or Word. 5 MB max.</span>
                </div>
                {files.map((file) => (
                  <div key={file.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#D5CDE3] px-4 py-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#231F33]">{file.name}</div>
                      <div className="text-xs text-[#5F5A6B]">
                        {file.createdAt ? new Date(file.createdAt).toLocaleDateString() : ""}
                      </div>
                    </div>
                    <a href={file.url} target="_blank" rel="noreferrer" className="text-sm text-[#0F766E]">
                      Open
                    </a>
                  </div>
                ))}
              </section>
            ) : null}

            <button
              type="button"
              onClick={() => {
                void signOut();
              }}
              className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-[#D5CDE3] bg-[#F1EEF7] text-sm font-semibold text-[#231F33] hover:border-[#0F766E]"
            >
              Log out
            </button>
          </div>
      </div>
    </div>
  );
};

export default function AccountPage() {
  return (
    <Suspense fallback={<div className="min-h-[calc(100dvh-3.5rem)] bg-[#282241]" />}>
      <AccountPageInner />
    </Suspense>
  );
}
