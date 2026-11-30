"use client";

import { useEffect } from "react";
import { trackPublicEvent } from "../lib/publicEvents";

export default function AlertSubscribedEvent({ done }: { done: boolean }) {
  useEffect(() => {
    if (done) trackPublicEvent("alert_subscribed");
  }, [done]);
  return null;
}
