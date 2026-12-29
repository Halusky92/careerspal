export type PlaceKind = "region" | "country" | "city";

export type CatalogPlace = {
  id: string;
  label: string;
  kind: PlaceKind;
  depth: number;
};

type CountryDef = {
  id: string;
  label: string;
  region: string;
  names: string[];
};

type StateDef = { country: string; names: string[] };

type CityDef = { label: string; country: string; names: string[] };

export const BROWSE_REGIONS = ["North America", "Latin America", "Europe", "Asia", "Oceania"] as const;

const REGIONS: { id: string; label: string }[] = [
  { id: "north-america", label: "North America" },
  { id: "latin-america", label: "Latin America" },
  { id: "europe", label: "Europe" },
  { id: "asia", label: "Asia" },
  { id: "oceania", label: "Oceania" },
];

export const BROWSE_COUNTRIES = [
  "United States",
  "Canada",
  "United Kingdom",
  "Ireland",
  "Germany",
  "France",
  "Netherlands",
  "Spain",
  "Italy",
  "Sweden",
  "Norway",
  "Denmark",
  "Finland",
  "Poland",
  "Portugal",
  "Belgium",
  "Austria",
  "Switzerland",
  "Czech Republic",
  "Romania",
  "India",
  "Singapore",
  "Japan",
  "China",
  "Hong Kong",
  "South Korea",
  "Taiwan",
  "Australia",
  "New Zealand",
] as const;

const COUNTRIES: CountryDef[] = [
  { id: "us", label: "United States", region: "north-america", names: ["united states", "usa", "u.s.a", "u.s", "us", "america"] },
  { id: "canada", label: "Canada", region: "north-america", names: ["canada"] },
  { id: "uk", label: "United Kingdom", region: "europe", names: ["united kingdom", "uk", "u.k", "great britain", "britain", "england", "scotland", "wales"] },
  { id: "ireland", label: "Ireland", region: "europe", names: ["ireland"] },
  { id: "germany", label: "Germany", region: "europe", names: ["germany", "deutschland"] },
  { id: "france", label: "France", region: "europe", names: ["france"] },
  { id: "netherlands", label: "Netherlands", region: "europe", names: ["netherlands", "holland"] },
  { id: "spain", label: "Spain", region: "europe", names: ["spain"] },
  { id: "italy", label: "Italy", region: "europe", names: ["italy"] },
  { id: "sweden", label: "Sweden", region: "europe", names: ["sweden"] },
  { id: "norway", label: "Norway", region: "europe", names: ["norway"] },
  { id: "denmark", label: "Denmark", region: "europe", names: ["denmark"] },
  { id: "finland", label: "Finland", region: "europe", names: ["finland"] },
  { id: "poland", label: "Poland", region: "europe", names: ["poland"] },
  { id: "portugal", label: "Portugal", region: "europe", names: ["portugal"] },
  { id: "belgium", label: "Belgium", region: "europe", names: ["belgium"] },
  { id: "austria", label: "Austria", region: "europe", names: ["austria"] },
  { id: "switzerland", label: "Switzerland", region: "europe", names: ["switzerland"] },
  { id: "czech republic", label: "Czech Republic", region: "europe", names: ["czech republic", "czechia"] },
  { id: "romania", label: "Romania", region: "europe", names: ["romania"] },
  { id: "india", label: "India", region: "asia", names: ["india"] },
  { id: "singapore", label: "Singapore", region: "asia", names: ["singapore"] },
  { id: "japan", label: "Japan", region: "asia", names: ["japan"] },
  { id: "china", label: "China", region: "asia", names: ["china"] },
  { id: "hong kong", label: "Hong Kong", region: "asia", names: ["hong kong"] },
  { id: "south korea", label: "South Korea", region: "asia", names: ["south korea", "korea"] },
  { id: "taiwan", label: "Taiwan", region: "asia", names: ["taiwan"] },
  { id: "australia", label: "Australia", region: "oceania", names: ["australia"] },
  { id: "new zealand", label: "New Zealand", region: "oceania", names: ["new zealand"] },
  { id: "brazil", label: "Brazil", region: "latin-america", names: ["brazil", "brasil"] },
  { id: "colombia", label: "Colombia", region: "latin-america", names: ["colombia"] },
];

