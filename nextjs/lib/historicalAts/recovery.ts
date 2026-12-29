export function sourceHasOpenRun(status?: string | null) {
  return (status || "").trim().toLowerCase() === "partial";
}

export function shouldSkipHandoffForOpenRun(status?: string | null) {
  return sourceHasOpenRun(status);
}

export function boardsNeedingRecovery(
  rows: Array<{ id: string; enabled?: boolean | null; approval_notes?: string | null }>,
  temporaryNote: string,
) {
  return rows.filter((row) => row.enabled === true && (row.approval_notes || "") === temporaryNote);
}
