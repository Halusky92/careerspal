"use client";

import React, { createContext, useContext, useMemo, useState } from "react";
import FloatingBoat from "./FloatingBoat";

export type AlertsSheet = "jobs" | "companies";

type AlertsSheetValue = {
  sheet: AlertsSheet;
  setSheet: (sheet: AlertsSheet) => void;
};

const AlertsSheetContext = createContext<AlertsSheetValue | null>(null);

export function AlertsSheetProvider({
  initialSheet,
  children,
}: {
  initialSheet: AlertsSheet;
  children: React.ReactNode;
}) {
  const [sheet, setSheet] = useState<AlertsSheet>(initialSheet);
  const value = useMemo(() => ({ sheet, setSheet }), [sheet]);
  return <AlertsSheetContext.Provider value={value}>{children}</AlertsSheetContext.Provider>;
}

export function useAlertsSheet() {
  return useContext(AlertsSheetContext);
}

/** Flagged boat in the alerts corner. The sheet state lives with the tabs. */
export function AlertsCornerBoat() {
  const alerts = useAlertsSheet();
  const sheet = alerts?.sheet ?? "jobs";
  return <FloatingBoat label={sheet === "companies" ? "COMPANIES" : "JOBS"} className="cp-alerts-boat" />;
}
