"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type HomeBoardMotionState = {
  loading: boolean;
  personalized: boolean;
};

type HomeBoardMotionValue = {
  motion: HomeBoardMotionState;
  setMotion: (next: HomeBoardMotionState) => void;
};

const HomeBoardMotionContext = createContext<HomeBoardMotionValue | null>(null);

export default function HomeBoardMotion({ children }: { children: ReactNode }) {
  const [motion, setMotionState] = useState<HomeBoardMotionState>({ loading: false, personalized: false });
  const setMotion = useCallback((next: HomeBoardMotionState) => {
    setMotionState((prev) =>
      prev.loading === next.loading && prev.personalized === next.personalized ? prev : next,
    );
  }, []);
  const value = useMemo(() => ({ motion, setMotion }), [motion, setMotion]);
  return <HomeBoardMotionContext.Provider value={value}>{children}</HomeBoardMotionContext.Provider>;
}

export function useHomeBoardMotion() {
  return useContext(HomeBoardMotionContext);
}
