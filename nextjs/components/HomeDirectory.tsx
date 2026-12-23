import { unstable_cache } from "next/cache";
import { CATEGORY_HUBS, categoryAvailability } from "../lib/categories";
import { indexableProfessionPages, professionLinkLabel } from "../lib/professionPages";
import { indexableTitleHubPages } from "../lib/titleHubPages";
import { indexableSeoSlicePages } from "../lib/seoSlicePages";
import { loadCachedBoardCatalog } from "../lib/publicBoardCatalog";
import { HomeJobLinks } from "./HomeSales";

const loadHomeJobLinks = unstable_cache(
  async () => {
    const jobs = await loadCachedBoardCatalog().catch(() => []);
    const open = categoryAvailability(jobs, "guest").open;
    return {
      categories: CATEGORY_HUBS.filter((hub) => (open[hub.slug] || 0) > 0).map((hub) => ({
        href: `/categories/${hub.slug}`,
        label: hub.label,
        slug: hub.slug,
      })),
      professions: [
        ...indexableTitleHubPages(jobs).map((entry) => ({
          href: entry.page.path,
          label: entry.page.heading,
        })),
        ...indexableProfessionPages(jobs).map((entry) => ({
          href: entry.page.path,
          label: professionLinkLabel(entry.page),
        })),
        ...indexableSeoSlicePages(jobs).map((entry) => ({
          href: entry.page.path,
          label: entry.page.heading,
        })),
      ],
    };
  },
  ["home-job-links-v4"],
  { revalidate: 300 },
);

export default async function HomeDirectory() {
  const links = await loadHomeJobLinks();
  return <HomeJobLinks categories={links.categories} professions={links.professions} />;
}
