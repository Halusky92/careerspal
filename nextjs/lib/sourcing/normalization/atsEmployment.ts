/** Official ATS employment labels. Body text does not override these unless it states a different type explicitly. */
export function atsEmploymentLabel(value: unknown): "Full-time" | "Part-time" | "Contract" | "Freelance" | "Internship" | "Temporary" | null {
  const original = String(value || "").trim().toLowerCase();
  const raw = original.replace(/[^a-z0-9]+/g, "");
  if (!raw) return null;
  if (raw === "fulltime" || raw === "permanent" || raw === "regular") return "Full-time";
  if (raw === "parttime") return "Part-time";
  if (raw === "contract" || raw === "contractor" || raw === "contracttohire") return "Contract";
  if (raw === "freelance" || raw === "freelancer") return "Freelance";
  if (raw === "intern" || raw === "internship") return "Internship";
  if (raw === "temporary" || raw === "temp" || raw === "fixedterm") return "Temporary";
  if (/\bpart[\s-]?time\b/.test(original)) return "Part-time";
  if (/\b(full[\s-]?time|fte)\b/.test(original)) return "Full-time";
  if (/\b(contract|contractor)\b/.test(original)) return "Contract";
  if (/\bfreelance/.test(original)) return "Freelance";
  if (/\bintern(?:ship)?\b/.test(original)) return "Internship";
  if (/\b(?:temporary|fixed[\s-]?term)\b/.test(original)) return "Temporary";
  return null;
}

export function employmentTypeFromProvenance(provenance: unknown): string | null {
  if (!provenance || typeof provenance !== "object") return null;
  const value = (provenance as { employment_type?: unknown }).employment_type;
  return atsEmploymentLabel(value);
}

export function employmentTypesConflict(atsType: string | null, textType: string | null) {
  return Boolean(atsType && textType && atsType !== textType);
}
