export const HISTORICAL_SLICE_DAYS = 7;

export function bratislavaDayIndex(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Bratislava",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  const utc = Date.UTC(year, month - 1, day);
  return Math.floor(utc / 86_400_000) % HISTORICAL_SLICE_DAYS;
}

export function sliceForDay<T>(boards: T[], dayIndex: number) {
  const day = ((dayIndex % HISTORICAL_SLICE_DAYS) + HISTORICAL_SLICE_DAYS) % HISTORICAL_SLICE_DAYS;
  return boards.filter((_, index) => index % HISTORICAL_SLICE_DAYS === day);
}
