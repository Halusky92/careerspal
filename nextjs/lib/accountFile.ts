export const MAX_ACCOUNT_FILE_URL_CHARS = 12 * 1024 * 1024;

const PDF_MIME = "application/pdf";
const DOC_MIME = "application/msword";
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const CONTENT_PREFIX: Record<string, string> = {
  [PDF_MIME]: "JVBERi0",
  [DOC_MIME]: "0M8R4KGx",
  [DOCX_MIME]: "UEsDB",
};

/** Accept the CV data URL the account page uploads, or say why it was rejected. */
export function prepareAccountFileUrl(
  url: string,
  mimeType: string,
): { url: string } | { error: string } {
  const mime = mimeType.trim().toLowerCase();
  const prefix = CONTENT_PREFIX[mime];
  if (!prefix) return { error: "Unsupported file type." };

  const trimmed = url.trim();
  const comma = trimmed.indexOf(",");
  if (comma < 0) return { error: "Unsupported file type." };
  const header = trimmed.slice(0, comma).toLowerCase();
  const payload = trimmed.slice(comma + 1);
  const normalized = `${header},${payload}`;
  if (normalized.length > MAX_ACCOUNT_FILE_URL_CHARS) return { error: "File is too large." };
  if (/\s/.test(normalized) || normalized.includes("<")) return { error: "Unsupported file type." };

  const typedHeader = header === `data:${mime};base64`;
  const emptyPdfHeader = mime === PDF_MIME && header === "data:;base64";
  if (!typedHeader && !emptyPdfHeader) return { error: "Only a file uploaded from your account is accepted." };
  if (!payload.startsWith(prefix)) return { error: "File content does not match the file type." };
  if (!/^[A-Za-z0-9+/]+=*$/.test(payload)) return { error: "Unsupported file type." };
  return { url: normalized };
}
