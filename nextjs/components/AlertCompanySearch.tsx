"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FREE_SAVED_COMPANIES, normalizeCompanySlug } from "../lib/savedCompanies";

export type AlertCompanyChoice = { slug: string; name: string };

export default function AlertCompanySearch({
  catalog,
  selected,
  onChange,
}: {
  catalog: AlertCompanyChoice[];
  selected: AlertCompanyChoice[];
  onChange: (next: AlertCompanyChoice[]) => void;
}) {
  const chosen = selected.slice(0, FREE_SAVED_COMPANIES);
  const chosenKey = new Set(chosen.map((row) => normalizeCompanySlug(row.slug)));
  const atCap = chosen.length >= FREE_SAVED_COMPANIES;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const toggle = (company: AlertCompanyChoice) => {
    const slug = normalizeCompanySlug(company.slug);
    if (chosenKey.has(slug)) {
      onChange(chosen.filter((row) => normalizeCompanySlug(row.slug) !== slug));
      setOpen(false);
      setQuery("");
      return;
    }
    if (atCap) return;
    onChange([...chosen, { slug, name: company.name.trim() || slug }]);
    setOpen(false);
    setQuery("");
  };

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = catalog.filter((row) => row.slug && row.name);
    if (!needle) return rows.slice(0, 40);
    return rows.filter((row) => row.name.toLowerCase().includes(needle) || row.slug.includes(needle)).slice(0, 40);
  }, [catalog, query]);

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

  const summary = chosen.length === 0 ? "" : chosen.map((row) => row.name || row.slug).join(", ");

  return (
    <div ref={rootRef} className="relative">
      {chosen.length > 0 ? (
        <ul className="mb-2 flex flex-wrap gap-1.5" aria-label="Selected companies">
          {chosen.map((company) => (
            <li key={company.slug}>
              <button
                type="button"
                onClick={() => toggle(company)}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0F766E] bg-[#0F766E] px-3 text-xs font-medium text-white"
              >
                {company.name || company.slug}
                <span aria-hidden="true">×</span>
                <span className="sr-only">Remove {company.name || company.slug}</span>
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
          aria-controls="alert-company-list"
          aria-label="Search companies"
          value={open ? query : summary}
          placeholder="Search companies"
          autoComplete="off"
          spellCheck={false}
          disabled={atCap && !open}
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
          className="h-11 w-full rounded-md border border-[#D5CDE3] bg-white py-0 pl-3 pr-10 text-sm text-[#231F33] outline-none focus:border-[#0F766E] disabled:bg-[#F8F7FC]"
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
      {atCap ? (
        <p className="mt-2 text-xs leading-5 text-[#5F5A6B]">A free account follows up to 3 companies.</p>
      ) : null}
      {open ? (
        <ul
          id="alert-company-list"
          role="listbox"
          aria-multiselectable="true"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-[#D5CDE3] bg-white py-1 shadow-lg"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-sm text-[#5F5A6B]">No matching companies.</li>
          ) : (
            filtered.map((company) => {
              const checked = chosenKey.has(normalizeCompanySlug(company.slug));
              const blocked = atCap && !checked;
              return (
                <li key={company.slug} role="option" aria-selected={checked} aria-disabled={blocked}>
                  <button
                    type="button"
                    disabled={blocked}
                    onClick={() => toggle(company)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm ${
                      checked ? "bg-[#E7F6F2] font-medium text-[#0F766E]" : "text-[#231F33] hover:bg-[#F8F7FC]"
                    } disabled:text-[#9A94A8]`}
                  >
                    {company.name}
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
