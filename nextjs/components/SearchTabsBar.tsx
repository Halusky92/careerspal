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
    <div className={`${embedded ? "max-w-full shrink-0 lg:min-w-0 lg:flex-1" : "mb-3"} flex items-end gap-1 overflow-x-auto`}>
      <div className="flex items-end gap-1" role="tablist" aria-label="Searches">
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
                ? "h-9 shrink-0 rounded-t-lg border border-b-0 border-[#D5CDE3] bg-[#F1EEF7] px-3 text-sm font-medium text-[#231F33]"
                : "h-9 shrink-0 rounded-t-lg border border-transparent px-3 text-sm font-medium text-white/70 hover:text-white"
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
          className="mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/20 text-lg leading-none text-white hover:border-teal-300"
        >
          +
        </button>
      ) : null}
    </div>
  );
}
