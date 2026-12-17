"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BoardTier } from "../lib/boardAccess";
import {
  addExtraTab,
  canAddSearchTab,
  defaultSearchTabs,
  emptySearchTabFilters,
  filtersToApplyOnOpen,
  openJobsSearch,
  sameSearchFilters,
  saveSearchTab,
  SEARCH_TAB_LABEL,
  searchFiltersFromParams,
  visibleSearchTabs,
  writeCompassTab,
  type SearchTabFilters,
  type SearchTabId,
  type SearchTabsRecord,
} from "../lib/searchTabs";
import {
  addSearchTabRequest,
  fetchSearchTabs,
  pushCompassSearchTab,
  readPendingCompassAnswers,
  readSearchTabCache,
  saveSearchTabRequest,
  writeJobsTabParam,
  writeSearchTabCache,
} from "../lib/searchTabsSync";

export function useJobsSearchTabs(opts: {
  enabled: boolean;
  tier: BoardTier;
  accessToken: string | null;
  userId: string | null;
  current: SearchTabFilters;
  apply: (filters: SearchTabFilters) => void;
}) {
  const { enabled, tier, accessToken, userId, current, apply } = opts;
  const [record, setRecord] = useState<SearchTabsRecord | null>(null);
  const [active, setActive] = useState<SearchTabId | null>(null);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const opened = useRef(false);
  const committedCompass = useRef<SearchTabFilters | null>(null);
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const currentRef = useRef(current);
  currentRef.current = current;
  const recordRef = useRef(record);
  recordRef.current = record;
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    if (enabled) return;
    opened.current = false;
    committedCompass.current = null;
    setReady(false);
    setRecord(null);
    setActive(null);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !accessToken || !userId) return;
    let cancel = false;
    void (async () => {
      const cached = readSearchTabCache(userId);
      const pushed = await pushCompassSearchTab(accessToken);
      const remote = pushed || (await fetchSearchTabs(accessToken));
      if (cancel) return;
      let next = remote || cached || defaultSearchTabs();
      let committed: SearchTabFilters | null = pushed ? next.compass : null;
      if (!pushed) {
        const pending = readPendingCompassAnswers();
        if (pending) {
          next = writeCompassTab(next, pending);
          committed = next.compass;
        }
      }
      committedCompass.current = committed;
      writeSearchTabCache(userId, next);
      setRecord(next);
      setReady(true);
    })();
    return () => {
      cancel = true;
    };
  }, [accessToken, enabled, userId]);

  useEffect(() => {
    if (!enabled || !ready || !record || opened.current) return;
    opened.current = true;
    const params = new URLSearchParams(window.location.search);
    const open = openJobsSearch({
      tier,
      record,
      urlTab: params.get("tab"),
      urlFilters: searchFiltersFromParams(params),
    });
    setActive(open.active);
    writeJobsTabParam(open.active);
    const applyFilters = filtersToApplyOnOpen(open, committedCompass.current);
    committedCompass.current = null;
    if (applyFilters) applyRef.current(applyFilters);
  }, [enabled, ready, record, tier]);

  const tabs = record ? visibleSearchTabs(record, tier).map((id) => ({ id, label: SEARCH_TAB_LABEL[id] })) : [];
  const stored = record && active ? (active === "extra" ? record.extra : record[active]) : null;
  const dirty = Boolean(stored && !sameSearchFilters(current, stored));

  const select = useCallback((id: SearchTabId) => {
    const currentRecord = recordRef.current;
    if (!currentRecord) return;
    const filters = id === "blank" ? emptySearchTabFilters() : id === "extra" ? currentRecord.extra : currentRecord[id];
    if (!filters) return;
    setActive(id);
    writeJobsTabParam(id);
    applyRef.current(filters);
  }, []);

  const add = useCallback(() => {
    const currentRecord = recordRef.current;
    if (!currentRecord || !accessToken || !userId || !canAddSearchTab(currentRecord, tier)) return;
    const next = addExtraTab(currentRecord, tier);
    if (!next?.extra) return;
    setRecord(next);
    setActive("extra");
    writeSearchTabCache(userId, next);
    writeJobsTabParam("extra");
    applyRef.current(next.extra);
    void addSearchTabRequest(accessToken).then((saved) => {
      if (!saved) return;
      setRecord(saved);
      writeSearchTabCache(userId, saved);
    });
  }, [accessToken, tier, userId]);

  const save = useCallback(() => {
    const currentRecord = recordRef.current;
    const tab = activeRef.current;
    if (!currentRecord || !tab || tab === "blank" || !accessToken || !userId) return;
    const next = saveSearchTab(currentRecord, tab, currentRef.current, tier);
    if (!next) return;
    setRecord(next);
    writeSearchTabCache(userId, next);
    setSaving(true);
    const filters = tab === "extra" ? next.extra : next[tab];
    if (!filters) {
      setSaving(false);
      return;
    }
    void saveSearchTabRequest(accessToken, tab, filters).then((saved) => {
      setSaving(false);
      if (!saved) return;
      setRecord(saved);
      writeSearchTabCache(userId, saved);
    });
  }, [accessToken, tier, userId]);

  return {
    show: enabled && tabs.length > 0 && active != null,
    tabs,
    active,
    canAdd: Boolean(record && canAddSearchTab(record, tier)),
    canSave: active === "compass" || active === "extra",
    dirty,
    saving,
    select,
    add,
    save,
  };
}
