import assert from "node:assert/strict";
import test from "node:test";
import {
  dispatchGitHubWorkflow,
  githubDispatchConfigured,
} from "./githubWorkflowDispatch";

const originals = {
  VERCEL_GITHUB_DISPATCH_ENABLED: process.env.VERCEL_GITHUB_DISPATCH_ENABLED,
  VERCEL_GITHUB_DISPATCH_DRY_RUN: process.env.VERCEL_GITHUB_DISPATCH_DRY_RUN,
  GITHUB_WORKFLOW_DISPATCH_TOKEN: process.env.GITHUB_WORKFLOW_DISPATCH_TOKEN,
  GITHUB_DISPATCH_REPOSITORY: process.env.GITHUB_DISPATCH_REPOSITORY,
  GITHUB_DISPATCH_REF: process.env.GITHUB_DISPATCH_REF,
};

function restoreEnv() {
  for (const [key, value] of Object.entries(originals)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

test("dispatch config defaults to enabled with Halusky92/careerspal main", () => {
  try {
    delete process.env.VERCEL_GITHUB_DISPATCH_ENABLED;
    delete process.env.GITHUB_DISPATCH_REPOSITORY;
    delete process.env.GITHUB_DISPATCH_REF;
    delete process.env.GITHUB_WORKFLOW_DISPATCH_TOKEN;
    const config = githubDispatchConfigured();
    assert.equal(config.enabled, true);
    assert.equal(config.repository, "Halusky92/careerspal");
    assert.equal(config.ref, "main");
    assert.equal(config.tokenConfigured, false);
  } finally {
    restoreEnv();
  }
});

test("dry run skips the GitHub API", async () => {
  try {
    process.env.VERCEL_GITHUB_DISPATCH_DRY_RUN = "1";
    process.env.GITHUB_WORKFLOW_DISPATCH_TOKEN = "test-token";
    const result = await dispatchGitHubWorkflow("discovery");
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.dryRun, true);
      assert.equal(result.workflowFile, "careerspal-discovery-daily.yml");
    }
  } finally {
    restoreEnv();
  }
});

test("historical auto handoff dry run maps to the separate workflow", async () => {
  try {
    process.env.VERCEL_GITHUB_DISPATCH_DRY_RUN = "1";
    process.env.GITHUB_WORKFLOW_DISPATCH_TOKEN = "test-token";
    const result = await dispatchGitHubWorkflow("historical-auto-handoff");
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.workflowFile, "careerspal-historical-ats-auto-handoff.yml");
    }
  } finally {
    restoreEnv();
  }
});

test("a disabled dispatcher returns dispatch_disabled", async () => {
  try {
    process.env.VERCEL_GITHUB_DISPATCH_ENABLED = "0";
    process.env.GITHUB_WORKFLOW_DISPATCH_TOKEN = "test-token";
    const result = await dispatchGitHubWorkflow("alerts");
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error, "dispatch_disabled");
  } finally {
    restoreEnv();
  }
});