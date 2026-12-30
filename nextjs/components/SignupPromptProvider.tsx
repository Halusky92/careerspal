"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import HomeCardModal from "./HomeCardModal";
import { useSupabaseAuth } from "./Providers";
import { signupPromptEntry, signupPromptFromPath, type SignupPromptEntry } from "../lib/signupPrompt";

type SignupPromptContextValue = {
  entry: SignupPromptEntry | null;
  promptOpen: boolean;
  setEntry: (entry: SignupPromptEntry | null) => void;
  openPrompt: (entry?: SignupPromptEntry | null) => boolean;
};

const SignupPromptContext = createContext<SignupPromptContextValue>({
  entry: null,
  promptOpen: false,
  setEntry: () => {},
  openPrompt: () => false,
});

export function useSignupPrompt() {
  return useContext(SignupPromptContext);
}

export default function SignupPromptProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const { accessToken, user, profile, loading } = useSupabaseAuth();
  const [override, setOverride] = useState<SignupPromptEntry | null>(null);
  const [open, setOpen] = useState(false);
  const pathEntry = useMemo(() => signupPromptFromPath(pathname), [pathname]);
  const entry = override || pathEntry;
  const signedIn = Boolean(accessToken || user || profile?.email);
  const pathRef = useRef(pathname);

  useEffect(() => {
    if (pathRef.current === pathname) return;
    pathRef.current = pathname;
    setOverride(null);
    setOpen(false);
  }, [pathname]);

  const closePrompt = useCallback(() => setOpen(false), []);

  const openPrompt = useCallback(
    (next?: SignupPromptEntry | null) => {
      if (loading || signedIn) return false;
      const chosen = next || override || pathEntry;
      if (!chosen) return false;
      if (next) setOverride(next);
      setOpen(true);
      return true;
    },
    [loading, override, pathEntry, signedIn],
  );

  const value = useMemo(
    () => ({
      entry,
      promptOpen: open,
      setEntry: setOverride,
      openPrompt,
    }),
    [entry, open, openPrompt],
  );

  return (
    <SignupPromptContext.Provider value={value}>
      {children}
      <HomeCardModal
        open={open}
        onClose={closePrompt}
        entry={entry || signupPromptEntry({ source: "home" })}
      />
    </SignupPromptContext.Provider>
  );
}
