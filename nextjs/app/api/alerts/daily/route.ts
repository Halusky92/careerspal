import { NextResponse } from "next/server";
import { isTwiceWeeklySendDay } from "../../../../lib/alertPrefs";
import { sendDigest } from "../../../../lib/alerts/sendDigest";
import { cronRequestAuthorized } from "../../../../lib/cronAuth";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!cronRequestAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dryRun") === "1";
  const force = url.searchParams.get("force") === "1";
  const trial = url.searchParams.get("trial") === "1";
  const now = new Date();
  const onlyPremium = url.searchParams.get("cadence") === "daily";
  const daily = await sendDigest({ dryRun, force, trial, cadence: "daily" });
  if (!daily.ok) {
    return NextResponse.json({ error: daily.error }, { status: 500 });
  }
  if (onlyPremium || (!force && !trial && !isTwiceWeeklySendDay(now))) {
    return NextResponse.json({ ok: true, cadence: "daily", daily });
  }
  const weekly = await sendDigest({ dryRun, force, trial, cadence: "weekly" });
  if (!weekly.ok) {
    return NextResponse.json({ error: weekly.error, daily }, { status: 500 });
  }
  return NextResponse.json({ ok: true, cadence: "daily+weekly", daily, weekly });
}
