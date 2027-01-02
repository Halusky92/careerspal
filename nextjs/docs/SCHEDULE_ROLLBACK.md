# Nightly schedule rollback (Vercel Schedules ↔ GitHub `schedule:`)

Production wall-clock times (Europe/Bratislava):

| Local time | Target |
| --- | --- |
| 00:00 | Historical ATS Monitoring (`/api/cron/dispatch-github/historical`). Same Vercel schedule path as the other jobs. Default off until `HISTORICAL_ATS_MONITORING=1`. |
| 00:30, 01:30, 02:30 | Greenhouse pipeline (`mode=nightly`) |
| 03:00 | Discovery |
| 03:30 | Guest/account alerts |
| 03:45, 04:45, 05:45 | Historical ATS automatic handoff (`/api/cron/dispatch-github/historical-auto-handoff`). Separate from the nightly pipeline. Default off until `HISTORICAL_ATS_AUTO_PUBLISH=1`. If the scan or the 00:30 pipeline is still running, the handoff defers and a later slot retries. A later slot the same day does not send a second summary email. |
| 06:45 | Later current check for offers the automatic handoff published earlier the same day. Same dispatch path. Does not change scoring or publishing rules. |
| 04:15, 05:15, 06:15, 07:15, 08:15 | Google Indexing URL_UPDATED batches (`google-indexing-0415` through `google-indexing-0815` → `/api/cron/google-indexing?live=1&daily=1&dailyQuota=200`). Shared daily cap of 200 public job pages. Not a sourcing workflow. Does not send URL_DELETED. |
| 09:00 | Board coverage snapshot (`/api/cron/sourcing/coverage?trigger=morning`). Read-only counts of successful fetches. Does not fetch boards or change the queue. |

Vercel owns the clock via `nextjs/vercel.json` → `/api/cron/dispatch-github/*`. GitHub Actions still runs all business logic.

## Fast disable (no redeploy of workflow YAML)

1. In Vercel → Project → Environment Variables (Production), set `VERCEL_GITHUB_DISPATCH_ENABLED` to `0` and redeploy (or use the latest deployment env).
2. Dispatcher routes return `{ ok: true, skipped: true }` and do not call GitHub.

## Fall back to GitHub `schedule:` (beta schedules outage)

1. Set `VERCEL_GITHUB_DISPATCH_ENABLED=0` as above so Vercel ticks do not call GitHub.
2. Clear Vercel schedules without removing the dispatcher code: set `"schedules": {}` in `nextjs/vercel.json` (and deploy), **or** pause schedules in the Vercel dashboard.
3. Restore the `on.schedule` blocks in:
   - `.github/workflows/careerspal-greenhouse-daily.yml` (00:30, 01:30, 02:30)
   - `.github/workflows/careerspal-discovery-daily.yml` (03:00)
   - `.github/workflows/careerspal-alerts-daily.yml` (03:30)
4. Merge to `main`. GitHub Actions runs on wall clock again.

## Re-enable Vercel Schedules

1. Restore `schedules` in `nextjs/vercel.json`.
2. Remove GitHub `schedule:` blocks again (keep `workflow_dispatch`).
3. Set `VERCEL_GITHUB_DISPATCH_ENABLED=1` (or unset).
4. Deploy.

## Dry-run a dispatch (no GitHub run)

Set `VERCEL_GITHUB_DISPATCH_DRY_RUN=1` in Vercel, deploy, then trigger a schedule manually from the Vercel dashboard or:

```bash
curl -sS -X POST "https://www.careerspal.com/api/cron/dispatch-github/discovery" \
  -H "Authorization: Bearer $CRON_SECRET"
```

Response includes `"dryRun": true` and does not POST to GitHub.