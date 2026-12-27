"use client";

import { useEffect } from "react";
import { useSignupPrompt } from "./SignupPromptProvider";
import type { SignupPromptEntry } from "../lib/signupPrompt";

export default function SignupPromptSeed({ entry }: { entry: SignupPromptEntry }) {
  const { setEntry } = useSignupPrompt();
  const key = JSON.stringify(entry);
  useEffect(() => {
    setEntry(JSON.parse(key) as SignupPromptEntry);
    return () => setEntry(null);
  }, [key, setEntry]);
  return null;
}
