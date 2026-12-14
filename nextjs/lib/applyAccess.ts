import type { BoardTier } from "./boardAccess";

export type ApplyDecision =
  | { kind: "missing" }
  | { kind: "closed" }
  | { kind: "signup" }
  | { kind: "plan" }
  | { kind: "no_link" }
  | { kind: "redirect" };

/** Who may open the employer page. The URL is attached only after this returns redirect. */
export function decideApplyAccess(input: {
  found: boolean;
  status?: string | null;
  tier: BoardTier;
  applyReady: boolean;
}): ApplyDecision {
  if (!input.found) return { kind: "missing" };
  if (input.status !== "published") return { kind: "closed" };
  if (input.tier === "guest") return { kind: "signup" };
  if (input.tier !== "paid") return { kind: "plan" };
  if (!input.applyReady) return { kind: "no_link" };
  return { kind: "redirect" };
}

export function omitPublicApplyUrl<T extends { applyUrl?: string | null }>(job: T): T {
  return { ...job, applyUrl: "" };
}
