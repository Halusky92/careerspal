"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { authFetch } from "../../lib/authFetch";
import {
  COMPASS_STORAGE_KEY,
  emptyCompassAnswers,
  parseCompassAnswers,
  serializeCompassAnswers,
  type CompassAnswers,
} from "../../lib/compass";
import { COMPASS_ACCOUNT_KEY } from "../../lib/searchTabs";

function readStoredAnswers(): string | null {
  try {
    return localStorage.getItem(COMPASS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredAnswers(serialized: string) {
  try {
    localStorage.setItem(COMPASS_STORAGE_KEY, serialized);
    localStorage.setItem(COMPASS_ACCOUNT_KEY, "1");
  } catch {
    // The search still works for this visit when storage is blocked.
  }
}

export function useCompassAnswers(accessToken?: string | null) {
  const [answers, setAnswers] = useState<CompassAnswers>(emptyCompassAnswers);
  const [ready, setReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const answersRef = useRef(answers);
  const editedDuringPull = useRef(false);
  answersRef.current = answers;

  useEffect(() => {
    const stored = readStoredAnswers();
    setAnswers(parseCompassAnswers(stored));
    setReady(true);
  }, []);

  const save = useCallback((next: CompassAnswers) => {
    const parsed = parseCompassAnswers(next);
    editedDuringPull.current = true;
    setAnswers(parsed);
    writeStoredAnswers(serializeCompassAnswers(parsed));
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!accessToken) {
      setProfileReady(false);
      return;
    }
    let cancelled = false;
    setProfileReady(false);
    editedDuringPull.current = false;
    const sync = async () => {
      const local = readStoredAnswers();
      if (!local) {
        try {
          const response = await authFetch("/api/account", {}, accessToken);
          if (!response.ok || cancelled || editedDuringPull.current) return;
          const data = (await response.json()) as { user?: { compassAnswers?: string | null } };
          const remote = data.user?.compassAnswers;
          if (remote && !cancelled && !editedDuringPull.current) {
            const parsed = parseCompassAnswers(remote);
            setAnswers(parsed);
            writeStoredAnswers(serializeCompassAnswers(parsed));
          }
        } catch {
          // Local answers still stand when the profile cannot be read.
        }
      }
      if (!cancelled) setProfileReady(true);
    };
    void sync();
    return () => {
      cancelled = true;
    };
  }, [ready, accessToken]);

  useEffect(() => {
    if (!ready || !accessToken || !profileReady) return;
    const timer = window.setTimeout(() => {
      void authFetch(
        "/api/account",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ compassAnswers: serializeCompassAnswers(answersRef.current) }),
        },
        accessToken,
      ).catch(() => {
        // The device copy remains when the profile column is not available yet.
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [answers, ready, accessToken, profileReady]);

  return { answers, ready, save };
}
