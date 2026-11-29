const CANONICAL_ADMIN_EMAIL = "admin@careerspal.com";

function parseEmailList(value: string | undefined) {
  return (value || "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

export function ownerAdminEmails() {
  return [
    ...new Set([
      CANONICAL_ADMIN_EMAIL,
      ...parseEmailList(process.env.ADMIN_OWNER_EMAILS),
      ...parseEmailList(process.env.ADMIN_TEST_EMAILS),
    ]),
  ];
}

export function isOwnerAdminEmail(email?: string | null) {
  const normalized = (email || "").trim().toLowerCase();
  return Boolean(normalized && ownerAdminEmails().includes(normalized));
}

/** Promote only a confirmed owner mailbox. An unverified address must not become admin. */
export function shouldPromoteOwnerAdmin(user: {
  email?: string | null;
  email_confirmed_at?: string | null;
}) {
  return Boolean(user.email_confirmed_at) && isOwnerAdminEmail(user.email);
}
