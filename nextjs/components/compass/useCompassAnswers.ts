"use client";

import { useCallback, useEffect, useState } from "react";
import {
  COMPASS_STORAGE_KEY,
  emptyCompassAnswers,
  parseCompassAnswers,
  serializeCompassAnswers,
  type CompassAnswers,
} from "../../lib/compass";

export function useCompassAnswers() {
  const [answers, setAnswers] = useState<CompassAnswers>(emptyCompassAnswers);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setAnswers(parseCompassAnswers(localStorage.getItem(COMPASS_STORAGE_KEY)));
    } catch {
      setAnswers(emptyCompassAnswers());
    }
    setReady(true);
  }, []);

  const save = useCallback((next: CompassAnswers) => {
    const parsed = parseCompassAnswers(next);
    setAnswers(parsed);
    try {
      localStorage.setItem(COMPASS_STORAGE_KEY, serializeCompassAnswers(parsed));
    } catch {
      // The search still works for this visit when storage is blocked.
    }
  }, []);

  return { answers, ready, save };
}
