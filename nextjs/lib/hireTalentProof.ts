import type { Job } from "../types";
import { isDirectoryLogo, isGenericHostedIcon, isSocialPreviewImage, isWeakCompanyLogo } from "./companyLogoUrl";

export type HireTalentLogo = {
  name: string;
  logo: string;
};

/** A stored company mark. Favicons and invented fallbacks do not count. */
export function isRealCompanyLogo(url?: string | null): boolean {
  const raw = (url || "").trim();
  if (!raw) return false;
  if (isWeakCompanyLogo(raw) || isGenericHostedIcon(raw) || isDirectoryLogo(raw) || isSocialPreviewImage(raw)) {
    return false;
  }
  if (/favicon/i.test(raw)) return false;
  return raw.startsWith("/") || /^https?:\/\//i.test(raw);
}

/** Unique live-board companies that already have a real logo. */
export function hireTalentLogos(jobs: Array<Pick<Job, "company" | "logo">>, limit = 8): HireTalentLogo[] {
  const seen = new Set<string>();
  const logos: HireTalentLogo[] = [];
  for (const job of jobs) {
    const name = (job.company || "").trim();
    const logo = (job.logo || "").trim();
    if (!name || !isRealCompanyLogo(logo)) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    logos.push({ name, logo });
    if (logos.length >= limit) break;
  }
  return logos;
}
