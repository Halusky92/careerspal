/** Companies with a presence on the board. Never rounds up past the real count. */
export function heroCompanyLine(count: number): string | null {
  if (!Number.isFinite(count) || count < 1) return null;
  const companies = Math.floor(count);
  if (companies >= 300) return "300+ verified companies";
  if (companies === 1) return "1 company";
  return `${companies.toLocaleString("en-US")} companies`;
}
