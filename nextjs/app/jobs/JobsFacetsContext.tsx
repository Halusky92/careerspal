"use client";

import { createContext, useContext } from "react";
import type { BoardFacets } from "../../lib/boardListQuery";

const JobsFacetsSinkContext = createContext<((facets: BoardFacets) => void) | null>(null);

export function JobsFacetsSinkProvider({
  sink,
  children,
}: {
  sink: (facets: BoardFacets) => void;
  children: React.ReactNode;
}) {
  return <JobsFacetsSinkContext.Provider value={sink}>{children}</JobsFacetsSinkContext.Provider>;
}

export function useJobsFacetsSink() {
  return useContext(JobsFacetsSinkContext);
}