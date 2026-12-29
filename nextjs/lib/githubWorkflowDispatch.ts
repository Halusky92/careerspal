export type GitHubDispatchWorkflow = "greenhouse" | "discovery" | "alerts" | "historical" | "historical-auto-handoff";

const WORKFLOW_FILES: Record<GitHubDispatchWorkflow, string> = {
  greenhouse: "careerspal-greenhouse-daily.yml",
  discovery: "careerspal-discovery-daily.yml",
  alerts: "careerspal-alerts-daily.yml",
  historical: "careerspal-historical-ats-monitoring.yml",
  "historical-auto-handoff": "careerspal-historical-ats-auto-handoff.yml",
};

export function githubDispatchConfigured(): {
  enabled: boolean;
  dryRun: boolean;
  repository: string;
  ref: string;
  tokenConfigured: boolean;
} {
  const enabledRaw = (process.env.VERCEL_GITHUB_DISPATCH_ENABLED || "1").trim().toLowerCase();
  const enabled = enabledRaw !== "0" && enabledRaw !== "false" && enabledRaw !== "off";
  const dryRunRaw = (process.env.VERCEL_GITHUB_DISPATCH_DRY_RUN || "").trim().toLowerCase();
  const dryRun = dryRunRaw === "1" || dryRunRaw === "true" || dryRunRaw === "yes";
  const repository = (process.env.GITHUB_DISPATCH_REPOSITORY || "Halusky92/careerspal").trim();
  const ref = (process.env.GITHUB_DISPATCH_REF || "main").trim();
  const tokenConfigured = Boolean((process.env.GITHUB_WORKFLOW_DISPATCH_TOKEN || "").trim());
  return { enabled, dryRun, repository, ref, tokenConfigured };
}

function workflowInputs(workflow: GitHubDispatchWorkflow): Record<string, string> | undefined {
  if (workflow === "greenhouse") return { mode: "nightly" };
  return undefined;
}

export type DispatchResult =
  | { ok: true; dryRun: boolean; workflow: GitHubDispatchWorkflow; workflowFile: string; repository: string; ref: string }
  | { ok: false; error: string; status?: number; body?: string };

export async function dispatchGitHubWorkflow(workflow: GitHubDispatchWorkflow): Promise<DispatchResult> {
  const config = githubDispatchConfigured();
  const workflowFile = WORKFLOW_FILES[workflow];

  if (!config.enabled) {
    return { ok: false, error: "dispatch_disabled" };
  }
  if (!config.tokenConfigured) {
    return { ok: false, error: "missing_github_workflow_dispatch_token" };
  }

  if (config.dryRun) {
    return {
      ok: true,
      dryRun: true,
      workflow,
      workflowFile,
      repository: config.repository,
      ref: config.ref,
    };
  }

  const token = (process.env.GITHUB_WORKFLOW_DISPATCH_TOKEN || "").trim();
  const [owner, repo] = config.repository.split("/");
  if (!owner || !repo) {
    return { ok: false, error: "invalid_github_dispatch_repository" };
  }

  const inputs = workflowInputs(workflow);
  const body: { ref: string; inputs?: Record<string, string> } = { ref: config.ref };
  if (inputs) body.inputs = inputs;

  const url = `https://api.github.com/repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(workflowFile)}/dispatches`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "careerspal-vercel-schedule-dispatcher",
    },
    body: JSON.stringify(body),
  });

  if (response.status === 204) {
    return {
      ok: true,
      dryRun: false,
      workflow,
      workflowFile,
      repository: config.repository,
      ref: config.ref,
    };
  }

  const text = await response.text().catch(() => "");
  return {
    ok: false,
    error: "github_dispatch_failed",
    status: response.status,
    body: text.slice(0, 500),
  };
}