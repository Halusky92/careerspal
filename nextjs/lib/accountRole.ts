const SELF_SERVE_ROLES = new Set(["candidate", "employer"]);

export type SelfServeRoleResult =
  | { ok: true; role: "candidate" | "employer"; unchanged: boolean }
  | { ok: false; status: 400 | 403; error: string; role?: string };

/** Users may keep or return to candidate. Employer is granted by the server, not by this request. */
export function decideSelfServeRole(input: {
  currentRole?: string | null;
  requestedRole?: string | null;
}): SelfServeRoleResult {
  const requested = (input.requestedRole || "").trim();
  if (!SELF_SERVE_ROLES.has(requested)) {
    return { ok: false, status: 400, error: "Invalid role." };
  }
  const current = (input.currentRole || "candidate").trim() || "candidate";
  if (current === "admin") {
    return { ok: false, status: 403, error: "Admin role cannot be switched here.", role: "admin" };
  }
  if (requested === "employer" && current !== "employer") {
    return {
      ok: false,
      status: 403,
      error: "Employer access is granted with company membership or an admin review.",
      role: current,
    };
  }
  return {
    ok: true,
    role: requested as "candidate" | "employer",
    unchanged: requested === current,
  };
}
