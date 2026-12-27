"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import SaveRoleButton from "./SaveRoleButton";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import {
  companyFollowAllowed,
  companySaveIntent,
  isCompanySlug,
  nextSavedCompanies,
  normalizeCompanySlug,
  PENDING_COMPANY_SAVE_KEY,
  readLocalSavedCompanies,
  savedCompaniesFromAccount,
  writeLocalSavedCompanies,
  type LocalSavedCompany,
  type SavedCompanySource,
} from "../lib/savedCompanies";

let rows: LocalSavedCompany[] = [];
let ready = false;
let source: SavedCompanySource | "unknown" = "unknown";
let readyToken: string | null = null;
let inflight: string | null = null;
let generation = 0;
const listeners = new Set<() => void>();
const EMPTY_SNAPSHOT = '{"companies":[],"ready":false,"source":"unknown"}';
let snapshotCache = EMPTY_SNAPSHOT;

function emit() {
  listeners.forEach((listener) => listener());
}

function publish(next: LocalSavedCompany[], nextReady = ready, nextSource: SavedCompanySource | "unknown" = source) {
  rows = next;
  ready = nextReady;
  source = nextSource;
  snapshotCache = JSON.stringify({ companies: rows, ready, source });
  emit();
}

function snapshot() {
  return snapshotCache;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readPending() {
  try {
    return sessionStorage.getItem(PENDING_COMPANY_SAVE_KEY) || "";
  } catch {
    return "";
  }
}

function writePending(slug: string) {
  try {
    sessionStorage.setItem(PENDING_COMPANY_SAVE_KEY, slug);
  } catch {
    // Storage can be blocked. The guest still goes to sign in.
  }
}

function clearPending() {
  try {
    sessionStorage.removeItem(PENDING_COMPANY_SAVE_KEY);
  } catch {
    // ignore
  }
}

function viewerIsPremium(profile: { role?: string | null; premiumUntil?: string | null; subscriptionStatus?: string | null } | null) {
  if (profile?.role === "admin") return true;
  const until = profile?.premiumUntil ? Date.parse(profile.premiumUntil) : 0;
  if (Number.isFinite(until) && until > Date.now()) return true;
  const status = profile?.subscriptionStatus || "";
  return (status === "active" || status === "trialing") && !profile?.premiumUntil;
}

function keptOnDevice(body: { stored?: boolean; storage?: string; error?: string }) {
  return body.stored === false || body.storage === "missing" || /saved_companies|schema cache|does not exist/i.test(body.error || "");
}

/** Keep hearts in sync when the account page stops a follow. */
export function noteCompanySaved(slug: string, on: boolean) {
  const normalized = normalizeCompanySlug(slug);
  if (!isCompanySlug(normalized)) return;
  generation += 1;
  publish(nextSavedCompanies(rows, normalized, "", on));
}

export function useSavedCompanies() {
  const { accessToken, loading, profile } = useSupabaseAuth();
  const router = useRouter();
  const raw = useSyncExternalStore(subscribe, snapshot, () => EMPTY_SNAPSHOT);
  const view = JSON.parse(raw) as { companies: LocalSavedCompany[]; ready: boolean; source: SavedCompanySource | "unknown" };

  useEffect(() => {
    if (loading) return;
    if (!accessToken) {
      readyToken = null;
      inflight = null;
      publish([], true, "unknown");
      return;
    }
    if (readyToken === accessToken || inflight === accessToken) return;
    const token = accessToken;
    const genAtStart = generation;
    inflight = token;
    let cancel = false;
    void (async () => {
      const res = await authFetch("/api/saved-companies", { cache: "no-store" }, token);
      let resolved = { companies: [] as LocalSavedCompany[], source: "account" as SavedCompanySource };
      if (res.ok) {
        const body = (await res.json()) as { savedCompanies?: { slug?: string; name?: string }[]; storage?: string };
        resolved = savedCompaniesFromAccount(body);
      }
      const pending = normalizeCompanySlug(readPending());
      if (isCompanySlug(pending)) {
        clearPending();
        if (!resolved.companies.some((row) => row.slug === pending)) {
          const post = await authFetch(
            "/api/saved-companies",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ slug: pending }),
            },
            token,
          );
          const postBody = (await post.json().catch(() => ({}))) as { stored?: boolean; storage?: string; upgrade?: boolean; error?: string };
          if (post.ok) {
            const onDevice = keptOnDevice(postBody);
            const base = onDevice ? readLocalSavedCompanies() : resolved.companies;
            resolved = {
              source: onDevice ? "device" : "account",
              companies: nextSavedCompanies(base, pending, "", true),
            };
            if (onDevice) writeLocalSavedCompanies(resolved.companies);
          } else if (post.status === 403 || postBody.upgrade) {
            router.push("/upgrade?feature=alerts");
          }
        }
      }
      if (resolved.source === "account") {
        const extras = readLocalSavedCompanies().filter((row) => !resolved.companies.some((item) => item.slug === row.slug));
        for (const row of extras) {
          if (cancel || genAtStart !== generation) return;
          const post = await authFetch(
            "/api/saved-companies",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ slug: row.slug }),
            },
            token,
          );
          const postBody = (await post.json().catch(() => ({}))) as { stored?: boolean; storage?: string; upgrade?: boolean; error?: string };
          if (post.ok && !keptOnDevice(postBody)) {
            resolved = { source: "account", companies: nextSavedCompanies(resolved.companies, row.slug, row.name, true) };
            continue;
          }
          if (keptOnDevice(postBody)) {
            resolved = savedCompaniesFromAccount({ storage: "missing" });
          }
          break;
        }
      }
      if (cancel || genAtStart !== generation) return;
      inflight = null;
      readyToken = token;
      if (res.ok && resolved.source === "account") {
        const onAccount = new Set(resolved.companies.map((row) => row.slug));
        const leftover = readLocalSavedCompanies().filter((row) => !onAccount.has(row.slug));
        writeLocalSavedCompanies(leftover);
        if (leftover.length) {
          resolved = { source: "account", companies: [...leftover, ...resolved.companies] };
        }
      }
      publish(resolved.companies, true, resolved.source);
    })();
    return () => {
      cancel = true;
      if (inflight === token) inflight = null;
    };
  }, [accessToken, loading, router]);

  const toggle = (slug: string, name?: string) => {
    if (loading) return;
    const returnTo = typeof window === "undefined" ? "/companies" : `${window.location.pathname}${window.location.search}`;
    const normalized = normalizeCompanySlug(slug);
    const alreadySaved = rows.some((row) => row.slug === normalized);
    const intent = companySaveIntent({
      signedIn: Boolean(accessToken),
      slug,
      saved: alreadySaved,
      returnTo,
    });
    if (intent.kind === "sign-in") {
      writePending(intent.pendingSlug);
      router.push(intent.href);
      return;
    }
    if (intent.kind !== "persist" || !accessToken) return;
    if (
      intent.method === "POST" &&
      !companyFollowAllowed({ premium: viewerIsPremium(profile), savedCount: rows.length, alreadySaved })
    ) {
      router.push("/upgrade?feature=alerts");
      return;
    }
    generation += 1;
    const previous = rows;
    const previousSource = source;
    const next = nextSavedCompanies(previous, intent.slug, name, intent.method === "POST");
    const writingDevice = previousSource !== "account";
    if (writingDevice) writeLocalSavedCompanies(next);
    publish(next, true, writingDevice ? "device" : previousSource);
    void authFetch(
      "/api/saved-companies",
      {
        method: intent.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: intent.slug }),
      },
      accessToken,
    ).then(async (res) => {
      const body = (await res.json().catch(() => ({}))) as { error?: string; stored?: boolean; storage?: string; upgrade?: boolean };
      if (res.ok || keptOnDevice(body)) {
        if (keptOnDevice(body)) {
          writeLocalSavedCompanies(next);
          publish(next, true, "device");
          return;
        }
        writeLocalSavedCompanies(readLocalSavedCompanies().filter((row) => row.slug !== intent.slug));
        publish(next, true, "account");
        return;
      }
      publish(previous, true, previousSource);
      if (writingDevice) writeLocalSavedCompanies(previous);
      if (res.status === 403 || body.upgrade) router.push("/upgrade?feature=alerts");
    });
  };

  const remove = (slug: string, name?: string) => {
    if (!rows.some((row) => row.slug === normalizeCompanySlug(slug))) return;
    toggle(slug, name);
  };

  return {
    companies: view.companies,
    ready: view.ready,
    source: view.source,
    isSaved: (slug: string) => view.companies.some((row) => row.slug === normalizeCompanySlug(slug)),
    toggle,
    remove,
  };
}

export default function SaveCompanyButton({
  slug,
  name,
  className = "",
}: {
  slug: string;
  name?: string;
  className?: string;
}) {
  const saved = useSavedCompanies();
  return (
    <span className={className}>
      <SaveRoleButton noun="company" isSaved={saved.isSaved(slug)} onToggle={() => saved.toggle(slug, name)} />
    </span>
  );
}
