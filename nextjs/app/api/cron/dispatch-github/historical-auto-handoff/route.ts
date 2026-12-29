import { handleGitHubWorkflowDispatch } from "@/lib/cronDispatchRoute";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: Request) {
  return handleGitHubWorkflowDispatch(request, "historical-auto-handoff");
}

export async function GET(request: Request) {
  return handleGitHubWorkflowDispatch(request, "historical-auto-handoff");
}
