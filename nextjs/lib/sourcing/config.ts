/** Boards the morning pipeline refreshes and the seed ingest can publish. */
export const PUBLIC_ATS_SOURCE_TYPES = ["greenhouse", "ashby", "lever", "smartrecruiters", "workable"] as const;

export function getSourcingAutoPublishMinScore(): number {
  const raw = Number.parseInt(process.env.SOURCING_AUTO_PUBLISH_SCORE || "85", 10);
  const n = Number.isFinite(raw) ? raw : 85;
  return Math.min(100, Math.max(0, n));
}

export function getSourcingAutoPublishSupportedSourceTypes(): Set<string> {
  const list = (process.env.SOURCING_AUTO_PUBLISH_SOURCES || PUBLIC_ATS_SOURCE_TYPES.join(","))
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return new Set(list);
}

export function getSourcingCronSecret(): string | null {
  const s = (process.env.SOURCING_CRON_SECRET || "").trim();
  return s ? s : null;
}

