"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import SaveRoleButton from "./SaveRoleButton";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import {
  companySaveIntent,
  FREE_COMPANY_SAVE_LIMIT,
  isCompanySlug,
  normalizeCompanySlug,
  PENDING_COMPANY_SAVE_KEY,
} from "../lib/savedCompanies";

let slugs: string[] = [];
let paidKnown: boolean | null = null;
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

export function rememberSavedCompany(slug: string, saved: boolean) {
  const normalized = normalizeCompanySlug(slug);
  if (!isCompanySlug(normalized)) return;
  const without = slugs.filter((item) => item !== normalized);
  setSlugs(saved ? [...without, normalized] : without);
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
      paidKnown = null;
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
        const body = (await res.json()) as { savedCompanies?: { slug?: string }[]; paid?: boolean };
        list = (body.savedCompanies || [])
          .map((row) => normalizeCompanySlug(row.slug || ""))
          .filter(isCompanySlug);
        paidKnown = typeof body.paid === "boolean" ? body.paid : null;
      }
      const pending = normalizeCompanySlug(readPending());
      if (isCompanySlug(pending)) {
        clearPending();
        if (!list.includes(pending)) {
          const addingPastFreeCap = paidKnown === false && list.length >= FREE_COMPANY_SAVE_LIMIT;
          if (addingPastFreeCap) {
            if (!cancel) router.push("/upgrade");
          } else {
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
            else if (post.status === 403) {
              const denied = (await post.json().catch(() => null)) as { code?: string } | null;
              if (denied?.code === "company_limit" && !cancel) router.push("/upgrade");
            }
          }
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
  }, [accessToken, loading, router]);

  const toggle = (slug: string) => {
    if (loading) return;
    const returnTo = typeof window === "undefined" ? "/companies" : `${window.location.pathname}${window.location.search}`;
    const intent = companySaveIntent({
      signedIn: Boolean(accessToken),
      slug,
      saved: saved.includes(normalizeCompanySlug(slug)),
      returnTo,
      paid: paidKnown === null ? undefined : paidKnown,
      savedCount: saved.length,
    });
    if (intent.kind === "sign-in") {
      writePending(intent.pendingSlug);
      router.push(intent.href);
      return;
    }
    if (intent.kind === "upgrade") {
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
    ).then(async (res) => {
      if (res.ok) return;
      setSlugs(previous);
      if (res.status !== 403) return;
      const body = (await res.json().catch(() => null)) as { code?: string } | null;
      if (body?.code === "company_limit") router.push("/upgrade");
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
