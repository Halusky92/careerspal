import { CANONICAL_ORIGIN } from "./alerts/siteUrl";
import { createJobSlug } from "./jobs";

/** Public proof that this host may submit URLs. The matching file is in /public. */
export const INDEXNOW_KEY = "c7e4b1a09f6d4e2a8b3c5d7e1f9a0b2c";

/**
 * Bing still showed this page after the role left the board.
 * The nightly cleanup asks Bing to recrawl it until the result drops.
 */
export const INDEXNOW_BACKFILL_URLS = [
  `${CANONICAL_ORIGIN}/jobs/manager-inside-sales-commercial--ada7bc1b-f28a-4e9e-a349-ca890e490621`,
];

export function jobRemovalUrl(job: { id: string; title?: string | null }): string {
  return `${CANONICAL_ORIGIN}/jobs/${createJobSlug({ id: job.id, title: job.title || "role" })}`;
}

export function indexNowPayload(urls: string[]) {
  const urlList = [...new Set(urls.map((url) => url.trim()).filter((url) => url.startsWith(`${CANONICAL_ORIGIN}/`)))].slice(0, 10000);
  return {
    host: "www.careerspal.com",
    key: INDEXNOW_KEY,
    keyLocation: `${CANONICAL_ORIGIN}/${INDEXNOW_KEY}.txt`,
    urlList,
  };
}

export function indexNowShouldSend(): boolean {
  if (process.env.INDEXNOW_DISABLED === "1") return false;
  if (process.env.NODE_TEST_CONTEXT) return false;
  return true;
}

/** Ask Bing (and other IndexNow engines) to recrawl URLs that now 404. */
export async function notifyIndexNow(urls: string[], fetchImpl: typeof fetch = fetch): Promise<number> {
  const payload = indexNowPayload(urls);
  if (!indexNowShouldSend() || payload.urlList.length === 0) return 0;
  try {
    const response = await fetchImpl("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });
    return response.ok ? payload.urlList.length : 0;
  } catch {
    return 0;
  }
}
