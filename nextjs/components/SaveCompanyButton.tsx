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
  normalizeCompanySlug,
  PENDING_COMPANY_SAVE_KEY,
  readLocalSavedCompanies,
  writeLocalSavedCompanies,
} from "../lib/savedCompanies";

let slugs: string[] = [];
let readyToken: string | null = null;
let inflight: string | null = null;
let generation = 0;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function setSlugs(next: string[]) {
  slugs = next;
  emit();
}

function snapshot() {
  return slugs.join("\n");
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

function rememberLocal(slug: string, name: string | undefined, on: boolean) {
  const current = readLocalSavedCompanies().filter((row) => row.slug !== slug);
  if (on) current.unshift({ slug, name: (name || "").trim() });
  writeLocalSavedCompanies(current);
}

/** Keep hearts in sync when the account page stops a follow. */
export function noteCompanySaved(slug: string, on: boolean) {
  const normalized = normalizeCompanySlug(slug);
  if (!isCompanySlug(normalized)) return;
  generation += 1;
  setSlugs(on ? Array.from(new Set([...slugs, normalized])) : slugs.filter((item) => item !== normalized));
}

export function useSavedCompanies() {
  const { accessToken, loading, profile } = useSupabaseAuth();
  const router = useRouter();
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  const saved = raw ? raw.split("\n").filter(Boolean) : [];

  useEffect(() => {
    if (loading) return;
    if (!accessToken) {
      readyToken = null;
      inflight = null;
      if (slugs.length) setSlugs([]);
      return;
    }
    if (readyToken === accessToken || inflight === accessToken) return;
    const token = accessToken;
    const genAtStart = generation;
    inflight = token;
    let cancel = false;
    void (async () => {
      const res = await authFetch("/api/saved-companies", { cache: "no-store" }, token);
      let list: string[] = [];
      let fromDevice = false;
      if (res.ok) {
        const body = (await res.json()) as { savedCompanies?: { slug?: string; name?: string }[]; storage?: string };
        if (body.storage === "missing") {
          fromDevice = true;
          list = readLocalSavedCompanies().map((row) => row.slug);
        } else {
          list = (body.savedCompanies || [])
            .map((row) => normalizeCompanySlug(row.slug || ""))
            .filter(isCompanySlug);
        }
      }
      const pending = normalizeCompanySlug(readPending());
      if (isCompanySlug(pending)) {
        clearPending();
        if (!list.includes(pending)) {
          const post = await authFetch(
            "/api/saved-companies",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ slug: pending }),
            },
            token,
          );
          const postBody = (await post.json().catch(() => ({}))) as { stored?: boolean; storage?: string; upgrade?: boolean };
          if (post.ok) {
            list = [...list, pending];
            if (postBody.stored === false || postBody.storage === "missing") {
              rememberLocal(pending, pending, true);
            }
          } else if (post.status === 403 || postBody.upgrade) {
            router.push("/upgrade");
          }
        }
      }
      if (cancel || genAtStart !== generation) return;
      inflight = null;
      readyToken = token;
      if (res.ok && !fromDevice) writeLocalSavedCompanies([]);
      setSlugs(list);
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
    const alreadySaved = saved.includes(normalized);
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
      !companyFollowAllowed({ premium: viewerIsPremium(profile), savedCount: saved.length, alreadySaved })
    ) {
      router.push("/upgrade");
      return;
    }
    generation += 1;
    const previous = saved;
    const next = intent.method === "DELETE" ? previous.filter((item) => item !== intent.slug) : [...previous, intent.slug];
    setSlugs(next);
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
      const keptOnDevice = body.stored === false || body.storage === "missing" || /saved_companies|schema cache|does not exist/i.test(body.error || "");
      if (res.ok || keptOnDevice) {
        if (keptOnDevice) rememberLocal(intent.slug, name, intent.method === "POST");
        else if (intent.method === "DELETE") rememberLocal(intent.slug, name, false);
        return;
      }
      setSlugs(previous);
      if (res.status === 403 || body.upgrade) router.push("/upgrade");
    });
  };

  return {
    isSaved: (slug: string) => saved.includes(normalizeCompanySlug(slug)),
    toggle,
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