const US_STATES = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"],
  ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"], ["DC", "District of Columbia"], ["FL", "Florida"],
  ["GA", "Georgia"], ["HI", "Hawaii"], ["IA", "Iowa"], ["ID", "Idaho"], ["IL", "Illinois"], ["IN", "Indiana"],
  ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"], ["MA", "Massachusetts"], ["MD", "Maryland"],
  ["ME", "Maine"], ["MI", "Michigan"], ["MN", "Minnesota"], ["MO", "Missouri"], ["MS", "Mississippi"],
  ["MT", "Montana"], ["NC", "North Carolina"], ["ND", "North Dakota"], ["NE", "Nebraska"], ["NH", "New Hampshire"],
  ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NV", "Nevada"], ["NY", "New York"], ["OH", "Ohio"],
  ["OK", "Oklahoma"], ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"],
  ["SD", "South Dakota"], ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VA", "Virginia"],
  ["VT", "Vermont"], ["WA", "Washington"], ["WI", "Wisconsin"], ["WV", "West Virginia"], ["WY", "Wyoming"],
];

const CA_PROVINCES = [
  ["AB", "Alberta"], ["BC", "British Columbia"], ["MB", "Manitoba"], ["NB", "New Brunswick"],
  ["NL", "Newfoundland", "Newfoundland and Labrador"], ["NS", "Nova Scotia"], ["NT", "Northwest Territories"],
  ["NU", "Nunavut"], ["ON", "Ontario"], ["PE", "Prince Edward Island"], ["QC", "Quebec"],
  ["SK", "Saskatchewan"], ["YT", "Yukon"],
];

const STATES: StateDef[] = [
  ...US_STATES.map((names) => ({ country: "us", names: names.map((name) => name.toLowerCase()) })),
  ...CA_PROVINCES.map((names) => ({ country: "canada", names: names.map((name) => name.toLowerCase()) })),
];

const CITIES: CityDef[] = [
  { label: "San Francisco", country: "us", names: ["san francisco", "south san francisco", "sf"] },
  { label: "New York", country: "us", names: ["new york", "new york city", "nyc"] },
  { label: "Chicago", country: "us", names: ["chicago"] },
  { label: "Seattle", country: "us", names: ["seattle"] },
  { label: "Austin", country: "us", names: ["austin"] },
  { label: "Los Angeles", country: "us", names: ["los angeles"] },
  { label: "Boston", country: "us", names: ["boston"] },
  { label: "Denver", country: "us", names: ["denver"] },
  { label: "Atlanta", country: "us", names: ["atlanta"] },
  { label: "San Diego", country: "us", names: ["san diego"] },
  { label: "Dallas", country: "us", names: ["dallas"] },
  { label: "Houston", country: "us", names: ["houston"] },
  { label: "Miami", country: "us", names: ["miami"] },
  { label: "Washington", country: "us", names: ["washington dc", "washington, d.c", "d.c"] },
  { label: "Toronto", country: "canada", names: ["toronto"] },
  { label: "Vancouver", country: "canada", names: ["vancouver"] },
  { label: "Montreal", country: "canada", names: ["montreal", "montréal"] },
  { label: "London", country: "uk", names: ["london"] },
  { label: "Berlin", country: "germany", names: ["berlin"] },
  { label: "Amsterdam", country: "netherlands", names: ["amsterdam"] },
  { label: "Dublin", country: "ireland", names: ["dublin"] },
  { label: "Paris", country: "france", names: ["paris"] },
  { label: "Singapore", country: "singapore", names: ["singapore"] },
];

const COUNTRY_BY_NAME = new Map<string, CountryDef>();
for (const country of COUNTRIES) {
  for (const name of country.names) COUNTRY_BY_NAME.set(name, country);
}
const STATE_BY_NAME = new Map<string, StateDef>();
for (const state of STATES) {
  for (const name of state.names) STATE_BY_NAME.set(name, state);
}
const CITY_BY_NAME = new Map<string, CityDef>();
for (const city of CITIES) {
  for (const name of city.names) CITY_BY_NAME.set(name, city);
}
const COUNTRY_BY_ID = new Map(COUNTRIES.map((country) => [country.id, country]));

