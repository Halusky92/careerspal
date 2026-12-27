"use client";

import { useEffect, useState } from "react";
import {
  PREMIUM_FEATURE_COPY,
  premiumFeature,
  rememberPremiumFeature,
  type PremiumFeature,
} from "../lib/premiumApplyJob";

export default function PremiumFeatureContext({ initial = "" }: { initial?: string }) {
  const [feature, setFeature] = useState<PremiumFeature | "">(premiumFeature(initial));

  useEffect(() => {
    const next = premiumFeature(new URLSearchParams(window.location.search).get("feature")) || premiumFeature(initial);
    if (!next) return;
    rememberPremiumFeature(next);
    setFeature(next);
  }, [initial]);

  if (!feature || feature === "apply") return null;
  const copy = PREMIUM_FEATURE_COPY[feature];
  return (
    <aside className="cp-premium-fact mx-auto mb-8 max-w-3xl rounded-lg px-5 py-4 text-left" aria-label={copy.title}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6ee7b7]">{copy.label}</p>
      <p className="mt-2 text-lg font-semibold tracking-tight text-white">{copy.title}</p>
      <p className="mt-1 text-sm leading-5 text-white/80">{copy.text}</p>
    </aside>
  );
}
