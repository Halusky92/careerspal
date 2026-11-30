"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { redactPageView } from "../lib/publicAnalytics";

function redactWebEvent(event: BeforeSendEvent) {
  return redactPageView(event);
}

/** Automatic page views and speed samples. Custom events stay off because each one is billed. */
export default function PublicAnalytics() {
  return (
    <>
      <Analytics beforeSend={redactWebEvent} />
      <SpeedInsights beforeSend={redactPageView} />
    </>
  );
}
