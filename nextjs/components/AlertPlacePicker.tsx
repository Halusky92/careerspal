"use client";

import { alertPlaceChoices, normalizeAlertLocations } from "../lib/alertPrefs";

export default function AlertPlacePicker({
  selected,
  onChange,
  fill = false,
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  fill?: boolean;
}) {
  const places = alertPlaceChoices();
  const chosen = normalizeAlertLocations(selected);
  const chosenKey = new Set(chosen.map((label) => label.toLowerCase()));
  const extras = chosen.filter((label) => !places.some((place) => place.label.toLowerCase() === label.toLowerCase()));
  const anywhere = chosen.length === 0;

  const toggle = (label: string) => {
    if (label === "Anywhere") {
      onChange([]);
      return;
    }
    const key = label.toLowerCase();
    onChange(chosenKey.has(key) ? chosen.filter((item) => item.toLowerCase() !== key) : [...chosen, label]);
  };

  return (
    <div
      id="alert-locations"
      className={
        fill
          ? "max-h-80 overflow-y-auto overscroll-contain pr-1 lg:max-h-[26rem]"
          : "max-h-80 overflow-y-auto pl-1 pr-1"
      }
    >
      <PlaceCheck checked={anywhere} onChange={() => toggle("Anywhere")} label="Anywhere" depth={0} />
      {places.map((place) => (
        <PlaceCheck
          key={place.label}
          checked={chosenKey.has(place.label.toLowerCase())}
          onChange={() => toggle(place.label)}
          label={place.label}
          depth={place.depth}
        />
      ))}
      {extras.map((label) => (
        <PlaceCheck key={label} checked onChange={() => toggle(label)} label={label} depth={1} />
      ))}
    </div>
  );
}

function PlaceCheck({
  checked,
  onChange,
  label,
  depth,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  depth: number;
}) {
  return (
    <label className={`flex items-center gap-2.5 py-1 text-sm text-[#231F33] ${depth > 0 ? "pl-4" : ""}`}>
      <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 rounded border-[#D5CDE3] accent-[#0D9488]" />
      {label}
    </label>
  );
}
