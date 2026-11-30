"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { redactPageView } from "../lib/publicAnalytics";

function redactWebEvent(event: BeforeSendEvent) {
  return redactPageView(event);
}

/** Page views, six named actions, and the free Speed Insights sample. */
export default function PublicAnalytics() {
  return (
    <>
      <Analytics beforeSend={redactWebEvent} />
      <SpeedInsights beforeSend={redactPageView} />
    </>
  );
}
