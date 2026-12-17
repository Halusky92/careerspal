import { createHash } from "crypto";

/** Hash of the fields a re-import is allowed to change. A live URL alone is not this hash. */
export function sourceContentHash(fields: {
  title?: string | null;
  location?: string | null;
  remotePolicy?: string | null;
  salary?: string | null;
  description?: string | null;
}): string {
  const body = [fields.title, fields.location, fields.remotePolicy, fields.salary, fields.description]
    .map((value) => (value || "").replace(/\s+/g, " ").trim())
    .join("\n");
  return createHash("sha256").update(body).digest("hex");
}

export function listingContentChanged(storedHash?: string | null, nextHash?: string | null) {
  if (!nextHash) return false;
  return (storedHash || "") !== nextHash;
}
