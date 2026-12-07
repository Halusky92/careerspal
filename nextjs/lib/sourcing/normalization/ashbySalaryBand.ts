import { parsePlaceText } from "../../placeCatalog";

type TierComponent = {
  compensationType?: string | null;
  minValue?: number | null;
  maxValue?: number | null;
  currencyCode?: string | null;
  interval?: string | null;
};

export type AshbyCompensationTier = {
  title?: string | null;
  tierName?: string | null;
  name?: string | null;
  components?: TierComponent[] | null;
};

export type SelectedSalaryBand = {
  label: string;
  currency: string;
  min: number;
  max: number;
  period: string;
};

type Kind = "specific" | "carveout" | "residual-us" | "residual-ca";

type Band = SelectedSalaryBand & { kind: Kind };

const ALLOWED = new Set(["United States", "Canada", "United Kingdom"]);
const CURRENCY_FOR_COUNTRY: Record<string, string> = {
  "United States": "USD",
  Canada: "CAD",
  "United Kingdom": "GBP",
};

function labelOf(tier: AshbyCompensationTier) {
  return String(tier.title || tier.tierName || tier.name || "").trim();
}

function kindFor(label: string): Kind {
  const text = label.toLowerCase();
  if (/outside of|excluding|except\b/.test(text)) return "carveout";
  if (/all other|other us|rest of (the )?us|remainder/.test(text)) return "residual-us";
  if (/all locations in canada|anywhere in canada|rest of canada/.test(text)) return "residual-ca";
  return "specific";
}

function baseBand(tier: AshbyCompensationTier): Band | null {
  const label = labelOf(tier);
  const components = (tier.components || []).filter((component) => {
    const type = String(component.compensationType || "").toLowerCase();
    const salary = !type || type.includes("salary") || type.includes("base");
    return salary && (typeof component.minValue === "number" || typeof component.maxValue === "number");
  });
  const keys = new Set(components.map((component) => `${component.currencyCode}:${component.minValue}:${component.maxValue}`));
  if (keys.size !== 1) return null;
  const component = components[0];
  const currency = String(component.currencyCode || "").trim().toUpperCase();
  const min = typeof component.minValue === "number" ? component.minValue : component.maxValue;
  const max = typeof component.maxValue === "number" ? component.maxValue : component.minValue;
  if (!currency || typeof min !== "number" || typeof max !== "number") return null;
  return { label, currency, min, max, period: String(component.interval || "1 YEAR"), kind: kindFor(label) };
}

function currencyFits(country: string | undefined, currency: string) {
  if (!country) return true;
  const expected = CURRENCY_FOR_COUNTRY[country];
  return !expected || expected === currency;
}

/**
 * One base band only when the job location sits in exactly one zone and one currency.
 * A country-wide remote line, two countries, or a carved-out state stay unpublished.
 */
export function selectUnambiguousAshbyBand(location: string | null | undefined, tiers: AshbyCompensationTier[]): SelectedSalaryBand | null {
  const bands = (tiers || []).map(baseBand).filter((band): band is Band => Boolean(band));
  if (bands.length < 2) return null;
  const place = parsePlaceText(location || "");
  const countries = [...new Set(place.countries)];
  if (countries.length > 1) return null;
  if (countries.some((country) => !ALLOWED.has(country))) return null;
  const cities = new Set(place.cities.map((city) => city.label.toLowerCase()));
  const states = new Set(place.states.map((state) => state.toLowerCase()));
  const matched = bands.filter((band) => band.kind === "specific" || band.kind === "carveout").filter((band) => {
    const parsed = parsePlaceText(band.label);
    const bandCities = new Set(parsed.cities.map((city) => city.label.toLowerCase()));
    if ([...cities].some((city) => bandCities.has(city))) return true;
    if (band.kind === "carveout") return false;
    const bandStates = new Set(parsed.states.map((state) => state.toLowerCase()));
    return [...states].some((state) => bandStates.has(state));
  });
  if (matched.length > 1) return null;
  if (matched.length === 1 && currencyFits(countries[0], matched[0].currency)) {
    const { label, currency, min, max, period } = matched[0];
    return { label, currency, min, max, period };
  }
  if (matched.length === 1) return null;
  const carvedState = bands.some((band) => band.kind === "carveout" && [...states].some((state) => band.label.toLowerCase().includes(state)));
  if (carvedState && cities.size === 0) return null;
  if (cities.size + states.size === 0) return null;
  if (countries.length === 1 && countries[0] === "Canada") {
    const canada = bands.filter((band) => band.kind === "residual-ca" && band.currency === "CAD");
    if (canada.length === 1) return { label: canada[0].label, currency: canada[0].currency, min: canada[0].min, max: canada[0].max, period: canada[0].period };
  }
  if (countries.length === 1 && countries[0] === "United States") {
    const residual = bands.filter((band) => band.kind === "residual-us" && band.currency === "USD");
    if (residual.length === 1) return { label: residual[0].label, currency: residual[0].currency, min: residual[0].min, max: residual[0].max, period: residual[0].period };
  }
  return null;
}
