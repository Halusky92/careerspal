# Admin access

## Roles

- `admin` is based on email: `admin@careerspal.com`
- other Google users default to `candidate`

## Admin routes

- `/dashboard/admin`

## Notes

- Protects admin pages via `middleware.ts`
- For production, store roles in database instead of localStorage

## Sourcing automation (Greenhouse-only)

Pipeline endpoints:

- `POST /api/admin/sourcing/pipeline/greenhouse` (admin session required)
- `POST /api/admin/sourcing/requalify` (admin session required). Dry-run unless `apply: true`. Use after a qualification-rule change so unchanged published roles are parsed and qualified again. Apply pages the whole published catalog; repeat while `done` is false. Nightly hash skip stays off until a role is qualified under the current rule id.
- `GET /api/admin/sourcing/pipeline/greenhouse?secret=...` (full run, GitHub Actions)
- `GET /api/cron/sourcing/pipeline/greenhouse` (Vercel Hobby: one board per slot)

### Production cron

**Vercel Schedules** (Europe/Bratislava) call `/api/cron/dispatch-github/*`, which triggers GitHub `workflow_dispatch`. GitHub Actions still refreshes boards at 00:30, 01:30 and 02:30 (`mode=nightly`), discovery at 03:00, alerts at 03:30. `queue: max` keeps a waiting run instead of replacing it. After each Greenhouse slot the workflow records board coverage at `/api/cron/sourcing/coverage?trigger=slot`. A morning snapshot runs at 09:00. A successful workflow run is not coverage. Rollback: `nextjs/docs/SCHEDULE_ROLLBACK.md`.

1) In Vercel project env (Production), set:
- `CRON_SECRET` (Vercel may mirror this from `SOURCING_CRON_SECRET`) for schedule auth
- `GITHUB_WORKFLOW_DISPATCH_TOKEN` — fine-grained PAT, repo-only, **Actions: Read and write**
- Optional: `VERCEL_GITHUB_DISPATCH_ENABLED=0` to pause dispatches; `VERCEL_GITHUB_DISPATCH_DRY_RUN=1` to test without GitHub runs
- `SOURCING_CRON_SECRET` to a random string (same value as `CRON_SECRET` / GitHub `CAREERSPAL_CRON_SECRET`)

2) Same value in `nextjs/.env.local` for local tests.

3) In GitHub repo → Settings → Secrets and variables → Actions, add:
- `CAREERSPAL_PIPELINE_URL` = `https://www.careerspal.com/api/admin/sourcing/pipeline/greenhouse`
- `CAREERSPAL_CRON_SECRET` = same value as `SOURCING_CRON_SECRET`

Admin dashboard → Sourcing shows last cron health (ok / failed / overdue) without opening Vercel logs.

## Google Indexing (daily)

Vercel schedules `google-indexing-0415` through `google-indexing-0815` POST `/api/cron/google-indexing?live=1&daily=1&dailyQuota=200` at 04:15, 05:15, 06:15, 07:15, and 08:15 Europe/Bratislava. Together they send at most 200 `URL_UPDATED` notices per Google quota day. Each URL is a public `/jobs/{slug}` page that already has a JobPosting and is past the Premium window (72 hours, or 24 hours for a role published before 11 Dec 2026 00:00 Europe/Bratislava). The homepage, the jobs board, noindex pages, and pages without a JobPosting are not sent. The route does not send `URL_DELETED`. GET on the same route stays a dry-run. The schedules are separate from the Greenhouse, discovery, and alerts workflows. Removals stay on IndexNow.

The schedule query sets the live cap at 200 even when `GOOGLE_INDEXING_DAILY_QUOTA` is still 20. Set that variable to `200` in Vercel → Project → Settings → Environment Variables → Production so Admin → More shows the same remaining quota. Admin → More and the ops console show sent, confirmed, failed, remaining quota, and last run from `/api/admin/stats`.

## Alerts automation (Tuesday / Friday emails)

The alerts **workflow** is still GitHub Actions; Vercel only dispatches it on schedule (same as sourcing).

1) In Vercel project env, set:
- `ALERTS_CRON_SECRET` to a random string
- `RESEND_API_KEY` and `RESEND_FROM` (verified domain)
- `NEXT_PUBLIC_SITE_URL` = `https://www.careerspal.com`

2) In GitHub repo → Settings → Secrets and variables → Actions, add:
- `CAREERSPAL_ALERTS_URL` = `https://www.careerspal.com/api/alerts/daily`
- `CAREERSPAL_ALERTS_CRON_SECRET` = same value as `ALERTS_CRON_SECRET`

3) Workflow file:
- `.github/workflows/careerspal-alerts-daily.yml` runs daily at 03:30 Europe/Bratislava; a free account email goes out only on Tuesday. Manual run: `workflow_dispatch`. Optional `?force=1` to send on other days.

Alerts require an account. A free account gets the Tuesday email. Premium goes out after each search.

## Stripe webhook

Route: `POST /api/stripe/webhook` (`GET` returns the expected events).

Register in Stripe Dashboard (test, then live):

- URL: `https://www.careerspal.com/api/stripe/webhook`
- Events: `checkout.session.completed`, `checkout.session.expired`
- Put the endpoint signing secret in Vercel `STRIPE_WEBHOOK_SECRET`

`npm run verify:go-live` (from `nextjs/`) only talks to `sk_test_` keys. It does not charge a card.

## GitHub secrets (names only)

Repo Settings → Secrets and variables → Actions. Full table: `/.github/SECRETS.md`

- `CAREERSPAL_ALERTS_URL`
- `CAREERSPAL_ALERTS_CRON_SECRET`
- `CAREERSPAL_PIPELINE_URL`
- `CAREERSPAL_CRON_SECRET`