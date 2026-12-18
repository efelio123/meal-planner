# Backup and recovery audit

November 11, 2026. Read-only audit approved by Felipe. Branch:
`codex/backup-recovery-audit`, from `c959f88` with a clean working tree.

## What was checked

Read Mac launch job definitions, the existing backup/restore helper, scoped file
metadata, PostgreSQL archive catalogs, container logging settings and schema
revision. Used the connected Drive metadata tools to locate/list the known
backup folder. Inspected the known Windows development-backup receipt. No
household rows, backup SQL contents, credentials or private identifiers are
included here. No service/configuration change, database restore, migration,
backup deletion, Drive write or account deletion was performed.

This is a scoped inventory, not forensic proof that no other copy exists.
Unmanaged archives, external disks, provider trash/version history, other cloud
accounts and arbitrary Windows temporary directories are not exhaustively audited.

## Findings

| Area | Evidence | Result |
| --- | --- | --- |
| Current family DB | Read-only revision query returns `widget_devices`; no account-deletion tables or deletion-secret configuration. HTTPS health passes. | Deletion has not been deployed; do not execute its operations against this target yet. |
| Scheduled family backup | Loaded daily job at 03:15; latest dump November 11 at 03:15 Arizona. Log has 30 backup-success lines, zero restore-check lines; error log empty; job last exit 0. | Daily backups are working. This is not recurring restore acceptance. |
| Family archives | 39 custom-format dumps, including nested release/rehearsal copies, totaling 3,453,774 bytes. Oldest October 14; none over 30 days at audit time. All 39 `pg_restore --list` commands succeed. | Catalog readability verified; full restoration/data comparison unrun in this audit. |
| Family file permissions | Backup root mode 0700; observed dumps 0600. | Good local access restriction; custom-format compression is not encryption. |
| Family retention | Existing helper has no expiry logic; manual release/rehearsal subdirectories contain additional dumps. | No enforced maximum retention. Merely pruning daily filenames would miss copies. |
| Existing restore helper | Checks archive parent/suffix, refuses an existing fixed restore DB, restores using exit-on-error, then checks migration head and nonzero table count. | Does not compare full data, replay deletion history, enforce recovery isolation or automatically clean successful checks. Fixed name can block future checks. |
| Family off-Mac copy | No family-named backup found through Drive searches or known backup-folder inventory. No family copy/upload step in helper. | Off-Mac recovery is unverified; do not count unrelated dashboard sync as protection. |
| Legacy home-server backup | Separate daily script uses `pg_dump` plus gzip test and `find -mtime +30`, restricted to top-level legacy filenames. Local/Drive each show 31 corresponding daily archives, latest November 11. | Separate database, separate policy. Whole-day age semantics allow slightly more than 30 days. Gzip integrity is not a database restore check. Preserve this service. |
| Known Drive folder | Metadata shows the legacy `home_server_...sql.gz` files and private/unshared visibility. No new Meal Planner dumps listed. | Legacy offsite sync observed. No backup contents were downloaded or compared. Trash/revisions and additional storage remain unverified. |
| Windows development backup | Existing verified-backup receipt points to an extant 98,469-byte dump in the Windows temporary directory, dated November 5. | Additional app-data copy outside Mac retention. Do not delete without separately reviewed inventory/approval. |
| Time Machine | `tmutil destinationinfo` reports no destinations configured. | No configured Time Machine destination observed; not a substitute for verified offsite recovery. |
| Logs | Family API/DB use Docker json-file logging with no container-specific size/count options. Backup stdout/stderr have no rotation in the audited job/helper. | Finite effective retention not demonstrated; daemon defaults were not inspected. No log-content privacy audit performed. |
| Deletion-aware recovery | Source has signed export/replay tools and historical disposable tests. Current Mac backup job does not export an independent journal or replay it. | Restoring an old dump alone is not an accepted recovery path once deletion is enabled. |

## Recovery-specific gaps

The existing replay test reconstructs erased rows inside a disposable database,
then validates original handoff/successor choices, tamper rejection and repeated
replay. It is useful historical evidence, but not a full dump/restore drill with
loss of the original database/container and an independently preserved journal.

The replay CLI requires an `--offline` acknowledgement; it does not itself stop
traffic or prove the selected database is isolated. The final operations wrapper
must verify its target and prevent reopening a recovered database before review.

A signature proves journal integrity, not that it is the newest or complete
journal. Keeping only the ledger inside each old backup would omit later
account deletions. Loss/staleness of the independent journal or its recovery key
must block automatic reactivation and require explicit recovery review. A
five-minute export schedule has a possible five-minute loss window; it must not
be described as zero-loss deletion recovery.

The existing export can include a raw provider identifier for pending cleanup.
Recovery copies, old database dumps and any cloud versions need an explicit
retention treatment; a promise that live completed rows clear identifiers does
not mean every historic recovery copy has already erased them.

## Recommended next slice

See `../plans/backup-recovery-hardening.md`. Start with reproducible local backup
manifests, strict restore isolation, independent deletion-history recovery and a
synthetic dump/restore drill. Add a dry-run inventory of all known owned backup
copies before any expiry enforcement. Off-Mac storage and exact cloud retention
need a separate reviewed operational decision; no cloud copy is assumed today.

Do not publish a 30-day maximum-retention claim or mark recovery ready based on
this audit. Existing family backups remain intact. The current family schema,
API/phones and the separate legacy dashboard are unchanged.

## References checked for this review

- PostgreSQL 17 SQL dump and consistent snapshots:
  https://www.postgresql.org/docs/17/backup-dump.html
- PostgreSQL 17 restore behavior and exit-on-error:
  https://www.postgresql.org/docs/17/app-pgrestore.html
- Drive trash versus permanent deletion; trashed files remain recoverable before
  expiry, so trashing is not proof of immediate permanent deletion:
  https://developers.google.com/workspace/drive/api/guides/delete
