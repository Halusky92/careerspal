import { formatAlertQueryLabel, parseAlertQuery, serializeAlertQuery, jobMatchesAlertQuery } from "./categories";
import { BOARD_OR_SPLIT, jobMatchesBoardPlaces, salaryMeetsMinimum } from "./boardListQuery";
import { workModeFromPlaceLabel } from "./locationFilter";
import { sharedBoardPlaces } from "./placeCatalog";
import { POSTING_TOOLS } from "./postingTools";

export const ALERT_REGIONS = [
  { id: "anywhere", label: "Anywhere" },
  { id: "europe", label: "Europe" },
  { id: "us", label: "United States" },
  { id: "asia", label: "Asia" },
] as const;

/** Same region and country order as the Jobs location filter and onboarding. */
export function alertPlaceChoices(): { label: string; depth: number }[] {
  return sharedBoardPlaces().map((place) => ({ label: place.label, depth: place.depth }));
}

export const ALERT_WORK_MODES = [
  { id: "any", label: "Any" },
  { id: "remote", label: "Remote" },
  { id: "hybrid", label: "Hybrid" },
] as const;

export type AlertRegion = (typeof ALERT_REGIONS)[number]["id"];
/** Onsite stays readable on older saved alerts. The board does not publish office-only roles. */
export type AlertWorkMode = (typeof ALERT_WORK_MODES)[number]["id"] | "onsite";

export const ALERT_MIN_SALARIES = [0, 60000, 80000, 100000, 120000, 150000] as const;

/** any: a role matches when it lists one selected tool. all is the advanced option. */
export type AlertToolMatch = "any" | "all";

export type AlertPrefs = {
  categories: string;
  minSalary: number | null;
  region: AlertRegion;
  /** Empty means anywhere. Labels match the Jobs location filter. */
  locations: string[];
  workMode: AlertWorkMode;
  tools: string[];
  /** Missing on older rows means any selected tool. */
  toolsMatch: AlertToolMatch;
  /** Missing means the older ceiling check. floor is the onboarding minimum. */
  salaryMode?: "floor" | "reaches";
  token: string;
  lastSentAt?: string | null;
  /** Explicit false = pending double opt-in. Missing on older rows is treated as confirmed. */
  confirmed?: boolean;
};

export type AlertJob = {
  title?: string | null;
  category?: string | null;
  location?: string | null;
  remote_policy?: string | null;
  description?: string | null;
  salary?: string | null;
  tools?: unknown;
  tags?: unknown;
  keywords?: string | null;
};

export type SavedSearch = {
  categories: string;
  minSalary: number | null;
  region: AlertRegion;
  locations?: string[];
  workMode: AlertWorkMode;
  tools: string[];
  toolsMatch?: AlertToolMatch;
  salaryMode?: "floor" | "reaches";
};

const PLACE_LIMIT = 20;

function legacyLocations(region: AlertRegion): string[] {
  if (region === "us") return ["United States"];
  if (region === "europe") return ["Europe"];
  if (region === "asia") return ["Asia"];
  return [];
}

function regionForLocations(locations: string[]): AlertRegion {
  if (locations.length !== 1) return "anywhere";
  const key = locations[0].toLowerCase();
  if (key === "united states") return "us";
  if (key === "europe" || key === "europe / emea") return "europe";
  if (key === "asia") return "asia";
  return "anywhere";
}

function readRegion(value: unknown): AlertRegion {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (text === "europe / emea" || text === "emea") return "europe";
  if (text === "united states" || text === "usa") return "us";
  if (isRegion(text)) return text;
  return "anywhere";
}

function flattenPlaceInput(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap((item) => flattenPlaceInput(item));
  if (typeof value !== "string") return [];
  return value.split(BOARD_OR_SPLIT);
}

/** Jobs-filter labels, plus a city the board menu already uses. Anywhere and work modes are dropped. */
export function normalizeAlertLocations(value: unknown): string[] {
  const catalog = new Map(alertPlaceChoices().map((place) => [place.label.toLowerCase(), place.label]));
  catalog.set("europe / emea", "Europe");
  catalog.set("emea", "Europe");
  catalog.set("usa", "United States");
  catalog.set("u.s.", "United States");
  catalog.set("u.s", "United States");
  catalog.set("us", "United States");
  catalog.set("uk", "United Kingdom");
  catalog.set("u.k.", "United Kingdom");
  const out: string[] = [];
  for (const piece of flattenPlaceInput(value)) {
    const trimmed = piece.trim().replace(/\s+/g, " ");
    if (!trimmed || trimmed.length > 80) continue;
    if (workModeFromPlaceLabel(trimmed)) continue;
    const key = trimmed.toLowerCase();
    if (key === "anywhere" || key === "any location" || key === "everywhere") continue;
    const canonical = catalog.get(key) || trimmed;
    if (out.some((item) => item.toLowerCase() === canonical.toLowerCase())) continue;
    out.push(canonical);
    if (out.length >= PLACE_LIMIT) break;
  }
  return out;
}

