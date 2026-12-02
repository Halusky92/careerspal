import { NextResponse } from "next/server";
import { cronRequestAuthorized } from "@/lib/cronAuth";
import {
  dispatchGitHubWorkflow,
  githubDispatchConfigured,
  type GitHubDispatchWorkflow,
} from "@/lib/githubWorkflowDispatch";

function vercelScheduleSignal(request: Request): boolean {
  const header = request.headers.get("x-vercel-cron");
  return header === "1" || header === "true";
}

export function cronDispatchRequestAuthorized(request: Request): boolean {
  if (!cronRequestAuthorized(request)) return false;
  return true;
}

export async function handleGitHubWorkflowDispatch(
  request: Request,
  workflow: GitHubDispatchWorkflow,
): Promise<NextResponse> {
  if (!cronDispatchRequestAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const config = githubDispatchConfigured();
  if (!config.enabled) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: "VERCEL_GITHUB_DISPATCH_ENABLED is off",
      workflow,
    });
  }

  const result = await dispatchGitHubWorkflow(workflow);
  if (!result.ok) {
    if (result.error === "dispatch_disabled") {
      return NextResponse.json({ ok: true, skipped: true, reason: result.error, workflow });
    }
    return NextResponse.json(
      {
        ok: false,
        workflow,
        error: result.error,
        status: result.status,
        detail: result.body,
      },
      { status: result.error === "missing_github_workflow_dispatch_token" ? 503 : 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    workflow,
    workflowFile: result.workflowFile,
    repository: result.repository,
    ref: result.ref,
    dryRun: result.dryRun,
    vercelSchedule: vercelScheduleSignal(request),
    at: new Date().toISOString(),
  });
}