export type CandidateDirectoryActor = {
  signedIn: boolean;
  role?: string | null;
  hasActiveMembership?: boolean;
  createdCompany?: boolean;
  postedEmployerJob?: boolean;
};

/**
 * Candidate directory and résumé access.
 * A self-serve employer role is not enough. Premium is a candidate plan, not hiring access.
 */
export function canReadCandidateDirectory(actor: CandidateDirectoryActor): boolean {
  if (!actor.signedIn) return false;
  if (actor.role === "admin") return true;
  if (actor.hasActiveMembership) return true;
  if (actor.createdCompany) return true;
  if (actor.postedEmployerJob) return true;
  return false;
}

export function canReadCandidateResume(input: {
  isOwner: boolean;
  actor: CandidateDirectoryActor;
}): boolean {
  if (input.isOwner) return true;
  return canReadCandidateDirectory(input.actor);
}
