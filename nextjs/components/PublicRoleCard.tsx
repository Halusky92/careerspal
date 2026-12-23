"use client";

import { useSyncExternalStore } from "react";
import type { Job } from "../types";
import HomePreviewCard from "./HomePreviewCard";

const STORAGE_KEY = "cp_saved_jobs";
const CHANGE = "cp-saved-jobs";

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(CHANGE, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(CHANGE, onStoreChange);
  };
}

function savedSnapshot() {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function useSavedJobs() {
  const raw = useSyncExternalStore(subscribe, savedSnapshot, () => "");
  const toggle = (jobId: string) => {
    let ids: string[] = [];
    try {
      ids = raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      ids = [];
    }
    const next = ids.includes(jobId) ? ids.filter((id) => id !== jobId) : Array.from(new Set([...ids, jobId]));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage can be blocked. The heart still updates in this tab.
    }
    window.dispatchEvent(new Event(CHANGE));
  };
  const isSaved = (jobId: string) => {
    if (!raw) return false;
    try {
      return (JSON.parse(raw) as string[]).includes(jobId);
    } catch {
      return false;
    }
  };
  return { isSaved, toggle };
}

/** The homepage job card, with the same saved-role heart the board uses. */
export default function PublicRoleCard({
  job,
  tight = false,
  onOpen,
  href,
  selected = false,
  hideCompany = false,
}: {
  job: Job;
  tight?: boolean;
  onOpen?: () => void;
  /** Role page on /jobs. Other boards leave this empty and keep the panel button. */
  href?: string;
  selected?: boolean;
  hideCompany?: boolean;
}) {
  const saved = useSavedJobs();

  return (
    <HomePreviewCard
      job={job}
      layout="phone"
      tight={tight}
      href={href}
      isSaved={saved.isSaved(job.id)}
      onToggleSave={() => saved.toggle(job.id)}
      onOpen={onOpen}
      selected={selected}
      hideCompany={hideCompany}
    />
  );
}
