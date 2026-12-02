import type { BoardTier } from "../../lib/boardAccess";
import { boardFacets, type BoardListFilters } from "../../lib/boardListQuery";
import { listingsForViewer } from "../../lib/listingWindow";
import { getBoardCatalog } from "../../lib/publicBoardCatalog";
import JobsFacetsHydrator from "./JobsFacetsHydrator";

export default async function JobsFacetsStream({
  filters,
  tier,
}: {
  filters: BoardListFilters;
  tier: BoardTier;
}) {
  const catalog = listingsForViewer(await getBoardCatalog(), tier);
  const facets = boardFacets(catalog, filters);
  return <JobsFacetsHydrator facets={facets} />;
}