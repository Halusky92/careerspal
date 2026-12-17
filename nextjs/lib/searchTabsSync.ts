"use client";

import { authFetch } from "./authFetch";
import { COMPASS_STORAGE_KEY, parseCompassAnswers, type CompassAnswers } from "./compass";
import {
  COMPASS_ACCOUNT_KEY,
  searchTabsFromRow,
  type SearchTabFilters,
  type SearchTabId,
  type SearchTabsRecord,
} from "./searchTabs";

const CACHE_PREFIX = "cp_search_tabs:";

export function readSearchTabCache(userId: string): SearchTabsRecord | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    return searchTabsFromRow(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function writeSearchTabCache(userId: string, record: SearchTabsRecord) {
  if (typeof window === "undefined" || !userId) return;
  try {
    localStorage.setItem(`${CACHE_PREFIX}${userId}`, JSON.stringify(record));
  } catch {
    // The board still shows this visit when storage is blocked.
  }
}

async function readTabs(response: Response): Promise<SearchTabsRecord | null> {
  if (!response.ok) return null;
  const data = (await response.json()) as { tabs?: unknown };
  return searchTabsFromRow(data.tabs ?? null);
}

export async function fetchSearchTabs(accessToken: string): Promise<SearchTabsRecord | null> {
  try {
    const response = await authFetch("/api/search-tabs", {}, accessToken);
    return await readTabs(response);
  } catch {
    return null;
  }
}

async function patchSearchTabs(accessToken: string, body: unknown): Promise<SearchTabsRecord | null> {
  try {
    const response = await authFetch(
      "/api/search-tabs",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      accessToken,
    );
    return await readTabs(response);
  } catch {
    return null;
  }
}

/** The latest Compass answers should be stored on the account the next time /jobs loads. */
export function markCompassSearchPending() {
  if (typeof window === "undefined") return;
  try {
    if (!localStorage.getItem(COMPASS_STORAGE_KEY)) return;
    localStorage.setItem(COMPASS_ACCOUNT_KEY, "1");
  } catch {
    // The jobs page still shows this visit from the address.
  }
}

/** Compass answers waiting to be stored on the account. Null when there is nothing new. */
export function readPendingCompassAnswers(): CompassAnswers | null {
  if (typeof window === "undefined") return null;
  try {
    if (localStorage.getItem(COMPASS_ACCOUNT_KEY) !== "1") return null;
    return parseCompassAnswers(localStorage.getItem(COMPASS_STORAGE_KEY));
  } catch {
    return null;
  }
}

let compassPush: Promise<SearchTabsRecord | null> | null = null;

async function commitCompassSearch(accessToken: string): Promise<SearchTabsRecord | null> {
  let saved: SearchTabsRecord | null = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let pending = false;
    let raw: string | null = null;
    try {
      pending = localStorage.getItem(COMPASS_ACCOUNT_KEY) === "1";
      raw = localStorage.getItem(COMPASS_STORAGE_KEY);
    } catch {
      return saved;
    }
    if (!pending) return saved;
    const next = await patchSearchTabs(accessToken, { op: "compass", answers: parseCompassAnswers(raw) });
    if (!next) return saved;
    saved = next;
    let latest: string | null = null;
    try {
      latest = localStorage.getItem(COMPASS_STORAGE_KEY);
    } catch {
      return saved;
    }
    if (latest !== raw) continue;
    try {
      localStorage.removeItem(COMPASS_ACCOUNT_KEY);
    } catch {
      // The next visit will try the same answers again.
    }
    return saved;
  }
  return saved;
}

/** Sends the Compass answers stored on this device. No flag means there is nothing new to send. */
export function pushCompassSearchTab(accessToken: string, depth = 0): Promise<SearchTabsRecord | null> {
  if (typeof window === "undefined" || !accessToken) return Promise.resolve(null);
  if (!compassPush) {
    compassPush = commitCompassSearch(accessToken).finally(() => {
      compassPush = null;
    });
  }
  return compassPush.then((saved) => {
    if (depth >= 3) return saved;
    try {
      if (localStorage.getItem(COMPASS_ACCOUNT_KEY) === "1") return pushCompassSearchTab(accessToken, depth + 1);
    } catch {
      return saved;
    }
    return saved;
  });
}

export function saveSearchTabRequest(accessToken: string, tab: SearchTabId, filters: SearchTabFilters) {
  return patchSearchTabs(accessToken, { op: "save", tab, filters });
}

export function addSearchTabRequest(accessToken: string) {
  return patchSearchTabs(accessToken, { op: "add" });
}

export function writeJobsTabParam(tab: SearchTabId | null) {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  if (tab) params.set("tab", tab);
  else params.delete("tab");
  const qs = params.toString();
  const next = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
  const here = `${window.location.pathname}${window.location.search}`;
  if (here === next) return;
  window.history.replaceState(null, "", next);
}