const JUNK = /^(remote|hybrid|onsite|on-site|on site|in-office|in office|office|hq|headquarters|select locations|various|multiple|multiple locations|anywhere|worldwide|world-wide|global|international|not specified)$/i;

const cityId = (countryId: string, label: string) => `city:${countryId}:${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

const WORD_PATTERNS = new Map<string, RegExp>();

function word(text: string, token: string) {
  let pattern = WORD_PATTERNS.get(token);
  if (!pattern) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    pattern = new RegExp(`(?:^|[^a-z])${escaped}(?:[^a-z]|$)`, "i");
    WORD_PATTERNS.set(token, pattern);
  }
  return pattern.test(text);
}

function tidyToken(value: string) {
  return value.trim().replace(/^[-–—\s]+|[-–—\s]+$/g, "").replace(/\s+/g, " ");
}

function tokensOf(text: string) {
  return text
    .replace(/\b(?:fully remote|remote-first|remote|hybrid|onsite|on-site|on site|in-office|in office)\b/gi, " ")
    .replace(/[()]/g, " ")
    .split(/\s*(?:,|•|·|\||\/|;|:)\s*/)
    .flatMap((part) => part.split(/\s+or\s+/i))
    .map(tidyToken)
    .filter(Boolean);
}

function titleCity(value: string) {
  return value
    .split(/\s+/)
    .map((word) => (word.length <= 2 && word === word.toUpperCase() ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()))
    .join(" ");
}

export type ParsedPlace = {
  ids: Set<string>;
  countries: string[];
  states: string[];
  cities: { id: string; label: string }[];
};

/** Drop a stored exclusion or province suffix so those names are not read as the job city. */
export function placeTextWithoutStoredLimit(raw: string): string {
  return (raw || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s(?:·\s)?(?:excluding\s+.+|British Columbia,.+)$/i, "")
    .trim();
}

export function parsePlaceText(raw: string): ParsedPlace {
  const text = placeTextWithoutStoredLimit(raw);
  const ids = new Set<string>();
  const countries: string[] = [];
  const states: string[] = [];
  const cities: { id: string; label: string }[] = [];
  const seenCities = new Set<string>();

  const addCountry = (id: string) => {
    const country = COUNTRY_BY_ID.get(id);
    if (!country || ids.has(country.id)) return;
    ids.add(country.id);
    ids.add(country.region);
    countries.push(country.label);
  };
  const addCity = (label: string, countryId: string) => {
    const id = cityId(countryId, label);
    if (seenCities.has(id)) return;
    seenCities.add(id);
    ids.add(id);
    cities.push({ id, label });
    addCountry(countryId);
  };

  const lower = text.toLowerCase();
  if (word(lower, "europe") || word(lower, "european") || word(lower, "emea") || word(lower, "eea") || word(lower, "eu")) ids.add("europe");
  if (word(lower, "asia") || word(lower, "apac")) ids.add("asia");
  if (word(lower, "north america")) ids.add("north-america");
  if (word(lower, "latin america") || word(lower, "latam") || word(lower, "south america")) ids.add("latin-america");
  if (word(lower, "oceania")) ids.add("oceania");
  for (const city of CITIES) {
    if (city.names.some((name) => word(lower, name))) addCity(city.label, city.country);
  }

  for (const segment of text.split(/\s*;\s*/)) {
    for (const part of segment.split(/\s+or\s+/i)) {
      const pair = part.match(
        /^\s*([A-Za-z][A-Za-z .'-]{1,40}?),\s*([A-Za-z]{2}|[A-Za-z][A-Za-z ]{2,20})(?:,|\s|\(|$)/,
      );
      if (!pair) continue;
      const cityName = pair[1].replace(/\b(hq|office|hybrid|remote)\b/gi, " ").replace(/\s+/g, " ").trim();
      const region = pair[2].trim();
      const state = STATE_BY_NAME.get(region.toLowerCase().replace(/\./g, ""));
      if (!cityName || !state || JUNK.test(cityName)) continue;
      const known = CITY_BY_NAME.get(cityName.toLowerCase());
      if (known) {
        if (known.country === state.country) addCity(known.label, known.country);
        continue;
      }
      addCity(titleCity(cityName), state.country);
    }
  }

  const leftovers: string[] = [];
  let stateCountry = "";
  for (const token of tokensOf(text)) {
    const key = token.toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
    const country = COUNTRY_BY_NAME.get(key) || COUNTRY_BY_NAME.get(token.toLowerCase());
    if (country) {
      addCountry(country.id);
      continue;
    }
    const state = STATE_BY_NAME.get(key);
    if (state) {
      addCountry(state.country);
      stateCountry = state.country;
      const stateLabel = state.names.find((name) => name.length > 2) || token;
      if (!states.includes(titleCity(stateLabel))) states.push(titleCity(stateLabel));
      continue;
    }
    if (CITY_BY_NAME.has(key)) continue;
    if (JUNK.test(token) || !/[a-z]/i.test(token) || token.length < 2) continue;
    leftovers.push(token);
  }
  const regionWord = /^(north america|south america|europe|asia|oceania|americas|america|amer|emea|apac|latam|noram)$/i;
  const cityTokens = leftovers.filter((token) => {
    const key = token.toLowerCase();
    if (regionWord.test(key) || JUNK.test(token) || /^[A-Z]{2,5}$/.test(token) || /\bonly\b/i.test(token)) return false;
    if (/^\d/.test(token) || /\ballowed states\b/i.test(token) || /\bexcluding\b/i.test(token)) return false;
    if (COUNTRIES.some((country) => key === country.label.toLowerCase() || key.startsWith(`${country.label.toLowerCase()} `))) return false;
    return true;
  });
  const cityToken = cityTokens[0];
  const countryFromLabel = countries.length === 1 ? COUNTRIES.find((country) => country.label === countries[0]) : undefined;
  const leftoverCountry = stateCountry || countryFromLabel?.id || "";
  if (leftoverCountry && cityToken && cities.length === 0) addCity(titleCity(cityToken), leftoverCountry);
  return { ids, countries, states, cities };
}

/** One place line: city, then state or country. Aliases such as USA and UK use the full name. */
export function formatPlaceText(raw: string): string {
  const parsed = parsePlaceText(raw);
  const city = parsed.cities.map((item) => item.label).filter((label) => !parsed.countries.includes(label)).join(", ");
  const country = parsed.countries.join(" or ");
  if (city && parsed.countries.length === 1) return `${city}, ${country}`;
  if (city) return city;
  if (parsed.states.length === 1 && parsed.countries.length === 1) return `${parsed.states[0]}, ${country}`;
  if (country) return country;
  return "";
}

export function placeIdsFromText(raw: string): Set<string> {
  return parsePlaceText(raw).ids;
}

const AMBIGUOUS_COUNTRY_NAME = new Set([
  "us",
  "uk",
  "u.s",
  "u.s.a",
  "america",
  // These aliases sit inside other place names (New South Wales, New England, Holland).
  "wales",
  "england",
  "scotland",
  "britain",
  "great britain",
  "holland",
]);

/**
 * Country ids named in a location line.
 * A country inside a longer phrase still counts. "North America" does not become the United States.
 */
export function countryIdsNamedIn(raw: string): string[] {
  const ids = new Set<string>();
  const collect = (text: string) => {
    for (const id of parsePlaceText(text).ids) {
      if (COUNTRY_BY_ID.has(id)) ids.add(id);
    }
  };
  const text = (raw || "").replace(/\s+/g, " ").trim();
  if (!text) return [];
  collect(text);
  const lower = text.toLowerCase();
  for (const country of COUNTRIES) {
    for (const name of country.names) {
      if (name.length < 4 || AMBIGUOUS_COUNTRY_NAME.has(name)) continue;
      if (word(lower, name)) ids.add(country.id);
    }
  }
  for (const state of STATES) {
    for (const name of state.names) {
      if (name.length < 4) continue;
      if (word(lower, name)) ids.add(state.country);
    }
  }
  for (const segment of text.split(/[-/|,;]+/)) {
    const bit = segment.replace(/[()]/g, " ").trim();
    if (bit.length >= 2 && bit.length <= 40) collect(bit);
  }
  return [...ids];
}

/** Regions and countries, in the Jobs filter and onboarding order. Cities stay on the live board menu. */
export function sharedBoardPlaces(): CatalogPlace[] {
  const present = new Set<string>([...REGIONS.map((region) => region.id), ...COUNTRIES.map((country) => country.id)]);
  return locationOptionsFromIds(present);
}

export function locationOptionsFromIds(
  present: Set<string>,
  optionsInit?: { keepDuplicateCityLabels?: boolean },
): CatalogPlace[] {
  const options: CatalogPlace[] = [];
  const usedLabels = new Set<string>();
  const keepDuplicateCityLabels = Boolean(optionsInit?.keepDuplicateCityLabels);
  const push = (id: string, label: string, kind: PlaceKind, depth: number) => {
    if (!present.has(id)) return;
    const key = label.toLowerCase();
    if (usedLabels.has(key) && !(keepDuplicateCityLabels && kind === "city")) return;
    usedLabels.add(key);
    options.push({ id, label, kind, depth });
  };
  for (const region of REGIONS) {
    const countries = COUNTRIES.filter((country) => country.region === region.id && present.has(country.id));
    if (!present.has(region.id) && countries.length === 0) continue;
    push(region.id, region.label, "region", 0);
    for (const country of countries) {
      push(country.id, country.label, "country", 1);
      const cities = [...present]
        .filter((id) => id.startsWith(`city:${country.id}:`))
        .map((id) => ({ id, label: cityLabel(id) }))
        .sort((a, b) => a.label.localeCompare(b.label));
      for (const city of cities) {
        if (city.label.toLowerCase() === country.label.toLowerCase()) continue;
        push(city.id, city.label, "city", 2);
      }
    }
  }
  return options;
}

function cityLabel(id: string) {
  const slug = id.split(":").slice(2).join(":");
  const known = CITIES.find((city) => cityId(city.country, city.label) === id);
  if (known) return known.label;
  return slug.split("-").map((part) => titleCity(part)).join(" ");
}

/** Country name for a catalog city id such as city:uk:cambridge. */
export function cityPlaceCountryLabel(id: string): string {
  if (!id.startsWith("city:")) return "";
  return COUNTRY_BY_ID.get(id.split(":")[1] || "")?.label || "";
}

const STATIC_LABELS = new Map<string, string>();
for (const region of REGIONS) STATIC_LABELS.set(region.label.toLowerCase(), region.id);
for (const country of COUNTRIES) STATIC_LABELS.set(country.label.toLowerCase(), country.id);
for (const city of CITIES) STATIC_LABELS.set(city.label.toLowerCase(), cityId(city.country, city.label));

/** Country, state, city, or region for a menu row. A known city stays a city when it shares a state name. */
export function placeKindLabel(kind: PlaceKind, label = ""): "Country" | "State" | "City" | "Region" {
  if (kind === "country") return "Country";
  if (kind === "city") return "City";
  const key = label.trim().toLowerCase().replace(/\./g, "");
  if (key && STATES.some((state) => state.names.some((name) => name.length > 2 && name === key))) return "State";
  return "Region";
}

/** A chosen menu label matches a job when the job carries that place or anything inside it. */
export function placeLabelMatches(ids: Set<string>, label: string): boolean {
  const key = label.trim().toLowerCase();
  if (!key) return true;
  const staticId = STATIC_LABELS.get(key);
  if (staticId) return ids.has(staticId);
  for (const id of ids) {
    if (id.startsWith("city:") && cityLabel(id).toLowerCase() === key) return true;
  }
  const parsed = parsePlaceText(label);
  if (parsed.ids.size > 0) return [...parsed.ids].every((id) => ids.has(id));
  return false;
}
