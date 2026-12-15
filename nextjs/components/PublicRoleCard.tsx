"use client";

import { useSyncExternalStore } from "react";
import type { Job } from "../types";
import HomePreviewCard from "./HomePreviewCard";

const STORAGE_KEY = "cp_saved_jobs";
const CHANGE = "cp-saved-jobs";

function readSaved(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(CHANGE, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(CHANGE, onStoreChange);
  };
}

/** The homepage job card, with the same saved-role heart the board uses. */
export default function PublicRoleCard({ job, tight = false }: { job: Job; tight?: boolean }) {
  const saved = useSyncExternalStore(
    subscribe,
    () => readSaved().includes(job.id),
    () => false,
  );

  const toggle = () => {
    const ids = readSaved();
    const next = saved ? ids.filter((id) => id !== job.id) : Array.from(new Set([...ids, job.id]));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage can be blocked. The heart still updates in this tab.
    }
    window.dispatchEvent(new Event(CHANGE));
  };

  return <HomePreviewCard job={job} layout="phone" tight={tight} isSaved={saved} onToggleSave={toggle} />;
}