/** Chosen places, or the older single region when a saved alert has no locations list. */
export function alertLocations(prefs: { region?: string | null; locations?: string[] | null }): string[] {
  const chosen = normalizeAlertLocations(prefs.locations);
  if (chosen.length) return chosen;
  return legacyLocations(readRegion(prefs.region));
}

export function readAlertToolMatch(value: unknown): AlertToolMatch {
  return value === "all" ? "all" : "any";
}

function readWorkMode(value: unknown): AlertWorkMode {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (text === "remote") return "remote";
  if (text === "hybrid") return "hybrid";
  if (text === "onsite" || text === "on-site") return "onsite";
  return "any";
}

const isRegion = (value: string): value is AlertRegion => ALERT_REGIONS.some((item) => item.id === value);
const isWorkMode = (value: string): value is AlertWorkMode =>
  value === "any" || value === "remote" || value === "hybrid" || value === "onsite";

/** Older alerts stored Remote, Hybrid, and Onsite in the region field. */
function readPlaceAndMode(regionRaw: unknown, modeRaw: unknown): { region: AlertRegion; workMode: AlertWorkMode } {
  const regionText = typeof regionRaw === "string" ? regionRaw : "";
  const modeText = typeof modeRaw === "string" && isWorkMode(modeRaw) ? modeRaw : null;
  if (regionText === "remote" || regionText === "hybrid" || regionText === "onsite") {
    return { region: "anywhere", workMode: modeText && modeText !== "any" ? modeText : regionText };
  }
  return { region: isRegion(regionText) ? regionText : "anywhere", workMode: modeText || "any" };
}

export function normalizeAlertTools(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  const out: string[] = [];
  for (const item of raw) {
    const name = String(item || "").trim();
    const canonical = POSTING_TOOLS.find((tool) => tool.toLowerCase() === name.toLowerCase());
    if (!canonical || out.some((tool) => tool.toLowerCase() === canonical.toLowerCase())) continue;
    out.push(canonical);
  }
  return out.slice(0, 8);
}

