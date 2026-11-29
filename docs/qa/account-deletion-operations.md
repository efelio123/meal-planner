# Account deletion operations — private testing and release gates

The code is on `codex/account-deletion`. Do not use family accounts as test
fixtures. Deploying the migration, API, scheduler, website, Clerk changes or
phone builds is a separate family/public rollout. The local development database
was restore-verified and migrated during implementation; see account-deletion.md.
Nothing here resets a database.

## Configuration and rollout

1. Back up and restore-verify the target database. Apply Alembic `account_deletion`.
   The populated migration preserves current rows, permits erased attribution,
   adds recipe review state and a durable independent deletion journal. Downgrade
   refuses erased data or review flags; restore-forward is the recovery path.
2. Configure a random private `ACCOUNT_DELETION_SECRET` (at least 32 characters)
   on the API and retry worker. Keep it stable and protected with backup recovery
   material. Never publish it to Expo/website assets, shell history or logs.
3. Before exposing deletion, run `uv run python -m
   meal_planner_api.account_deletion_ops disable-self-delete` using the target's
   private environment. This disables Clerk's bypass for existing managed users;
   provisioning also disables it when found. Do not put a Clerk UserProfile or
   Account Portal deletion control in either client. Dashboard deletion bypasses
   household decisions; operators must use the authenticated orchestration flow
   with explicit successor and contribution choices.
4. Schedule `uv run python -m meal_planner_api.account_deletion_ops retry` every
   five minutes (and on host boot), using the API checkout/private environment.
   The journal survives restarts; rows are leased, network calls are outside
   transactions and retries are idempotent. An interrupted provider success is
   recovered by a structured Clerk 404. Alert on a nonzero `overdue` count (>24h).
   Example macOS launchd template is in `services/api/ops/`. Replace paths with
   the deployed checkout's wrapper that loads its private environment, and use
   protected rotated logs. Scheduling is required before enabling this feature.
5. Run read-only `...account_deletion_ops reconcile` periodically. It reports
   counts of missing provider identities and enabled self-delete controls, never
   identifiers. Missing identities need explicit operator ownership/content
   remediation; do not silently promote someone or raw-delete a household.
6. Verify disposable deletion on iPhone and Android, including native widget
   cache removal and Calendar credentials, sign-out failures and offline retry.
   Run the dedicated full light/dark phone pass before a family deployment.

## Website

`apps/web` retains the existing static site and fictional demo. Public build
configuration is `WEB_PUBLIC_CLERK_PUBLISHABLE_KEY` and
`WEB_PUBLIC_API_BASE_URL` (exact origin, no trailing slash). Without both, the
account page honestly explains that web setup is pending. No secret belongs in
these variables. Account-only Clerk browser bundles are pinned to 6.42.2 and
UI 1.42.3, loaded from the configured Clerk frontend origin.

API `ACCOUNT_WEB_ORIGINS` lists exact allowed website origins, comma-separated,
never `*`. Configure Clerk's authorized parties and allowed redirect origins for
that site. Local preview is `http://127.0.0.1:4173`; it can target a localhost API.
The live family API is private Tailscale, so this implementation alone is not a
public web deletion service. Public hosting/origins and a reachable API are a
later approved rollout, with no paid domain required.

The generated `_headers` has common security headers but no global CSP that
would intersect with the account exception. Each route has its own CSP and meta
fallback; the demo retains `connect-src 'none'`. The local server sends these
policies too. Verify actual hosting header precedence before publishing.
No API/auth modules run on the demo. The account page holds tokens in memory;
only its limited read-only status receipt is saved in sessionStorage, separate
from demo storage. Receipts never go in URLs. Third-party SDK session behavior
belongs in the privacy disclosure; no tracking/analytics is added here.

## Retention and backup restore

Completed deletion jobs retain keyed subject/status digests and a minimal replay
manifest (household/member/user UUIDs and explicit choices, no names or emails)
for 90 days, then scheduled cleanup removes them. Treat those UUIDs/digests as
protected pseudonymous security data. The raw provider subject is kept only
while deletion is pending. Status receipts expire after 30 days. Pending jobs
never expire into a false success. Rate-limit records expire after two hours.

**The 30-day backup target is not yet enforced or promised.** Audit existing
Mac/local/Drive/host copies and logs before public release. Do not delete existing
family backups as part of this feature. Public retention/privacy disclosure and
store review of opt-in content handoff remain launch gates; Apple guidance is
not a published exemption for this handoff model.

Before any database restore, stop API/widget traffic. Export the latest journal
from the current database with `...account_deletion_ops export-ledger --file
<new-private-file.json>` and preserve it separately from older database backups.
Include it in recurring recovery backups. It is signed with the private recovery
key and can contain pending provider identifiers; restrict file access.
Restore into an isolated database, migrate to current head, then run
`...account_deletion_ops replay-ledger --file <file.json> --offline` with the same
key before any access is enabled. It replays original erasure/handoff/successor
choices and reinstates deny receipts without contacting Clerk. Changed ownership
or a missing chosen successor fails closed for operator review. An older backup
must never be exposed just because the provider user is gone. Run reconciliation
and retry after replay; enable access only after validation. Backup retention
must remain shorter than journal retention, with recovery key retained throughout.

## User-visible meaning

Acceptance atomically removes app-owned personal data, applies reviewed choices
and denies future provisioning for the old provider subject. It then attempts
Clerk deletion. Pending means sign-in cleanup is retrying, not that app access is
still active. A same-email new registration has a new provider identity and gets
no former household access. Exported phone-calendar events remain outside the
app and are disclosed before deletion; deletion never needs Calendar permission.

## Unexpected missing provider identities

Do not raw-delete a household to resolve a reconciliation warning. The privileged
operator can prepare a private JSON file with `provider_subject`, then run
`...account_deletion_ops review-missing --file <input.json> --output <new-review.json>`.
This is read-only and refuses identities that still exist at Clerk. Review the
private impact report, choose each required successor, choose each handoff
independently (default false), acknowledge any sole-household purge and set the
global acknowledgment true. Run `...account_deletion_ops remediate-missing
--file <review.json> --apply` within 15 minutes. It re-verifies a structured Clerk
404 and uses the same household-locked deletion transaction, retry/status journal
and stale-preview checks. A changed household must be reviewed again; there is no
automatic owner promotion. This capability is not an HTTP request option and
requires the existing private operator database/Clerk credentials. Protect/remove
these sensitive review files under the operational retention policy; never commit
them or put user identifiers into public logs. Active users use the ordinary
freshly verified in-app/web flow instead.


## Versioned backup/recovery follow-up — November 11

The approved local tools now live under `meal_planner_api.recovery`; see
`../../services/api/ops/README.md` for signed backup/checkpoint publication,
identity-guarded isolated restore/replay and retention preview. They are not
installed on the Mac's family job. Use their full isolated restore path when
preparing the later rollout; a bare --offline acknowledgement on this older CLI
still does not enforce network isolation itself. Validation and remaining
checkpoint/off-Mac/retention limits are in `backup-recovery-hardening.md`.
