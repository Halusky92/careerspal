"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { authFetch } from "../../lib/authFetch";
import {
  emptyCompassAnswers,
  parseCompassAnswers,
  serializeCompassAnswers,
  type CompassAnswers,
} from "../../lib/compass";
import {
  applyCompassAccountState,
  compassAccountHasState,
  parseCompassAccount,
  readCompassAccountPayload,
  readCompassProgress,
  readStoredCompassAnswers,
  writeStoredCompassAnswers,
} from "../../lib/compassStore";
import { COMPASS_ACCOUNT_KEY } from "../../lib/searchTabs";

function readStoredAnswers(): string | null {
  try {
    return readStoredCompassAnswers() || null;
  } catch {
    return null;
  }
}

function writeStoredAnswers(serialized: string) {
  try {
    writeStoredCompassAnswers(serialized);
    localStorage.setItem(COMPASS_ACCOUNT_KEY, "1");
  } catch {
    // The search still works for this visit when storage is blocked.
  }
}

async function patchAccountCompass(accessToken: string, payload: string) {
  await authFetch(
    "/api/account",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ compassAnswers: payload }),
    },
    accessToken,
  );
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
      const localPayload = readCompassAccountPayload();
      try {
        const response = await authFetch("/api/account", {}, accessToken);
        if (!response.ok || cancelled || editedDuringPull.current) {
          if (!cancelled) setProfileReady(true);
          return;
        }
        const data = (await response.json()) as { user?: { compassAnswers?: string | null; name?: string | null } };
        const remote = data.user?.compassAnswers || "";
        const remoteHasState = compassAccountHasState(remote);
        const localHasState = Boolean(local) || compassAccountHasState(localPayload);
        if (!cancelled && !editedDuringPull.current) {
          if (!localHasState && remoteHasState) {
            const restored = applyCompassAccountState(remote);
            setAnswers(restored.answers);
            writeStoredAnswers(serializeCompassAnswers(restored.answers));
          } else if (localHasState && !remoteHasState) {
            await patchAccountCompass(accessToken, localPayload);
          } else if (localHasState && remoteHasState) {
            const remoteState = parseCompassAccount(remote);
            const localAt = readCompassProgress()?.savedAt || 0;
            const remoteAt = remoteState.progress?.savedAt || 0;
            if (remoteAt > localAt) {
              const restored = applyCompassAccountState(remote);
              setAnswers(restored.answers);
              writeStoredAnswers(serializeCompassAnswers(restored.answers));
            } else {
              await patchAccountCompass(accessToken, localPayload);
            }
          }
        }
      } catch {
        // Local answers still stand when the profile cannot be read.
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
      void patchAccountCompass(accessToken, readCompassAccountPayload()).catch(() => {
        // The device copy remains when the profile column is not available yet.
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [answers, ready, accessToken, profileReady]);

  return { answers, ready, save, accountReady: !accessToken || profileReady };
}
