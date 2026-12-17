"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { placeOnboardMenu, type OnboardMenuPosition } from "./onboardMenu";

export type OnboardMultiOption = {
  id: string;
  label: string;
  hint?: string;
  count?: string;
  mark?: string;
  icon?: "globe";
  /** Shown when the field is focused and the search is empty. */
  popular?: boolean;
};

type OnboardMultiSelectProps = {
  name: string;
  placeholder: string;
  placeholderMore: string;
  options: OnboardMultiOption[];
  selected: string[];
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  /** Empty focus shows popular options. Typing still searches every option. */
  popularOnFocus?: boolean;
  selectedLabel?: string;
};

function GlobeIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={`${className} shrink-0`} aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <ellipse cx="8" cy="8" rx="2.6" ry="6.25" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M2.1 8h11.8M3.2 5.15h9.6M3.2 10.85h9.6" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function keepInputVisible(input: HTMLInputElement) {
  const viewport = window.visualViewport;
  const column = input.closest(".cp-onboard-column") as HTMLElement | null;
  if (!viewport || !column) return;
  const keyboard = window.innerHeight - viewport.height > 120;
  if (!keyboard) {
    if (column.dataset.kbNudge) {
      column.style.transform = "";
      delete column.dataset.kbNudge;
    }
    return;
  }
  const applied = Number(column.dataset.kbNudge || 0);
  const rect = input.getBoundingClientRect();
  const next = Math.max(0, Math.ceil(applied + rect.bottom - (viewport.height - 12)));
  if (next <= 0) {
    column.style.transform = "";
    delete column.dataset.kbNudge;
    return;
  }
  column.dataset.kbNudge = String(next);
  column.style.transform = `translateY(-${next}px)`;
}

function clearInputNudge(input: HTMLInputElement | null) {
  const column = input?.closest(".cp-onboard-column") as HTMLElement | null;
  if (!column?.dataset.kbNudge) return;
  column.style.transform = "";
  delete column.dataset.kbNudge;
}

