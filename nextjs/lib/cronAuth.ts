import { timingSafeEqual } from "crypto";

function sameSecret(token: string, expected: string): boolean {
  const left = Buffer.from(token);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function cronRequestAuthorized(request: Request): boolean {
  const expected = (process.env.CRON_SECRET || "").trim();
  if (!expected) return false;
  const header = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) return false;
  return sameSecret(match[1], expected);
}
