import { unstable_cache } from "next/cache";
import { CATEGORY_HUBS, categoryAvailability } from "../lib/categories";
import { indexableProfessionPages, professionLinkLabel } from "../lib/professionPages";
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
      professions: indexableProfessionPages(jobs).map((entry) => ({
        href: entry.page.path,
        label: professionLinkLabel(entry.page),
      })),
    };
  },
  ["home-job-links-v1"],
  { revalidate: 300 },
);

export default async function HomeDirectory() {
  const links = await loadHomeJobLinks();
  return <HomeJobLinks categories={links.categories} professions={links.professions} />;
}
