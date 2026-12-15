import { unstable_cache } from "next/cache";
import type { HiringEmployer } from "./companyBoard";
import { isDirectoryLogo, isWeakCompanyLogo } from "./companyLogoUrl";

export type HeroFace = {
  name: string;
  slug: string;
  logo: string;
};

export const HERO_FACE_LIMIT = 6;

function heroFaceCandidates(employers: HiringEmployer[]): HeroFace[] {
  const faces: HeroFace[] = [];
  for (const employer of employers) {
    const logo = (employer.logo || "").trim();
    const slug = (employer.slug || "").trim();
    const name = (employer.name || "").trim();
    if (!name || !slug || !logo || isDirectoryLogo(logo) || isWeakCompanyLogo(logo)) continue;
    faces.push({ name, slug, logo });
  }
  return faces;
}

/** The first logos beside the company line, before a file check. */
export function heroFaces(employers: HiringEmployer[]): HeroFace[] {
  return heroFaceCandidates(employers).slice(0, HERO_FACE_LIMIT);
}

/** True when the response body is an image, not an error page. */
export function looksLikeImage(bytes: Uint8Array, contentType = ""): boolean {
  const type = contentType.toLowerCase();
  if (type.includes("text/html") || type.includes("application/json") || type.includes("text/plain")) return false;
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  if (bytes.length >= 3 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return true;
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return true;
  }
  if (bytes.length >= 4 && bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1 && bytes[3] === 0) return true;
  const head = new TextDecoder("utf-8", { fatal: false }).decode(bytes.slice(0, 80)).trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return true;
  return type.includes("image/svg") && !head.startsWith("<!doctype html") && !head.startsWith("<html");
}

/** The logo URL returns an image file. A missing or broken file does not. */
export async function logoFileLoads(url: string): Promise<boolean> {
  const logo = url.trim();
  if (!/^https?:\/\//i.test(logo)) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(logo, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { Range: "bytes=0-79", Accept: "image/*,*/*;q=0.8", "User-Agent": "CareersPal" },
    });
    if (!(response.ok || response.status === 206)) return false;
    const reader = response.body?.getReader();
    if (!reader) return false;
    const { value } = await reader.read();
    await reader.cancel().catch(() => undefined);
    if (!value || value.byteLength < 8) return false;
    return looksLikeImage(value, response.headers.get("content-type") || "");
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const cachedLogoFileLoads = unstable_cache(async (url: string) => logoFileLoads(url), ["hero-logo-loads-v1"], {
  revalidate: 60 * 60,
});

/** Logos whose files load, in employer order. Broken and missing files are left out. */
export async function heroFacesThatLoad(
  employers: HiringEmployer[],
  loads: (url: string) => Promise<boolean> = logoFileLoads,
): Promise<HeroFace[]> {
  const check = loads === logoFileLoads ? (url: string) => cachedLogoFileLoads(url) : loads;
  const candidates = heroFaceCandidates(employers);
  const checks = await Promise.all(candidates.map(async (face) => ((await check(face.logo)) ? face : null)));
  const loaded: HeroFace[] = [];
  for (const face of checks) {
    if (!face) continue;
    loaded.push(face);
    if (loaded.length === HERO_FACE_LIMIT) break;
  }
  return loaded;
}

/** Companies with a presence on the board. Never rounds up past the real count. */
export function heroCompanyLine(count: number): string | null {
  if (!Number.isFinite(count) || count < 1) return null;
  const companies = Math.floor(count);
  if (companies >= 300) return "300+ verified companies";
  if (companies === 1) return "1 company";
  return `${companies.toLocaleString("en-US")} companies`;
}
