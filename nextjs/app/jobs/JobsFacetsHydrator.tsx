"use client";

import { useLayoutEffect } from "react";
import type { BoardFacets } from "../../lib/boardListQuery";
import { useJobsFacetsSink } from "./JobsFacetsContext";

export default function JobsFacetsHydrator({ facets }: { facets: BoardFacets }) {
  const sink = useJobsFacetsSink();
  useLayoutEffect(() => {
    sink?.(facets);
  }, [facets, sink]);
  return null;
}