export default function OnboardMultiSelect({
  name,
  placeholder,
  placeholderMore,
  options,
  selected,
  onSelect,
  onRemove,
  popularOnFocus = false,
  selectedLabel = "Selected",
}: OnboardMultiSelectProps) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [present, setPresent] = useState(false);
  const [shown, setShown] = useState(false);
  const [active, setActive] = useState(0);
  const [box, setBox] = useState<OnboardMenuPosition | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const byId = useMemo(() => new Map(options.map((item) => [item.id, item])), [options]);
  const selectedItems = selected.map((id) => byId.get(id) || { id, label: id });

  const matches = useMemo(() => {
    const available = options.filter((item) => !selected.includes(item.id));
    const needle = query.trim().toLowerCase();
    if (!needle) {
      if (!popularOnFocus) return available;
      const popular = available.filter((item) => item.popular);
      return popular.length > 0 ? popular : available;
    }
    return available.filter((item) => item.label.toLowerCase().includes(needle));
  }, [options, popularOnFocus, query, selected]);

  const matchKey = matches.map((item) => item.id).join("\n");
  useEffect(() => {
    setActive(0);
  }, [matchKey]);

  useEffect(() => {
    if (open) {
      setPresent(true);
      let frame = 0;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) {
        setShown(true);
        return;
      }
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => setShown(true));
      });
      return () => window.cancelAnimationFrame(frame);
    }
    setShown(false);
    const timer = window.setTimeout(() => setPresent(false), 180);
    return () => window.clearTimeout(timer);
  }, [open]);

  useLayoutEffect(() => {
    if (!present) return;
    const update = () => {
      const input = inputRef.current;
      if (!input) return;
      const rect = input.getBoundingClientRect();
      const viewport = window.visualViewport;
      setBox(
        placeOnboardMenu(
          { top: rect.top, bottom: rect.bottom, left: rect.left, width: rect.width },
          {
            height: viewport?.height ?? window.innerHeight,
            layoutHeight: window.innerHeight,
            offsetTop: viewport?.offsetTop ?? 0,
            offsetLeft: viewport?.offsetLeft ?? 0,
          },
          Math.max(1, matches.length),
        ),
      );
      if (document.activeElement === input) keepInputVisible(input);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
    };
  }, [present, matches.length, query, selected.length]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  useEffect(() => {
    if (!present) return;
    const node = menuRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    node?.scrollIntoView({ block: "nearest" });
  }, [active, present, matchKey]);

  const choose = (id: string) => {
    onSelect(id);
    setQuery("");
    setOpen(false);
  };

  const menu =
    present && box && mounted
      ? createPortal(
          <div
            ref={menuRef}
            className="cp-onboard-menu"
            data-open={shown ? "true" : "false"}
            data-placement={box.placement}
            style={{
              top: box.top,
              bottom: box.bottom,
              left: box.left,
              width: box.width,
              ["--cp-menu-from" as string]: box.placement === "top" ? "6px" : "-6px",
            }}
          >
            <ul
              id={listId}
              role="listbox"
              aria-label={name}
              className="cp-onboard-menu-list"
              style={{ maxHeight: box.maxHeight }}
            >
              {matches.length === 0 ? (
                <li className="flex h-[46px] items-center px-3 text-sm text-[#D6CDEA]">No matches.</li>
              ) : null}
              {matches.map((item, index) => {
                const on = index === active;
                return (
                  <li key={item.id} role="presentation">
                    <button
                      type="button"
                      role="option"
                      data-active={on ? "true" : "false"}
                      aria-selected={on}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => choose(item.id)}
                      className={`flex h-[46px] w-full items-center gap-2 px-3 text-left text-sm text-white ${
                        on ? "bg-white/10" : "hover:bg-white/[0.06]"
                      }`}
                    >
                      {item.icon === "globe" ? (
                        <GlobeIcon className="h-4 w-4 text-[#5EEAD4]" />
                      ) : item.mark ? (
                        <span className="w-6 shrink-0 text-center" aria-hidden="true">
                          {item.mark}
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {item.hint || item.count ? (
                        <span className="shrink-0 text-xs text-[#D6CDEA]">
                          {item.hint}
                          {item.count ? <span className={item.hint ? "ml-2 tabular-nums" : "tabular-nums"}>{item.count}</span> : null}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className="cp-onboard-multi relative min-w-0 max-w-full">
      {selectedItems.length > 0 ? (
        <ul className="mb-2 flex max-w-full flex-wrap gap-1.5" aria-label={selectedLabel}>
          {selectedItems.map((item) => (
            <li key={item.id} className="max-w-full">
              <span className="cp-onboard-chip inline-flex max-w-full items-center gap-1 rounded-full py-0.5 pl-3 pr-0.5 text-sm font-medium">
                {item.icon === "globe" ? <GlobeIcon className="h-3.5 w-3.5" /> : null}
                <span className="min-w-0 break-words">{item.label}</span>
                <button
                  type="button"
                  aria-label={`Remove ${item.label}`}
                  onClick={() => onRemove(item.id)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        ref={inputRef}
        aria-label={name}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        value={query}
        placeholder={selected.length > 0 ? placeholderMore : placeholder}
        autoComplete="off"
        spellCheck={false}
        onPointerDown={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onBlur={() => clearInputNudge(inputRef.current)}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            return;
          }
          if (event.key === "ArrowDown") {
            event.preventDefault();
            if (!open) {
              setOpen(true);
              return;
            }
            if (matches.length === 0) return;
            setActive((index) => (index + 1) % matches.length);
            return;
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            if (!open || matches.length === 0) return;
            setActive((index) => (index - 1 + matches.length) % matches.length);
            return;
          }
          if (event.key === "Enter") {
            event.preventDefault();
            if (open && matches[active]) choose(matches[active].id);
          }
        }}
        className="h-12 w-full min-w-0 rounded-xl border border-white/15 bg-white/5 px-4 text-base text-white outline-none placeholder:text-[#D6CDEA] focus:border-[#5eead4]"
      />
      {menu}
    </div>
  );
}
