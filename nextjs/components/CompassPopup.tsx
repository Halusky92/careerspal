"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Compass from "./Compass";
import {
  COMPASS_POPUP_BUTTON,
  COMPASS_POPUP_COMPASS_HREF,
  COMPASS_POPUP_COPY,
  COMPASS_POPUP_FACES,
  COMPASS_POPUP_TRUST,
  type CompassPopupPage,
} from "../lib/compassPopup";

export default function CompassPopup({
  page,
  onClose,
  onFindMatches,
}: {
  page: CompassPopupPage;
  onClose: () => void;
  onFindMatches: () => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const copy = COMPASS_POPUP_COPY[page];
  const jobPage = page === "job";

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      data-compass-popup={page}
      className={`pointer-events-none fixed z-[80] ${
        jobPage
          ? "inset-x-3 bottom-[5.5rem] lg:inset-0 lg:flex lg:items-center lg:justify-center lg:p-4"
          : "left-3 right-[7rem] bottom-3 lg:inset-0 lg:flex lg:items-center lg:justify-center lg:p-4"
      }`}
    >
      <div
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        className="pointer-events-auto relative w-full rounded-2xl border border-white/10 bg-[#302943] px-3.5 pb-3 pt-2.5 text-left shadow-[0_18px_40px_rgba(8,6,18,0.45)] lg:w-[350px]"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
        >
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
          </svg>
        </button>
        <div className="flex items-start gap-2 pr-8">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#C4B5FD]/15 text-[#C4B5FD] lg:h-8 lg:w-8">
            <Compass className="h-4 w-4 lg:h-5 lg:w-5" />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="text-[14px] font-semibold leading-5 tracking-tight text-white lg:text-[15px]">
              {copy.title}
            </h2>
            <p className="mt-0.5 text-[12px] leading-4 text-white/80 lg:mt-1 lg:text-[13px] lg:leading-5">{copy.body}</p>
          </div>
        </div>
        <Link
          href={COMPASS_POPUP_COMPASS_HREF}
          onClick={onFindMatches}
          className="mt-2.5 inline-flex h-9 w-full items-center justify-center rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white transition-colors duration-200 hover:bg-[#0D9488] lg:h-10"
        >
          {COMPASS_POPUP_BUTTON}
        </Link>
        <div className="mt-2 flex items-center gap-2 lg:mt-2.5 lg:flex-col lg:items-center lg:gap-1.5">
          <div className="flex shrink-0 -space-x-2">
            {COMPASS_POPUP_FACES.map((src) => (
              <img
                key={src}
                src={src}
                alt=""
                className="h-6 w-6 rounded-full object-cover ring-2 ring-[#302943] lg:h-7 lg:w-7"
              />
            ))}
          </div>
          <p className="min-w-0 text-[11px] font-medium leading-4 text-[#D6CDEA] lg:text-center">{COMPASS_POPUP_TRUST}</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
