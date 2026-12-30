# Migration history cleanup — stage 1

This document is a dry-run. It does not repair production history, push migrations, or apply SQL.

Production project: CareersPal `uahdliiwhvviinujtyjj`.  
C3 record `20261230123000` / `jobs_status_rejected` stays unchanged.  
Discovery cap stays 980. Do not re-run the 620 or 900 cap files.  
C4 confirmed-gone close and existing publishing rules stay unchanged.

Machine-readable map: `nextjs/supabase/migration-history-map.json`.

## Filename changes

| Old file | New file | Why |
| --- | --- | --- |
| `20261102_employer_dashboard.sql` | `20261102000000_employer_dashboard.sql` | 8-digit timestamp; SQL rewritten to a safe remainder |
| `20261105_start_pack_ledger.sql` | `20261105000000_start_pack_ledger.sql` | 8-digit timestamp |
| `20261109_board_premium.sql` | `20261109000000_board_premium.sql` | collision on `20261109` |
| `20261109_board_subscription.sql` | `20261109000100_board_subscription.sql` | collision on `20261109` |
| `20261109_profiles_billing_guard.sql` | `20261109000200_profiles_billing_guard.sql` | collision on `20261109` |
| `20261217180000_job_hours_per_week.sql` | `20261217180100_job_hours_per_week.sql` | collision with ATS registry; registry stays first because it is already applied |

CLI version is the 14-digit prefix. After this change every file in `nextjs/supabase/migrations` has a unique 14-digit timestamp.

## Classification

| Class | Count | Meaning |
| --- | --- | --- |
| applied | 23 | Schema matches. History may already be correct, or the row is missing. |
| misrecorded | 3 | Schema matches. History version is the old filename stem. |
| pending | 5 | Schema does not have the change. Do not mark applied. |
| superseded | 1 | Original employer dashboard SQL must not run. Safe remainder is still pending. |
| partially applied | 0 | No remaining mixed file after the employer rewrite. |

`applied` 23 + `misrecorded` 3 = 26 migrations whose production objects already exist.  
Pending schema work: 5 pending files + the superseded employer remainder = 6 unapplied schema changes. This stage does not apply them.

## Production object map

See `migration-history-map.json` for the object list per file. Summary of applied evidence, re-read on 30 Dec 2026:

- Premium / billing: `profiles.board_premium_until`, Stripe columns, `newsletter_opt_in`, `stripe_webhook_events`, billing trigger.
- Freshness / close: `last_seen_at`, `content_hash`, `missing_board_streak`.
- Discovery: usage/phrases/boards tables, `claim_discovery_search`. Live cap check is `<= 980`. Function default is 900, with November 2026 max 980.
- Company access: `jobs.origin`, `jobs_apply_url_uidx`, memberships/requests/aliases.
- Board snapshot: table, `public` row, claim/release, `jobs_updated_at_desc_idx`. No `counts` column.
- Google index: notifications, digest, run row, confirmation columns, claim/release.
- Privilege freeze and table-level write revoke: triggers present; authenticated cannot update jobs or insert profiles.
- Applications / files: `applications_insert_own`, `files_insert_own`, `files_url_account_upload`, `applications_lock_user_id`.
- Rate limits, saved companies, search tabs, site visitors, start pack ledger, SmartRecruiters checks, ATS registry columns.
- C3: `jobs_status_check` includes `rejected`.

Pending / missing:

- `companies.claimed_by`, `companies.founding_expires_at`
- `market_role_notes`
- `board_index_snapshot.counts`
- `profiles.compass_answers`
- `profiles.bell_seen` and `audit_logs_header_bell_seen_idx`
- `jobs.hours_per_week`

## Employer dashboard

The original SQL dropped `jobs_status_check` and rewrote `jobs.origin`. That would remove C3 `rejected` and undo company-access origin. Those statements are superseded.

`20261102000000_employer_dashboard.sql` now only adds `claimed_by` and `founding_expires_at`. It stays pending. `scripts/apply-employer-dashboard.ts` is a read-only probe and no longer rewrites origins.

## Planned history changes — not executed

Current production history has 11 rows. After a later approved repair, and only after a fresh schema re-check:

Keep 8:

- `20261109120000` / `sourcing_freshness`
- `20261109120100` / `sourcing_close_from_board`
- `20261111100000` / `sourcing_discovery_ledger`
- `20261112180000` / `discovery_search_cap_620`
- `20261129150000` / `applications_insert_own`
- `20261129153000` / `files_account_url_check`
- `20261129170000` / `applications_lock_user_id`
- `20261230123000` / `jobs_status_rejected`

Re-record 3 misrecorded rows, history only:

1. `20261109_board_premium` → `20261109000000` / `board_premium`
2. `20261109_board_subscription` → `20261109000100` / `board_subscription`
3. `20261109_profiles_billing_guard` → `20261109000200` / `profiles_billing_guard`

Insert 15 applied-without-record rows, history only:

- `20261105000000` / `start_pack_ledger`
- `20261113230000` / `google_index_notifications`
- `20261117220000` / `discovery_search_cap_900`
- `20261120220000` / `company_access`
- `20261125220000` / `board_index_snapshot`
- `20261126230000` / `google_index_guard`
- `20261127001000` / `google_index_confirmation`
- `20261129120000` / `freeze_privileged_columns`
- `20261129133000` / `revoke_table_level_writes`
- `20261129193000` / `rate_limit_buckets`
- `20261204180000` / `smartrecruiters_source`
- `20261215230000` / `saved_companies`
- `20261216120000` / `search_tabs`
- `20261217180000` / `ats_discovery_registry`
- `20261222220000` / `site_analytics`

Leave absent 6:

- `20261102000000` / `employer_dashboard`
- `20261128180000` / `market_role_notes`
- `20261203180000` / `board_index_counts`
- `20261216180000` / `profile_compass_answers`
- `20261216220000` / `profile_bell_seen`
- `20261217180100` / `job_hours_per_week`

Do not insert a 980 cap row in this cleanup. Record that live state in a later dedicated migration if repo history must show 980. Until then, never re-run 620 or 900 SQL.

Target history after that later repair: 26 rows. Pending files stay off the history table.

## History backup plan

Before any later repair:

1. Stop schema deploys. No SQL editor, no MCP `apply_migration`, no `db push`.
2. Export every column of `supabase_migrations.schema_migrations`:

```sql
select version, statements, name, created_by, idempotency_key, rollback
from supabase_migrations.schema_migrations
order by version;
```

3. Store the 11-row export off the database, with a timestamp.
4. Re-read the object map in `migration-history-map.json` against production. If any applied object is missing, stop.
5. Repair history only. Do not run migration SQL.

## Exact rollback

If a later history repair writes the wrong rows:

1. Do not run down-migrations. Schema was not supposed to change.
2. Delete history rows whose `version` is not in the backup export.
3. Restore any backup row that is missing or whose `name` / `statements` changed, including the three stem versions and C3 `20261230123000`.
4. Confirm the table again has exactly the 11 backup versions.
5. Confirm `jobs_status_check` still includes `rejected` and the discovery check is still `<= 980`.

This stage needs no rollback on production, because production is untouched. Repo rollback is revert of this PR: restore the old filenames and the original employer dashboard SQL.

## CI

`.github/workflows/careerspal-migration-filenames.yml` runs `node nextjs/scripts/check-migration-filenames.mjs`. It checks unique 14-digit timestamps and does not call a database.

Local:

```bash
node nextjs/scripts/check-migration-filenames.mjs
node nextjs/scripts/migration-history-dry-run.mjs
```
