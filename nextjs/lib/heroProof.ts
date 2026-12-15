import type { HiringEmployer } from "./companyBoard";
import { isDirectoryLogo, isWeakCompanyLogo } from "./companyLogoUrl";

export type HeroFace = {
  name: string;
  slug: string;
  logo: string;
};

export const HERO_FACE_LIMIT = 6;

/** The six logos beside the company line. Chosen once, then rendered as-is. */
export function heroFaces(employers: HiringEmployer[]): HeroFace[] {
  const faces: HeroFace[] = [];
  for (const employer of employers) {
    const logo = (employer.logo || "").trim();
    const slug = (employer.slug || "").trim();
    const name = (employer.name || "").trim();
    if (!name || !slug || !logo || isDirectoryLogo(logo) || isWeakCompanyLogo(logo)) continue;
    faces.push({ name, slug, logo });
    if (faces.length === HERO_FACE_LIMIT) break;
  }
  return faces;
}

/** Companies with a presence on the board. Never rounds up past the real count. */
export function heroCompanyLine(count: number): string | null {
  if (!Number.isFinite(count) || count < 1) return null;
  const companies = Math.floor(count);
  if (companies >= 300) return "300+ verified companies";
  if (companies === 1) return "1 company";
  return `${companies.toLocaleString("en-US")} companies`;
}