function readMinSalary(value: unknown): number | null {
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export function newUnsubToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function parseAlertPrefs(raw?: string | null, existingToken?: string): AlertPrefs {
  const value = (raw || "").trim();
  if (value.startsWith("{")) {
    try {
      const parsed = JSON.parse(value) as Partial<AlertPrefs> & { q?: string };
      const categories = serializeAlertQuery(parseAlertQuery(parsed.categories || parsed.q || "all"));
      const minSalary = readMinSalary(parsed.minSalary);
      const place = readPlaceAndMode(parsed.region, (parsed as { workMode?: unknown }).workMode);
      const modeRaw = (parsed as { salaryMode?: unknown }).salaryMode;
      const storedPlaces = parsed as { locations?: unknown; location?: unknown; toolsMatch?: unknown };
      const locations =
        storedPlaces.locations !== undefined || typeof storedPlaces.location === "string"
          ? normalizeAlertLocations(storedPlaces.locations !== undefined ? storedPlaces.locations : storedPlaces.location)
          : [];
      return {
        categories,
        minSalary,
        salaryMode: modeRaw === "floor" || modeRaw === "reaches" ? modeRaw : undefined,
        region: locations.length ? regionForLocations(locations) : place.region,
        locations,
        workMode: place.workMode,
        tools: normalizeAlertTools((parsed as { tools?: unknown }).tools),
        toolsMatch: readAlertToolMatch(storedPlaces.toolsMatch),
        token: (parsed.token || existingToken || "").trim() || newUnsubToken(),
        lastSentAt: parsed.lastSentAt || null,
        confirmed: typeof parsed.confirmed === "boolean" ? parsed.confirmed : true,
      };
    } catch {
      // fall through
    }
  }
  return {
    categories: serializeAlertQuery(parseAlertQuery(value || "all")),
    minSalary: null,
    region: "anywhere",
    locations: [],
    workMode: "any",
    tools: [],
    toolsMatch: "any",
    token: existingToken || newUnsubToken(),
    lastSentAt: null,
    confirmed: true,
  };
}

export function isGuestAlertConfirmed(prefs: AlertPrefs): boolean {
  return prefs.confirmed !== false;
}

export function serializeAlertPrefs(prefs: AlertPrefs): string {
  const locations = normalizeAlertLocations(prefs.locations);
  const region = locations.length ? regionForLocations(locations) : isRegion(prefs.region) ? prefs.region : "anywhere";
  const tools = normalizeAlertTools(prefs.tools);
  const toolsMatch = prefs.toolsMatch === "all" ? "all" : undefined;
  return JSON.stringify({
    categories: serializeAlertQuery(parseAlertQuery(prefs.categories)),
    minSalary: prefs.minSalary && prefs.minSalary > 0 ? prefs.minSalary : null,
    salaryMode: prefs.salaryMode === "floor" ? "floor" : undefined,
    region,
    ...(locations.length ? { locations } : {}),
    workMode: isWorkMode(prefs.workMode) ? prefs.workMode : "any",
    tools,
    ...(toolsMatch ? { toolsMatch } : {}),
    token: prefs.token || newUnsubToken(),
    lastSentAt: prefs.lastSentAt || null,
    confirmed: prefs.confirmed !== false,
  });
}

function placeBlob(job: AlertJob) {
  return `${job.location || ""} ${job.remote_policy || ""}`.toLowerCase();
}

export function jobMatchesAlertPlaces(job: AlertJob, locations: string[]): boolean {
  const places = normalizeAlertLocations(locations);
  if (places.length === 0) return true;
  return jobMatchesBoardPlaces(
    {
      location: job.location || "",
      remotePolicy: job.remote_policy || "",
      title: job.title || "",
      description: job.description || "",
    },
    places.join(BOARD_OR_SPLIT),
  );
}

export function jobMatchesRegion(job: AlertJob, region: AlertRegion): boolean {
  return jobMatchesAlertPlaces(job, legacyLocations(region));
}

export function jobMatchesWorkMode(job: AlertJob, workMode: AlertWorkMode): boolean {
  if (workMode === "any") return true;
  const blob = placeBlob(job);
  if (workMode === "remote") return blob.includes("remote") && !blob.includes("hybrid");
  if (workMode === "hybrid") return blob.includes("hybrid");
  return blob.includes("onsite") || blob.includes("on-site") || blob.includes("office") || (!blob.includes("remote") && !blob.includes("hybrid"));
}

function storedToolTokens(job: AlertJob): Set<string> {
  const fromList = (value: unknown) =>
    Array.isArray(value) ? value.map((item) => String(item || "").trim().toLowerCase()).filter(Boolean) : [];
  const keywords = String(job.keywords || "")
    .split(/[,|]/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...fromList(job.tools), ...fromList(job.tags), ...keywords]);
}

function jobListsTool(tokens: Set<string>, tool: string) {
  const key = tool.toLowerCase();
  if (key === "make") return tokens.has("make") || tokens.has("make.com");
  if (key === "google sheets") return tokens.has("google sheets") || tokens.has("sheets");
  return tokens.has(key);
}

/** Stored tools, tags, and keywords. Description text alone does not count. Default is any selected tool. */
export function jobHasStoredTools(job: AlertJob, tools: string[], match: AlertToolMatch = "any"): boolean {
  const required = normalizeAlertTools(tools);
  if (required.length === 0) return true;
  const tokens = storedToolTokens(job);
  const listed = required.filter((tool) => jobListsTool(tokens, tool));
  return match === "all" ? listed.length === required.length : listed.length > 0;
}

export function jobMatchesAlertPrefs(job: AlertJob, prefs: AlertPrefs): boolean {
  if (!jobMatchesAlertQuery(job, prefs.categories)) return false;
  if (!jobMatchesAlertPlaces(job, alertLocations(prefs))) return false;
  if (!jobMatchesWorkMode(job, prefs.workMode || "any")) return false;
  if (prefs.minSalary && prefs.minSalary > 0) {
    const mode = prefs.salaryMode === "floor" ? "floor" : "reaches";
    if (!salaryMeetsMinimum(job.salary || "", prefs.minSalary, mode)) return false;
  }
  if (!jobHasStoredTools(job, prefs.tools || [], prefs.toolsMatch === "all" ? "all" : "any")) return false;
  return true;
}

export function parseSavedSearch(raw?: string | null): SavedSearch {
  const prefs = parseAlertPrefs(raw);
  return {
    categories: prefs.categories,
    minSalary: prefs.minSalary,
    region: prefs.region,
    locations: prefs.locations,
    workMode: prefs.workMode,
    tools: prefs.tools || [],
    toolsMatch: prefs.toolsMatch,
    salaryMode: prefs.salaryMode,
  };
}

