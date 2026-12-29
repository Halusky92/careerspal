function flagOn(raw: string | undefined) {
  const value = (raw || "").trim().toLowerCase();
  return value === "1" || value === "true" || value === "on" || value === "yes";
}

type SwitchEnv = Record<string, string | undefined>;

/** Scanner stays off until explicitly enabled. */
export function historicalMonitoringEnabled(env: SwitchEnv = process.env) {
  return flagOn(env.HISTORICAL_ATS_MONITORING);
}

/** Handoff publish stays off until explicitly enabled. */
export function historicalPublishEnabled(env: SwitchEnv = process.env) {
  return flagOn(env.HISTORICAL_ATS_PUBLISH);
}

/** Lasting board activation stays off until explicitly enabled. */
export function historicalActivateEnabled(env: SwitchEnv = process.env) {
  return flagOn(env.HISTORICAL_ATS_ACTIVATE);
}

/** Automatic handoff publish stays off until explicitly enabled. Separate from the approved-ID handoff. */
export function historicalAutoPublishEnabled(env: SwitchEnv = process.env) {
  return flagOn(env.HISTORICAL_ATS_AUTO_PUBLISH);
}
