"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CATEGORY_HUBS, boardCategorySlugs, getCategoryHub, normalizeBoardCategory } from "../lib/categories";
import {
  EXPERIENCE_LABEL,
  EXPERIENCE_LEVELS,
  emptyExperienceCounts,
  type ExperienceCounts,
  type ExperienceFilter,
} from "../lib/experienceLevel";
import { canonicalBoardTool, toggleTool, visibleBoardToolGroups } from "../lib/postingTools";
import { BOARD_OR_SPLIT, salaryModeLabel, type BoardToolsMatch, type BoardWorkMode, type SalaryMode } from "../lib/boardListQuery";
import { locationSelectionLabel } from "../lib/locationFilter";
import ChoiceMenu from "./ChoiceMenu";
import SalaryRangeSlider from "./SalaryRangeSlider";

const LOCATION_MENU_ROWS = 6;
const LOCATION_ROW_PX = 32;
const SELECTED_FILL = "bg-[#ECFDF5]";

export type PostedWindow = "any" | "1" | "3" | "7";
export type WorkModeValue = BoardWorkMode;

function selectedWorkModes(value: WorkModeValue): Array<"Remote" | "Hybrid"> {
  if (value === "Remote,Hybrid") return ["Remote", "Hybrid"];
  if (value === "Remote" || value === "Hybrid") return [value];
  return [];
}

function toggleWorkMode(current: WorkModeValue, mode: "Remote" | "Hybrid"): WorkModeValue {
  const next = new Set(selectedWorkModes(current));
  if (next.has(mode)) next.delete(mode);
  else next.add(mode);
  const remote = next.has("Remote");
  const hybrid = next.has("Hybrid");
  if (remote && hybrid) return "Remote,Hybrid";
  if (remote) return "Remote";
  if (hybrid) return "Hybrid";
  return "All";
}

function placeParts(location: string): string[] {
  return location
    .split(BOARD_OR_SPLIT)
    .map((item) => item.trim())
    .filter(Boolean);
}

function togglePlace(location: string, label: string): string {
  const parts = placeParts(location);
  const next = parts.includes(label) ? parts.filter((item) => item !== label) : [...parts, label];
  return next.join(BOARD_OR_SPLIT);
}
export type SeniorityValue = ExperienceFilter;

export type CompactFilterValue = {
  query: string;
  location: string;
  category: string;
  workMode: WorkModeValue;
  seniority: SeniorityValue;
  salaryMin: number;
  salaryMax: number;
  salaryMode?: SalaryMode;
  tools: string[];
  employment: string[];
  toolsMatch: BoardToolsMatch;
  posted: PostedWindow;
};

type OpenMenu = null | "location" | "category" | "position" | "experience" | "salary" | "tools" | "posted";

const POSTED_OPTIONS: { id: PostedWindow; label: string }[] = [
  { id: "any", label: "Any date" },
  { id: "1", label: "Today" },
  { id: "3", label: "Last 3 days" },
  { id: "7", label: "Last 7 days" },
];

const SENIORITY_OPTIONS: { id: (typeof EXPERIENCE_LEVELS)[number]; label: string }[] = EXPERIENCE_LEVELS.map((id) => ({
  id,
  label: EXPERIENCE_LABEL[id],
}));

function Chevron() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-[#5F5A6B]" fill="currentColor" aria-hidden="true">
      <path d="M5.2 7.5 10 12.3l4.8-4.8 1.2 1.2L10 14.7 4 8.7l1.2-1.2Z" />
    </svg>
  );
}

