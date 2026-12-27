"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { alertPlaceChoices, normalizeAlertLocations } from "../lib/alertPrefs";

export default function AlertPlaceSearch({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const places = alertPlaceChoices();
  const chosen = normalizeAlertLocations(selected);
  const chosenKey = new Set(chosen.map((label) => label.toLowerCase()));
  const extras = chosen.filter((label) => !places.some((place) => place.label.toLowerCase() === label.toLowerCase()));
  const anywhere = chosen.length === 0;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const toggle = (label: string) => {
    if (label === "Anywhere") {
      onChange([]);
      setOpen(false);
      setQuery("");
      return;
    }
    const key = label.toLowerCase();
    onChange(chosenKey.has(key) ? chosen.filter((item) => item.toLowerCase() !== key) : [...chosen, label]);
    setOpen(false);
    setQuery("");
  };

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = [
      { label: "Anywhere", depth: 0 },
      ...places,
      ...extras.map((label) => ({ label, depth: 1 })),
    ];
    if (!needle) return rows;
    return rows.filter((place) => place.label.toLowerCase().includes(needle));
  }, [places, extras, query]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const summary = anywhere ? "Anywhere" : chosen.join(", ");

  return (
    <div ref={rootRef} className="relative">
      {chosen.length > 0 ? (
        <ul className="mb-2 flex flex-wrap gap-1.5" aria-label="Selected locations">
          {chosen.map((label) => (
            <li key={label}>
              <button
                type="button"
                onClick={() => toggle(label)}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0F766E] bg-[#0F766E] px-3 text-xs font-medium text-white"
              >
                {label}
                <span aria-hidden="true">×</span>
                <span className="sr-only">Remove {label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="relative">
        <input
          ref={inputRef}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls="alert-location-list"
          aria-label="Search locations"
          value={open ? query : summary}
          placeholder="Search locations"
          autoComplete="off"
          spellCheck={false}
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
          className="h-11 w-full rounded-md border border-[#D5CDE3] bg-white py-0 pl-3 pr-10 text-sm text-[#231F33] outline-none focus:border-[#0F766E]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[#5F5A6B]"
        >
          <svg viewBox="0 0 20 20" className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M5 7.5 10 12.5 15 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>
      {open ? (
        <ul
          id="alert-location-list"
          role="listbox"
          aria-multiselectable="true"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-[#D5CDE3] bg-white py-1 shadow-lg"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-sm text-[#5F5A6B]">No matching places.</li>
          ) : (
            filtered.map((place) => {
              const checked = place.label === "Anywhere" ? anywhere : chosenKey.has(place.label.toLowerCase());
              return (
                <li key={place.label} role="option" aria-selected={checked}>
                  <button
                    type="button"
                    onClick={() => toggle(place.label)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm ${
                      place.depth > 0 ? "pl-6" : ""
                    } ${checked ? "bg-[#E7F6F2] font-medium text-[#0F766E]" : "text-[#231F33] hover:bg-[#F8F7FC]"}`}
                  >
                    {place.label}
                    {checked ? <span aria-hidden="true">✓</span> : null}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
