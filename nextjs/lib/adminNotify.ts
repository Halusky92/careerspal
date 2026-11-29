import { ownerAdminEmails } from "./adminAccess";

const SUPPORT = "info@careerspal.com";

export function adminNotifyEmails(extra: string[] = []) {
  return [
    ...new Set(
      [process.env.ADMIN_NOTIFICATION_EMAIL || SUPPORT, SUPPORT, ...ownerAdminEmails(), ...extra]
        .flatMap((value) => String(value || "").split(","))
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}