function MenuButton({
  label,
  open,
  active,
  onClick,
  icon,
  quiet = false,
  title,
}: {
  label: string;
  open: boolean;
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  quiet?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      title={title}
      onClick={onClick}
      className={[
        "flex h-10 w-full items-center gap-2 rounded-[10px] border px-2.5 text-left text-sm transition-colors duration-200 sm:h-9",
        active ? "cp-filter-set" : "",
        active
          ? `border-[#0D9488] ${SELECTED_FILL} text-[#231F33] ring-1 ring-[#0D9488]`
          : open
            ? "border-[#D1D5DB] bg-[#F3F4F6] text-[#231F33]"
            : "border-[#E5E7EB] bg-white text-[#231F33] hover:border-[#D1D5DB] hover:bg-[#F9FAFB]",
      ].join(" ")}
    >
      <span className={active ? "text-[#0F766E]" : "text-[#5F5A6B]"}>{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <Chevron />
    </button>
  );
}

export default function CompactBoardFilters({
  value,
  onChange,
  locations,
  locationDepth = {},
  locationCounts = {},
  locationTotal = 0,
  categoryCounts = {},
  workCounts = { Remote: 0, Hybrid: 0 },
  seniorityCounts = emptyExperienceCounts(),
  toolCounts = {},
  onClear,
  onShowMatches,
  appearance = "panel",
  hideCategory = false,
}: {
  value: CompactFilterValue;
  onChange: (next: CompactFilterValue) => void;
  locations: string[];
  locationDepth?: Record<string, number>;
  locationCounts?: Record<string, number>;
  locationTotal?: number;
  categoryCounts?: Record<string, number>;
  workCounts?: { Remote: number; Hybrid: number };
  seniorityCounts?: ExperienceCounts;
  toolCounts?: Record<string, number>;
  onClear: () => void;
  /** Homepage search. Starts Career Compass instead of opening the job list. */
  onShowMatches?: () => void;
  appearance?: "panel" | "quiet";
  hideCategory?: boolean;
}) {
  const quiet = appearance === "quiet";
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const locationAnchor = useRef<HTMLDivElement>(null);
  const categoryAnchor = useRef<HTMLDivElement>(null);
  const positionAnchor = useRef<HTMLDivElement>(null);
  const experienceAnchor = useRef<HTMLDivElement>(null);
  const salaryAnchor = useRef<HTMLDivElement>(null);
  const toolsAnchor = useRef<HTMLDivElement>(null);
  const postedAnchor = useRef<HTMLDivElement>(null);
  const searchId = useId();
  const [open, setOpen] = useState<OpenMenu>(null);
  const [placeQuery, setPlaceQuery] = useState("");
  const [toolQuery, setToolQuery] = useState("");
  const [salaryDraft, setSalaryDraft] = useState({ min: value.salaryMin, max: value.salaryMax });

  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-cp-choice-menu]")) return;
      if (!rootRef.current?.contains(target as Node)) setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const toggle = (key: OpenMenu) => setOpen((current) => (current === key ? null : key));
  const selectedCategories = boardCategorySlugs(value.category);
  const categoryLabel = (() => {
    if (selectedCategories.length === 0) return "Category";
    const first = getCategoryHub(selectedCategories[0])?.label || selectedCategories[0];
    return selectedCategories.length === 1 ? first : `${first} +${selectedCategories.length - 1}`;
  })();
  const positionModes = selectedWorkModes(value.workMode);
  const positionLabel = positionModes.length ? positionModes.join(", ") : "Position type";
  const pickedPlaces = placeParts(value.location);
  const experienceLabel =
    value.seniority === "any"
      ? "Experience"
      : SENIORITY_OPTIONS.find((item) => item.id === value.seniority)?.label || "Experience";
  const postedLabel = value.posted === "any" ? "Posted date" : POSTED_OPTIONS.find((item) => item.id === value.posted)?.label || "Posted date";
  const toolCount = (name: string) => toolCounts[canonicalBoardTool(name)] || toolCounts[name] || 0;
  const toolGroups = visibleBoardToolGroups(toolCounts, value.tools);
  const toolsLabel =
    value.tools.length === 0 ? "Tools" : value.tools.length === 1 ? value.tools[0] : `${value.tools[0]} +${value.tools.length - 1}`;
  const salaryActive = value.salaryMin > 0 || value.salaryMax > 0;
  const salaryLabel = value.salaryMin > 0 ? salaryModeLabel(value.salaryMin, value.salaryMode || "floor") : salaryActive ? "Salary" : "Salary";
  const knownCounts = Object.keys(categoryCounts).length > 0;
  const knownLocationCounts = locationTotal > 0 || Object.keys(locationCounts).length > 0;
  const categories = CATEGORY_HUBS.filter((hub) => !knownCounts || (categoryCounts[hub.slug] || 0) > 0 || selectedCategories.includes(hub.slug));
  const placeNeedle = placeQuery.trim().toLowerCase();
  const placeOptions = locations.filter((label) => label.toLowerCase().includes(placeNeedle));

  const patch = (next: Partial<CompactFilterValue>) => onChange({ ...value, ...next });
  const pick = (next: Partial<CompactFilterValue>) => {
    patch(next);
    setOpen(null);
  };

  return (
    <div
      ref={rootRef}
      className={
        quiet
          ? "cp-filter-panel cp-filter-card rounded-2xl border border-[#E5E7EB] bg-white p-3 text-[#231F33] shadow-[0_12px_32px_rgba(8,6,18,0.28)]"
          : "cp-filter-panel cp-filter-card rounded-2xl border border-[#E5E7EB] bg-white p-3.5 text-[#231F33] shadow-[0_12px_32px_rgba(8,6,18,0.28)]"
      }
    >
      <div className="flex items-center justify-between gap-2">
        <p className={quiet ? "text-sm font-medium text-[#231F33]" : "text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]"}>
          {quiet ? "Filters" : "Search"}
        </p>
        <button
          type="button"
          onClick={onClear}
          className="text-xs font-medium text-[#6B7280] transition-colors duration-200 hover:text-[#0F766E]"
        >
          Clear
        </button>
      </div>
      <label htmlFor={searchId} className="sr-only">
        Job title, keyword, or company
      </label>
      <form
        className="relative mt-2"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (onShowMatches) onShowMatches();
          else searchRef.current?.blur();
        }}
      >
        <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F5A6B]" fill="none" stroke="currentColor" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" strokeWidth="1.6" />
          <path d="M12.5 12.5 16.5 16.5" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <input
          ref={searchRef}
          id={searchId}
          type="search"
          enterKeyHint="search"
          value={value.query}
          onChange={(event) => patch({ query: event.target.value })}
          placeholder="Job title, keyword, or company"
          className="h-10 w-full rounded-[10px] border border-[#E5E7EB] bg-white pl-8 pr-2 text-base text-[#231F33] outline-none transition-colors duration-200 placeholder:text-[#6B7280] focus:border-[#0D9488] sm:h-9 lg:text-sm [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
        />
        <button type="submit" className="sr-only">
          Search
        </button>
      </form>
      {onShowMatches ? (
        <button
          type="button"
          onClick={onShowMatches}
          className="mt-2 inline-flex h-10 w-full items-center justify-center rounded-md bg-teal-600 px-3 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-700"
        >
          Show my matches
        </button>
      ) : null}

      <div className="relative mt-2" ref={locationAnchor}>
        <MenuButton
          quiet={quiet}
          label={locationSelectionLabel(pickedPlaces)}
          title={pickedPlaces.length > 1 ? pickedPlaces.join(", ") : undefined}
          open={open === "location"}
          active={Boolean(value.location.trim())}
          onClick={() => {
            setPlaceQuery("");
            toggle("location");
          }}
          icon={
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor">
              <path strokeWidth="1.6" d="M10 17s5-4.2 5-8a5 5 0 1 0-10 0c0 3.8 5 8 5 8Z" />
              <circle cx="10" cy="9" r="1.4" fill="currentColor" stroke="none" />
            </svg>
          }
        />
        <ChoiceMenu
          open={open === "location"}
          anchorRef={locationAnchor}
          onClose={() => setOpen(null)}
          maxHeight={280}
          className="overflow-hidden rounded-xl border border-[#514A68] bg-[#302B46] shadow-lg"
        >
            <div className="border-b border-[#514A68] p-2">
              <input
                value={placeQuery}
                onChange={(event) => setPlaceQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  const next = placeQuery.trim();
                  if (!next) return;
                  pick({ location: next });
                }}
                placeholder="Type to search a place"
                className="h-10 w-full rounded-xl border border-[#514A68] bg-[#302B46] px-2 text-base text-[#E2DFEB] outline-none focus:border-[#0D9488] sm:h-8"
              />
            </div>
            <div className="overflow-y-auto" style={{ maxHeight: LOCATION_MENU_ROWS * LOCATION_ROW_PX }}>
              <button
                type="button"
                onClick={() => pick({ location: "" })}
                className={[
                  "flex h-8 w-full items-center px-3 text-left text-sm text-[#BDB7CD] hover:bg-[#3D3755]",
                  knownLocationCounts ? "justify-between gap-2" : "",
                ].join(" ")}
              >
                <span className="min-w-0 flex-1">Any location</span>
                {knownLocationCounts ? <span className="text-xs tabular-nums text-[#BDB7CD]">{locationTotal}</span> : null}
              </button>
              {placeOptions.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => pick({ location: togglePlace(value.location, label) })}
                  className={[
                    "flex h-8 w-full items-center justify-between gap-2 px-3 text-left text-sm hover:bg-[#3D3755]",
                    pickedPlaces.includes(label) ? "cp-choice-on bg-[#3D3755] text-[#E2DFEB]" : "text-[#E2DFEB]",
                  ].join(" ")}
                >
                  <span className={["min-w-0 flex-1", locationDepth[label] === 2 ? "pl-4" : locationDepth[label] === 1 ? "pl-2" : ""].filter(Boolean).join(" ")}>{label}</span>
                  {knownLocationCounts ? (
                    <span className="text-xs tabular-nums text-[#BDB7CD]">{locationCounts[label] || 0}</span>
                  ) : null}
                </button>
              ))}
              {placeOptions.length === 0 ? <p className="px-3 py-2 text-sm text-[#BDB7CD]">No matching places on the board.</p> : null}
            </div>
        </ChoiceMenu>
      </div>

      {quiet ? null : <p className="mb-2 mt-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">Filter by</p>}
      <div className={quiet ? "mt-2 space-y-1.5" : "space-y-2"}>
        {hideCategory ? null : (
        <div className="relative" ref={categoryAnchor}>
          <MenuButton
          quiet={quiet}
            label={categoryLabel}
            open={open === "category"}
            active={selectedCategories.length > 0}
            onClick={() => toggle("category")}
            icon={
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor">
                <rect x="3" y="3" width="6" height="6" rx="1" strokeWidth="1.6" />
                <rect x="11" y="3" width="6" height="6" rx="1" strokeWidth="1.6" />
                <rect x="3" y="11" width="6" height="6" rx="1" strokeWidth="1.6" />
                <rect x="11" y="11" width="6" height="6" rx="1" strokeWidth="1.6" />
              </svg>
            }
          />
          <ChoiceMenu
            open={open === "category"}
            anchorRef={categoryAnchor}
            onClose={() => setOpen(null)}
            maxHeight={224}
            className="max-h-56 overflow-y-auto rounded-xl border border-[#514A68] bg-[#302B46] py-1 shadow-lg"
          >
              {categories.map((hub) => {
                const active = selectedCategories.includes(hub.slug);
                return (
                  <label key={hub.slug} className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-[#3D3755] ${active ? "cp-choice-on" : "text-[#E2DFEB]"}`}>
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => {
                        const next = new Set(selectedCategories);
                        if (next.has(hub.slug)) next.delete(hub.slug);
                        else next.add(hub.slug);
                        pick({ category: normalizeBoardCategory([...next].join(",")) });
                      }}
                      className="h-3.5 w-3.5 accent-[#147D7A]"
                    />
                    <span className="min-w-0 flex-1">{hub.label}</span>
                    {knownCounts ? <span className="text-xs tabular-nums text-[#BDB7CD]">{categoryCounts[hub.slug] || 0}</span> : null}
                  </label>
                );
              })}
          </ChoiceMenu>
        </div>
        )}

        <div className="relative" ref={positionAnchor}>
          <MenuButton
          quiet={quiet}
            label={positionLabel}
            open={open === "position"}
            active={positionModes.length > 0}
            onClick={() => toggle("position")}
            icon={
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor">
                <rect x="3" y="6" width="14" height="10" rx="1.5" strokeWidth="1.6" />
                <path d="M7 6V5a3 3 0 0 1 6 0v1" strokeWidth="1.6" />
              </svg>
            }
          />
          <ChoiceMenu
            open={open === "position"}
            anchorRef={positionAnchor}
            onClose={() => setOpen(null)}
            maxHeight={160}
            className="rounded-xl border border-[#514A68] bg-[#302B46] py-1 shadow-lg"
          >
              {(["Remote", "Hybrid"] as const).map((mode) => (
                <label key={mode} className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-[#3D3755] ${positionModes.includes(mode) ? "cp-choice-on" : "text-[#E2DFEB]"}`}>
                  <input
                    type="checkbox"
                    checked={positionModes.includes(mode)}
                    onChange={() => pick({ workMode: toggleWorkMode(value.workMode, mode) })}
                    className="h-3.5 w-3.5 accent-[#147D7A]"
                  />
                  <span className="flex-1">{mode}</span>
                  <span className="text-xs tabular-nums text-[#BDB7CD]">{workCounts[mode] || 0}</span>
                </label>
              ))}
          </ChoiceMenu>
        </div>

        <div className="relative" ref={experienceAnchor}>
          <MenuButton
          quiet={quiet}
            label={experienceLabel}
            open={open === "experience"}
            active={value.seniority !== "any"}
            onClick={() => toggle("experience")}
            icon={
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor">
                <circle cx="10" cy="7" r="2.4" strokeWidth="1.6" />
                <path d="M4.5 16c1.2-2.4 3-3.6 5.5-3.6s4.3 1.2 5.5 3.6" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            }
          />
          <ChoiceMenu
            open={open === "experience"}
            anchorRef={experienceAnchor}
            onClose={() => setOpen(null)}
            maxHeight={280}
            className="rounded-xl border border-[#514A68] bg-[#302B46] py-1 shadow-lg"
          >
              {SENIORITY_OPTIONS.filter((item) => item.id === value.seniority || (seniorityCounts[item.id] || 0) > 0).map((item) => (
                <label key={item.id} className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-[#3D3755] ${value.seniority === item.id ? "cp-choice-on" : "text-[#E2DFEB]"}`}>
                  <input
                    type="checkbox"
                    checked={value.seniority === item.id}
                    onChange={() => pick({ seniority: value.seniority === item.id ? "any" : item.id })}
                    className="h-3.5 w-3.5 accent-[#147D7A]"
                  />
                  <span className="flex-1">{item.label}</span>
                  <span className="text-xs tabular-nums text-[#BDB7CD]">{seniorityCounts[item.id] || 0}</span>
                </label>
              ))}
          </ChoiceMenu>
        </div>

        <div className="relative" ref={salaryAnchor}>
          <MenuButton
          quiet={quiet}
            label={salaryLabel}
            open={open === "salary"}
            active={salaryActive}
            onClick={() => {
              if (open !== "salary") setSalaryDraft({ min: value.salaryMin, max: value.salaryMax });
              toggle("salary");
            }}
            icon={
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor">
                <circle cx="10" cy="10" r="6.5" strokeWidth="1.6" />
                <path d="M10 6.5v7M8.2 8.2c.4-.7 1-.9 1.8-.9 1.1 0 1.8.6 1.8 1.4S11 10.2 10 10.2 8.2 10.8 8.2 11.7s.7 1.5 1.8 1.5c.8 0 1.4-.3 1.8-.9" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            }
          />
          <ChoiceMenu
            open={open === "salary"}
            anchorRef={salaryAnchor}
            onClose={() => setOpen(null)}
            maxHeight={320}
            className="rounded-xl border border-[#514A68] bg-[#302B46] p-3 shadow-lg"
          >
              <SalaryRangeSlider
                min={salaryDraft.min}
                max={salaryDraft.max}
                onChange={(min, max) => {
                  setSalaryDraft({ min, max });
                  pick({ salaryMin: min, salaryMax: max, salaryMode: value.salaryMode || "floor" });
                }}
                onClear={
                  salaryActive
                    ? () => {
                        setSalaryDraft({ min: 0, max: 0 });
                        pick({ salaryMin: 0, salaryMax: 0 });
                      }
                    : undefined
                }
              />
              <button
                type="button"
                onClick={() => {
                  pick({ salaryMin: salaryDraft.min, salaryMax: salaryDraft.max, salaryMode: value.salaryMode || "floor" });
                }}
                className="mt-2 h-8 rounded-md bg-[#0D9488] px-3 text-sm font-medium text-white hover:bg-[#0F766E]"
              >
                Apply
              </button>
              <p className="mt-2 text-xs text-[#BDB7CD]">{value.salaryMode === "reaches" ? "Range reaches this amount." : "Minimum starting salary."}</p>
              <button
                type="button"
                className="mt-1 text-xs font-medium text-[#E2DFEB] underline"
                onClick={() => pick({ salaryMin: salaryDraft.min, salaryMax: salaryDraft.max, salaryMode: value.salaryMode === "reaches" ? "floor" : "reaches" })}
              >
                {value.salaryMode === "reaches" ? "Use minimum starting salary" : "Use range reaches"}
              </button>
          </ChoiceMenu>
        </div>

        <div className="relative" ref={toolsAnchor}>
          <MenuButton
          quiet={quiet}
            label={toolsLabel}
            open={open === "tools"}
            active={value.tools.length > 0}
            onClick={() => toggle("tools")}
            icon={
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor">
                <path strokeWidth="1.6" strokeLinecap="round" d="M12.5 3.5 16.5 7.5 8 16H4v-4L12.5 3.5Z" />
                <path strokeWidth="1.6" strokeLinecap="round" d="m10.5 5.5 4 4" />
              </svg>
            }
          />
          <ChoiceMenu
            open={open === "tools"}
            anchorRef={toolsAnchor}
            onClose={() => setOpen(null)}
            maxHeight={288}
            className="max-h-72 overflow-hidden rounded-xl border border-[#514A68] bg-[#302B46] shadow-lg"
          >
              <div className="border-b border-[#514A68] p-2">
                <input
                  value={toolQuery}
                  onChange={(event) => setToolQuery(event.target.value)}
                  placeholder="Type to search a tool"
                  aria-label="Search tools"
                  className="h-10 w-full rounded-xl border border-[#514A68] bg-[#302B46] px-2 text-base text-[#E2DFEB] outline-none focus:border-[#0D9488] sm:h-8"
                />
              </div>
              <div className="max-h-56 overflow-y-auto py-1">
              {toolGroups.length === 0 ? <p className="px-3 py-2 text-sm text-[#BDB7CD]">No tools on this list.</p> : null}
              {toolGroups.map((group) => {
                const needle = toolQuery.trim().toLowerCase();
                const tools = group.tools.filter((name) => !needle || name.toLowerCase().includes(needle));
                if (tools.length === 0) return null;
                return (
                <div key={group.label}>
                  <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#BDB7CD]">{group.label}</p>
                  {tools.map((name) => {
                    const active = value.tools.some((tool) => tool.toLowerCase() === name.toLowerCase());
                    const count = toolCount(name);
                    return (
                      <label key={name} className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-[#3D3755] ${active ? "cp-choice-on" : "text-[#E2DFEB]"}`}>
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => pick({ tools: toggleTool(value.tools, name).slice(0, 8) })}
                          className="h-3.5 w-3.5 accent-[#147D7A]"
                        />
                        <span className="min-w-0 flex-1">{name}</span>
                        {count > 0 ? <span className="text-xs tabular-nums text-[#BDB7CD]">{count}</span> : null}
                      </label>
                    );
                  })}
                </div>
                );
              })}
              </div>
          </ChoiceMenu>
        </div>

        <div className="relative" ref={postedAnchor}>
          <MenuButton
          quiet={quiet}
            label={postedLabel}
            open={open === "posted"}
            active={value.posted !== "any"}
            onClick={() => toggle("posted")}
            icon={
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor">
                <rect x="3.5" y="4.5" width="13" height="12" rx="1.5" strokeWidth="1.6" />
                <path d="M3.5 8h13M7 3.5v2.5M13 3.5v2.5" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            }
          />
          <ChoiceMenu
            open={open === "posted"}
            anchorRef={postedAnchor}
            onClose={() => setOpen(null)}
            maxHeight={220}
            className="rounded-xl border border-[#514A68] bg-[#302B46] py-1 shadow-lg"
          >
              {POSTED_OPTIONS.map((item) => (
                <label key={item.id} className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-[#3D3755] ${value.posted === item.id ? "cp-choice-on" : "text-[#E2DFEB]"}`}>
                  <input
                    type="radio"
                    name="posted-date"
                    checked={value.posted === item.id}
                    onChange={() => pick({ posted: item.id })}
                    className="h-3.5 w-3.5 accent-[#147D7A]"
                  />
                  {item.label}
                </label>
              ))}
          </ChoiceMenu>
        </div>
      </div>
    </div>
  );
}
