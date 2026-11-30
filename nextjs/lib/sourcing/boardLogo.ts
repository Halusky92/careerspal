import { atsBoardFromApplyUrl, boardLogoFromHtml } from "../companyLogoUrl";

export async function fetchPublicBoardLogo(applyUrl: string): Promise<string | null> {
  const board = atsBoardFromApplyUrl(applyUrl);
  if (!board || board.provider === "ashby") return null;
  const response = await fetch(board.pageUrl, {
    headers: { Accept: "text/html", "User-Agent": "CareersPalSourcing/1.0" },
    signal: AbortSignal.timeout(12_000),
    cache: "no-store",
  });
  if (!response.ok) return null;
  return boardLogoFromHtml(await response.text());
}
