"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import SaveRoleButton from "./SaveRoleButton";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import { companySaveIntent, isCompanySlug, normalizeCompanySlug, PENDING_COMPANY_SAVE_KEY } from "../lib/savedCompanies";

let slugs: string[] = [];
let readyToken: string | null = null;
let inflight: string | null = null;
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

export function useSavedCompanies() {
  const { accessToken, loading } = useSupabaseAuth();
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
    inflight = token;
    let cancel = false;
    void (async () => {
      const res = await authFetch("/api/saved-companies", { cache: "no-store" }, token);
      let list: string[] = [];
      if (res.ok) {
        const body = (await res.json()) as { savedCompanies?: { slug?: string }[] };
        list = (body.savedCompanies || [])
          .map((row) => normalizeCompanySlug(row.slug || ""))
          .filter(isCompanySlug);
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
          if (post.ok) list = [...list, pending];
        }
      }
      if (cancel) return;
      inflight = null;
      readyToken = token;
      setSlugs(list);
    })();
    return () => {
      cancel = true;
    };
  }, [accessToken, loading]);

  const toggle = (slug: string) => {
    if (loading) return;
    const returnTo = typeof window === "undefined" ? "/companies" : `${window.location.pathname}${window.location.search}`;
    const intent = companySaveIntent({
      signedIn: Boolean(accessToken),
      slug,
      saved: saved.includes(normalizeCompanySlug(slug)),
      returnTo,
    });
    if (intent.kind === "sign-in") {
      writePending(intent.pendingSlug);
      router.push(intent.href);
      return;
    }
    if (intent.kind !== "persist" || !accessToken) return;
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
    ).then((res) => {
      if (!res.ok) setSlugs(previous);
    });
  };

  return {
    isSaved: (slug: string) => saved.includes(normalizeCompanySlug(slug)),
    toggle,
  };
}

export default function SaveCompanyButton({ slug, className = "" }: { slug: string; className?: string }) {
  const saved = useSavedCompanies();
  return (
    <span className={className}>
      <SaveRoleButton noun="company" isSaved={saved.isSaved(slug)} onToggle={() => saved.toggle(slug)} />
    </span>
  );
}
