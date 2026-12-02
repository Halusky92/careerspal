# Required GitHub Actions secrets

Set these in **GitHub → repo Settings → Secrets and variables → Actions**.
This file only names secrets; values cannot be committed.

## Alerts (`.github/workflows/careerspal-alerts-daily.yml`)

| Secret | Value |
| --- | --- |
| `CAREERSPAL_ALERTS_URL` | `https://www.careerspal.com/api/alerts/daily` |
| `CAREERSPAL_ALERTS_CRON_SECRET` | Same as Vercel env `ALERTS_CRON_SECRET` |

## Greenhouse sourcing (`.github/workflows/careerspal-greenhouse-daily.yml`)

| Secret | Value |
| --- | --- |
| `CAREERSPAL_PIPELINE_URL` | `https://www.careerspal.com/api/admin/sourcing/pipeline/greenhouse` |
| `CAREERSPAL_CRON_SECRET` | Same as Vercel env `SOURCING_CRON_SECRET` |

Do not put Stripe or Resend keys in GitHub Actions. Those belong in Vercel project env.

## Vercel schedule dispatcher (not GitHub secrets)

Set in **Vercel → Project → Environment Variables** (Production):

| Variable | Value |
| --- | --- |
| `GITHUB_WORKFLOW_DISPATCH_TOKEN` | Fine-grained PAT scoped to this repo, permission **Actions: Read and write** (contents/metadata read as required by GitHub) |
| `CRON_SECRET` | Same random string used by cron routes and GitHub `CAREERSPAL_*_CRON_SECRET` |

Optional: `VERCEL_GITHUB_DISPATCH_ENABLED=0` (rollback pause), `VERCEL_GITHUB_DISPATCH_DRY_RUN=1` (test tick without starting workflows).
