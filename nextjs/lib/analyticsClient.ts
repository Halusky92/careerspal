export function readBrowserUtm() {
  if (typeof window === "undefined") {
    return { utmSource: "", utmMedium: "", utmCampaign: "" };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    utmSource: params.get("utm_source") || params.get("ref") || "",
    utmMedium: params.get("utm_medium") || "",
    utmCampaign: params.get("utm_campaign") || "",
  };
}

export function browserSessionId() {
  if (typeof window === "undefined") return "";
  const stored = window.localStorage.getItem("cp_sid");
  if (stored) return stored;
  const generated =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `sid_${Math.random().toString(36).slice(2)}${Date.now()}`;
  window.localStorage.setItem("cp_sid", generated);
  return generated;
}
