"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Compass from "./Compass";
import { HOME_CARD_COMPASS_HREF } from "../lib/homeCardOpen";
import { trackFunnel } from "../lib/funnelTrack";
import { applySignupPromptPrefill, signupPromptEntry, type SignupPromptEntry } from "../lib/signupPrompt";

/** Same portraits already used as CareersPal faces. */
const FACES = ["/upgrade-faces/woman-glasses.jpg", "/upgrade-faces/woman.jpg", "/upgrade-faces/man.jpg", "/upgrade-faces/woman-blonde-glasses.jpg"] as const;

function Stars() {
  return (
    <span className="inline-flex gap-0.5 text-[#22c55e]" aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <svg key={index} viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
          <path d="M10 1.8l2.1 4.7 5.1.6-3.8 3.4.9 5-4.3-2.5L5.7 15.5l.9-5L2.8 7.1l5.1-.6L10 1.8z" />
        </svg>
      ))}
    </span>
  );
}

export default function HomeCardModal({
  open,
  onClose,
  entry,
}: {
  open: boolean;
  onClose: () => void;
  entry?: SignupPromptEntry | null;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const viewed = useRef(false);
  const copy = entry || signupPromptEntry({ source: "home" });

  useEffect(() => {
    if (!open) {
      viewed.current = false;
      return;
    }
    if (!viewed.current) {
      viewed.current = true;
      trackFunnel("signup_modal_view", { from: copy.source });
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [copy.source, open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center px-4 py-6">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-[#120f1c]/70"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 w-full max-w-[22.5rem] rounded-2xl border border-white/10 bg-[#302943] px-5 pb-5 pt-4 text-center shadow-[0_24px_60px_rgba(8,6,18,0.45)]"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
        >
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
          </svg>
        </button>
        <div className="mt-2 flex items-center justify-center gap-3">
          <div className="flex -space-x-2">
            {FACES.map((src) => (
              <img
                key={src}
                src={src}
                alt=""
                className="h-9 w-9 rounded-full object-cover ring-2 ring-[#302943]"
              />
            ))}
          </div>
          <Stars />
        </div>
        <h2 id={titleId} className="mt-4 text-xl font-semibold tracking-tight text-white">
          {copy.title}
        </h2>
        <p className="mt-2 text-sm leading-5 text-white/80">
          {copy.body}
        </p>
        <Link
          href={HOME_CARD_COMPASS_HREF}
          onClick={() => {
            trackFunnel("signup_started", { from: "signup_modal" });
            if (entry) applySignupPromptPrefill(entry);
            onClose();
          }}
          className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-700"
        >
          <Compass className="h-4 w-4" />
          {copy.button}
        </Link>
      </div>
    </div>,
    document.body,
  );
}
