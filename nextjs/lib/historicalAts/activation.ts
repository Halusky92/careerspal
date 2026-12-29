import { boardKey, normalizeAts, normalizeRegion } from "./identity";

export type ActivationBoard = {
  ats: string;
  slug: string;
  region: string;
  company?: string | null;
};

export function parseActivationList(raw: unknown): ActivationBoard[] {
  const rows = Array.isArray(raw) ? raw : [];
  const out: ActivationBoard[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const ats = normalizeAts(String(record.ats || record.provider || ""));
    const slug = String(record.slug || "").trim();
    const regionRaw = String(record.region || "").trim();
    if (!ats || !slug || !regionRaw) continue;
    const board = {
      ats,
      slug,
      region: normalizeRegion(regionRaw),
      company: typeof record.company === "string" ? record.company : null,
    };
    const key = boardKey(board);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(board);
  }
  return out;
}

export const TEMPORARY_HANDOFF_NOTE = "historical monitoring handoff temporary";
export const LASTING_ACTIVATION_NOTE = "historical monitoring lasting activation";
