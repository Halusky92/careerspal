"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { browserSessionId, readBrowserUtm } from "../lib/analyticsClient";
import { isSensitiveAnalyticsPath, redactAnalyticsUrl } from "../lib/publicAnalytics";

const AnalyticsTracker = () => {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || isSensitiveAnalyticsPath(pathname)) return;
    const utm = readBrowserUtm();
    const payload = {
      event: "page_view",
      path: redactAnalyticsUrl(pathname) || "/",
      referrer: redactAnalyticsUrl(typeof document !== "undefined" ? document.referrer : "") || "",
      sessionId: browserSessionId(),
      utmSource: utm.utmSource,
      utmMedium: utm.utmMedium,
      utmCampaign: utm.utmCampaign,
    };

    const body = JSON.stringify(payload);
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/analytics/track", blob);
      return;
    }

    fetch("/api/analytics/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {
      // noop
    });
  }, [pathname]);

  return null;
};

export default AnalyticsTracker;
