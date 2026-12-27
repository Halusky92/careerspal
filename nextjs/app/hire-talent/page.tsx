import HireTalent from "../../components/HireTalent";
import { hireTalentLogos } from "../../lib/hireTalentProof";
import { loadPublicBoardHeaderStats, loadPublicCatalogJobs } from "../../lib/publicBoardCounts";

export const dynamic = "force-dynamic";

export default async function HireTalentPage() {
  const [stats, jobs] = await Promise.all([
    loadPublicBoardHeaderStats().catch(() => null),
    loadPublicCatalogJobs().catch(() => []),
  ]);
  return (
    <HireTalent
      companiesHiring={stats?.companies ?? null}
      activeJobs={stats?.active ?? null}
      logos={hireTalentLogos(jobs)}
    />
  );
}
