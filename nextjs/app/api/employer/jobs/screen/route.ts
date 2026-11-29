import { NextResponse } from "next/server";
import { screenListingForBoard } from "../../../../../lib/jobs/autoReviewListing";
import { localListingIssues, type ListingFields } from "../../../../../lib/jobs/listingFieldChecks";
import { signScreenPass } from "../../../../../lib/jobs/screenPass";
import { limitResponse, screenAiGate, trustedClientIp, type LimitDecision } from "../../../../../lib/usageLimit";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: Request) {
  const body = (await request.json()) as ListingFields & { field?: string; mode?: string };
  const fields: ListingFields = {
    title: body.title,
    description: body.description,
    salary: body.salary,
    applyUrl: body.applyUrl,
    company: body.company,
    location: body.location,
    remotePolicy: body.remotePolicy,
    category: body.category,
  };

  const mode = body.mode || body.field || "all";
  if (mode !== "all" && mode !== "niche") {
    const allIssues = localListingIssues(fields);
    const issues = mode === "fields" ? allIssues : allIssues.filter((issue) => issue.field === mode);
    const ok = issues.length === 0;
    return NextResponse.json({
      ok,
      issues,
      reasons: issues.map((item) => item.message),
      token: null,
      aiNote: null,
    });
  }

  if (mode === "niche") {
    const local = localListingIssues(fields).filter(
      (issue) =>
        (issue.field === "title" || issue.field === "description") &&
        !/company|apply link|apply url|careers url/i.test(issue.message),
    );
    if (local.length) {
      return NextResponse.json({ ok: false, issues: local, reasons: local.map((item) => item.message), token: null, aiNote: null });
    }
  }

  const ip = trustedClientIp(request.headers);
  let gate: LimitDecision = { ok: true };
  const result = await screenListingForBoard(fields, {
    aiOnly: mode === "niche",
    admitAi: async (calls) => {
      gate = await screenAiGate(ip, calls);
      if (gate.ok) return "allow";
      return gate.status === 429 ? "limit" : "unavailable";
    },
  });
  if (!gate.ok) return limitResponse(gate);
  const ok = result.decision === "publish";
  return NextResponse.json({
    ok,
    issues: result.issues,
    reasons: result.reasons,
    score: result.score,
    aiNote: result.aiNote || null,
    token: ok ? signScreenPass(fields) : null,
  });
}
