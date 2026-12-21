"use client";

import type { SearchTabId } from "../lib/searchTabs";

export default function SearchTabsBar({
  tabs,
  active,
  canAdd,
  onSelect,
  onAdd,
  embedded = false,
}: {
  tabs: { id: SearchTabId; label: string }[];
  active: SearchTabId | null;
  canAdd: boolean;
  onSelect: (id: SearchTabId) => void;
  onAdd: () => void;
  /** Share a row with the sort controls. That row owns the space under the tabs. */
  embedded?: boolean;
}) {
  if (tabs.length === 0) return null;
  return (
    <div className={`${embedded ? "max-w-full shrink-0 lg:min-w-0 lg:flex-1" : "mb-3"} flex items-center gap-1.5 overflow-x-auto`}>
      <div className="flex items-center gap-1.5" role="tablist" aria-label="Searches">
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`search-tab-${tab.id}`}
            aria-selected={selected}
            onClick={() => onSelect(tab.id)}
            className={
              selected
                ? "cp-search-tab inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border border-[#0D9488] bg-[#0F766E] px-3.5 text-sm font-medium text-[#F4F1FA]"
                : "cp-search-tab inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border border-white/20 bg-white/10 px-3.5 text-sm font-medium text-white/80 hover:border-white/40 hover:bg-white/15 hover:text-white"
            }
          >
            {tab.label}
        </button>
      );
      })}
      </div>
      {canAdd ? (
        <button
          type="button"
          aria-label="Add a search"
          onClick={onAdd}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-lg leading-none text-white hover:border-white/40 hover:bg-white/15"
        >
          +
        </button>
      ) : null}
    </div>
  );
}
