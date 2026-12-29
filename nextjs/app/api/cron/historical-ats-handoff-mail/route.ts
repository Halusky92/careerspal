import { NextResponse } from "next/server";

import { cronRequestAuthorized } from "@/lib/cronAuth";
import { sendHandoffSummaryEmail, type HandoffMailReport } from "@/lib/historicalAts/handoffMail";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: Request) {
  if (!cronRequestAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as HandoffMailReport | null;
  if (!body || !body.date || !Array.isArray(body.published) || !Array.isArray(body.rejected)) {
    return NextResponse.json({ ok: false, error: "invalid_report" }, { status: 400 });
  }
  const result = await sendHandoffSummaryEmail(body);
  return NextResponse.json({
    ok: result.sent || result.skipped,
    oneEmail: true,
    perOfferEmails: 0,
    ...result,
  });
}
