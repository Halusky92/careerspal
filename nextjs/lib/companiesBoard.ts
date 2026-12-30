import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { BoardTier } from "./boardAccess";
import type { BoardCompany } from "./companyBoard";
import { BOARD_INDEX_REVALIDATE_SECONDS } from "./boardListQuery";
import { listingsForViewer } from "./listingWindow";
import { isListedOnNicheJob } from "./nicheScope";
import { companiesFromBoard, loadCachedBoardCatalog } from "./publicBoardCatalog";
import { withoutHiddenStatuses } from "./publicListPreview";
import type { Job } from "../types";

const LIST_DESCRIPTION_MAX = 140;

/** The card shows one line. The rest of a company blurb never needs to reach the browser. */
export function companyForList(company: BoardCompany): BoardCompany {
  if (company.description.length <= LIST_DESCRIPTION_MAX) return company;
  return { ...company, description: company.description.slice(0, LIST_DESCRIPTION_MAX).trim() };
}

export function companiesForViewer(jobs: Job[], tier: BoardTier): BoardCompany[] {
  const visible = listingsForViewer(
    withoutHiddenStatuses(jobs.filter((job) => isListedOnNicheJob(job))),
    tier,
  );
  return companiesFromBoard(visible).map(companyForList);
}

const readCompaniesCached = unstable_cache(
  async (tier: BoardTier) => companiesForViewer(await loadCachedBoardCatalog(), tier),
  ["companies-live-roles-v1"],
  { revalidate: BOARD_INDEX_REVALIDATE_SECONDS },
);

/** One derived list per tier. A miss reads the catalog already used by the board. A hit does not. */
export const loadCompaniesForTier = cache(async (tier: BoardTier) => readCompaniesCached(tier));
