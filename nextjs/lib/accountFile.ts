const MAX_ACCOUNT_FILE_URL_CHARS = 12 * 1024 * 1024;

const BLOCKED_MIME = new Set([
  "text/html",
  "application/xhtml+xml",
  "image/svg+xml",
  "text/javascript",
  "application/javascript",
]);

/** The account page stores a CV as a data URL. Other schemes are not used. */
export function accountFileUrlRejection(url: string, mimeType: string): string | null {
  const trimmed = url.trim();
  const mime = mimeType.trim().toLowerCase();
  if (!trimmed.startsWith("data:")) return "Only a file uploaded from your account is accepted.";
  if (trimmed.length > MAX_ACCOUNT_FILE_URL_CHARS) return "File is too large.";
  if (!/^[a-z0-9][a-z0-9.+-]*\/[a-z0-9][a-z0-9.+-]*$/.test(mime)) return "Unsupported file type.";
  if (BLOCKED_MIME.has(mime)) return "Unsupported file type.";
  const comma = trimmed.indexOf(",");
  if (comma < 0) return "Unsupported file type.";
  const header = trimmed.slice(5, comma).toLowerCase();
  if (!header.includes(";base64")) return "Unsupported file type.";
  const headerMime = header.split(";")[0];
  if (headerMime && BLOCKED_MIME.has(headerMime)) return "Unsupported file type.";
  if (headerMime && headerMime !== mime) return "File type does not match.";
  return null;
}