export function serializeSavedSearch(search: SavedSearch): string {
  const categories = serializeAlertQuery(parseAlertQuery(search.categories));
  const minSalary = search.minSalary && search.minSalary > 0 ? search.minSalary : null;
  const locations = normalizeAlertLocations(search.locations);
  const region = locations.length ? regionForLocations(locations) : isRegion(search.region) ? search.region : "anywhere";
  const workMode = isWorkMode(search.workMode) ? search.workMode : "any";
  const tools = normalizeAlertTools(search.tools);
  const toolsMatch = search.toolsMatch === "all" ? "all" : undefined;
  if (!minSalary && locations.length === 0 && region === "anywhere" && workMode === "any" && tools.length === 0) return categories;
  return JSON.stringify({
    categories,
    minSalary,
    region,
    ...(locations.length ? { locations } : {}),
    workMode,
    tools,
    ...(toolsMatch ? { toolsMatch } : {}),
  });
}

export function savedSearchLabel(raw?: string | null): string {
  const search = parseSavedSearch(raw);
  const parts = [formatAlertQueryLabel(search.categories)];
  if (search.minSalary) parts.push(`$${Math.round(search.minSalary / 1000)}k+`);
  const places = alertLocations(search);
  if (places.length) parts.push(places.join(", "));
  if (search.workMode !== "any") {
    parts.push(ALERT_WORK_MODES.find((item) => item.id === search.workMode)?.label || search.workMode);
  }
  if (search.tools.length > 0) {
    parts.push(search.toolsMatch === "all" ? `all of ${search.tools.join(", ")}` : search.tools.join(", "));
  }
  return parts.join(" · ");
}

export function jobMatchesSavedSearch(job: AlertJob, search: SavedSearch): boolean {
  return jobMatchesAlertPrefs(job, {
    ...search,
    locations: search.locations || [],
    toolsMatch: search.toolsMatch === "all" ? "all" : "any",
    token: "",
    confirmed: true,
  });
}

/** Free account alerts go out on Tuesday, after a role is public. */
export function isWeeklySendDay(now = new Date()): boolean {
  return now.getUTCDay() === 2;
}

export function alertPrefsLabel(prefs: AlertPrefs): string {
  const cats = parseAlertQuery(prefs.categories);
  const catLabel = cats.includes("all") ? "all categories" : cats.join(", ");
  const salary = prefs.minSalary ? `$${Math.round(prefs.minSalary / 1000)}k+` : "any salary";
  const places = alertLocations(prefs);
  const region = places.length ? places.join(", ") : "Anywhere";
  const workMode = ALERT_WORK_MODES.find((item) => item.id === prefs.workMode)?.label || "Any";
  const tools = normalizeAlertTools(prefs.tools);
  const toolLabel =
    tools.length > 0 ? ` · ${prefs.toolsMatch === "all" ? "all of " : ""}${tools.join(", ")}` : "";
  return `${catLabel} · ${salary} · ${region} · ${workMode}${toolLabel}`;
}

export type AlertSearchBody = {
  query?: string;
  categories?: string[] | string;
  minSalary?: number | string;
  region?: string;
  locations?: unknown;
  location?: unknown;
  workMode?: string;
  tools?: unknown;
  toolsMatch?: unknown;
  salaryMode?: unknown;
};

/** The search stored for an alert. A Jobs `location` string uses the same places. */
export function savedSearchFromAlertBody(body: AlertSearchBody): SavedSearch {
  const categories = Array.isArray(body.categories) ? body.categories.join(",") : body.categories || body.query || "all";
  const hasLocations =
    Array.isArray(body.locations) || typeof body.locations === "string" || (typeof body.location === "string" && body.location.trim().length > 0);
  const locations = hasLocations ? normalizeAlertLocations(body.locations !== undefined ? body.locations : body.location) : [];
  const salaryRaw = Number(body.minSalary);
  const salaryMode = body.salaryMode === "floor" || body.salaryMode === "reaches" ? body.salaryMode : undefined;
  return {
    categories,
    minSalary: Number.isFinite(salaryRaw) && salaryRaw > 0 ? salaryRaw : null,
    region: hasLocations ? regionForLocations(locations) : readRegion(body.region),
    locations,
    workMode: readWorkMode(body.workMode),
    tools: normalizeAlertTools(body.tools),
    toolsMatch: readAlertToolMatch(body.toolsMatch),
    salaryMode,
  };
}
