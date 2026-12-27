import { ALERT_MIN_SALARIES } from "./alertPrefs";
import { BOARD_OR_SPLIT } from "./boardListQuery";
import { serializeAlertCompanySlugs } from "./savedCompanies";

export type SeoAlertWorkMode = "remote" | "hybrid" | "remote-hybrid" | "any";

export type SeoAlertFilters = {
  category?: string | null;
  location?: string | null;
  locations?: string[] | null;
  workMode?: SeoAlertWorkMode | string | null;
  salaryMin?: number | null;
  tools?: string[] | null;
  toolsMatch?: "any" | "all" | null;
  sheet?: "jobs" | "companies" | null;
  companies?: string[] | null;
};

function alertSalaryFloor(value: number | null | undefined): number | null {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return (ALERT_MIN_SALARIES as readonly number[]).includes(amount) ? amount : null;
}

/** Alerts URL that keeps the filters of an SEO landing page or the alerts form. */
export function seoAlertsHref(filters: SeoAlertFilters = {}): string {
  const params = new URLSearchParams();
  const category = (filters.category || "").trim();
  if (category && category !== "all") params.set("category", category);

  const places = [
    ...(filters.locations || []),
    ...(filters.location ? [filters.location] : []),
  ]
    .map((place) => place.trim())
    .filter(Boolean);
  if (places.length) params.set("location", places.join(BOARD_OR_SPLIT));

  const workMode = (filters.workMode || "").trim().toLowerCase();
  if (workMode === "remote" || workMode === "hybrid") params.set("workMode", workMode);

  const salaryMin = alertSalaryFloor(filters.salaryMin);
  if (salaryMin) params.set("salaryMin", String(salaryMin));

  const tools = (filters.tools || []).map((tool) => tool.trim()).filter(Boolean);
  if (tools.length) params.set("tools", tools.join(","));
  if (filters.toolsMatch === "all") params.set("toolsMatch", "all");
  if (filters.sheet === "companies") params.set("sheet", "companies");
  const companies = serializeAlertCompanySlugs(filters.companies || []);
  if (companies) params.set("companies", companies);

  const qs = params.toString();
  return qs ? `/alerts?${qs}` : "/alerts";
}

/** Guest signup must return to the same alerts URL, including the landing filters. */
export function alertsAuthHref(returnPath: string): string {
  const from =
    returnPath === "/alerts" || returnPath.startsWith("/alerts?") || returnPath.startsWith("/alerts/")
      ? returnPath
      : "/alerts";
  return `/auth?from=${encodeURIComponent(from)}`;
}
