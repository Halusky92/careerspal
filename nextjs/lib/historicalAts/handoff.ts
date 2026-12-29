import { candidateIdentity, identityKey, type CandidateIdentity } from "./identity";

export type ApprovedCandidate = CandidateIdentity & {
  applyUrl?: string | null;
  company?: string | null;
};

export type BoardCandidate = CandidateIdentity & {
  eligible?: boolean;
};

export function parseApprovedList(raw: unknown): ApprovedCandidate[] {
  const rows = Array.isArray(raw) ? raw : [];
  const out: ApprovedCandidate[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const identity = candidateIdentity({
      ats: String(record.ats || record.provider || ""),
      slug: String(record.slug || ""),
      region: String(record.region || ""),
      jobId: String(record.jobId || record.job_id || record.id || ""),
    });
    if (!identity) continue;
    const key = identityKey(identity);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      ...identity,
      applyUrl: typeof record.applyUrl === "string" ? record.applyUrl : typeof record.apply_url === "string" ? record.apply_url : null,
      company: typeof record.company === "string" ? record.company : typeof record.company_name === "string" ? record.company_name : null,
    });
  }
  return out;
}

export function approvedKeySet(approved: ApprovedCandidate[]) {
  return new Set(approved.map((row) => identityKey(row)));
}

/** Only explicitly approved identities may publish. Other candidates on the same board stay unpublished. */
export function selectApprovedForPublish(boardCandidates: BoardCandidate[], approved: ApprovedCandidate[]) {
  const allowed = approvedKeySet(approved);
  return boardCandidates.filter((candidate) => allowed.has(identityKey(candidate)));
}

export function unapprovedCandidates(boardCandidates: BoardCandidate[], approved: ApprovedCandidate[]) {
  const allowed = approvedKeySet(approved);
  return boardCandidates.filter((candidate) => !allowed.has(identityKey(candidate)));
}

export function handoffPublishPlan(args: {
  approved: ApprovedCandidate[];
  boardCandidates: BoardCandidate[];
}) {
  const publish = selectApprovedForPublish(args.boardCandidates, args.approved);
  const blocked = unapprovedCandidates(args.boardCandidates, args.approved);
  return {
    publishExternalJobIds: publish.map((row) => row.jobId),
    publishIdentities: publish,
    blockedIdentities: blocked,
    unrestrictedBoardPublish: false,
    callPublish: publish.length > 0,
  };
}

/** During first-days handoff, a board that was not already enabled is not left on the nightly unrestricted queue. */
export function restoreBoardEnabledAfterHandoff(wasEnabled: boolean) {
  return wasEnabled === true;
}
