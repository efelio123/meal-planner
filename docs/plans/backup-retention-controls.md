# Backup retention controls and expiry review

Status: approved by Felipe on November 11, 2026 ("approved"). Planning branch:
`codex/backup-retention-plan`, from clean rollout commit `e763717`.
Implementation branch: `codex/backup-retention-controls`, from approved plan
commit `bf29258`. This is the next slice after `mac-backup-rollout.md`.
No live cleanup or schedule change is authorized by this approval.

Implementation and read-only review completed at `70764f8`: 104 targeted Mac
tests pass, including native expiry on fictional roots and 10 disposable
PostgreSQL scenarios. The actual family preview has no executable candidates;
39 legacy Mac dumps and the known Windows dump remain review-required.
Cloud trash enumeration is unverified and blocks cleanup. See
`../qa/backup-retention-controls.md`. No real backup was deleted or job changed.

## Goal

Make the agreed 30-day database-backup policy enforceable and reviewable across
known Mac, Windows and Drive copies, without risking the family's current recovery
point. Prepare tested controls and an exact expiry report before requesting any
permanent deletion. Keep the total cost at $0.

The first delivery is tested tooling plus a read-only real inventory. Live apply
and recurring activation require review of that concrete report and rollout.
Until every scoped copy is covered, do not claim a maximum 30-day retention period.

## Verified starting point

- Mac family schema is widget_devices; account deletion is not deployed.
- Daily signed snapshots, isolated restore checks and encrypted Drive queueing
  are active. One actual cloud copy passed independent Windows-key recovery.
- Existing inventory: 39 unsigned/manual family dumps, one signed snapshot,
  one encrypted family Drive object and one known Windows development dump.
  Counts/ages must be refreshed rather than treated as permanent facts.
- Existing inventory CLI is dry-run only. Its unknown/manual files cannot safely
  be selected by a filename or mtime rule.
- The separate legacy dashboard's backup folder/job has unrelated files and policy;
  preserve it. Only the dedicated Meal Planner cloud child belongs in this scope.

## Affected areas

`services/api/src/meal_planner_api/recovery/`, targeted recovery tests,
`services/api/ops/`, QA evidence and the consumer roadmap. Reuse the existing
artifact signatures, private roots, source identity, locking and age binaries.
No new dependency, cloud credential, app screen or database migration is proposed.

## Proposed changes

1. **Signed backup-copy catalogue.** Record each new generation's signed snapshot
   timestamp, deployment/source, local archive/manifest hashes, verification result
   and encrypted file hash/path. Remote identity is recorded separately only after
   observed Drive metadata/read-back; local queueing is never remote confirmation.
   Publish entries atomically and preserve evidence when a partial step fails.
   Store no household rows, keys, account emails or raw provider identifiers.

2. **Complete scoped preview.** Extend inventory to group known copies of the same
   generation across private Mac snapshots, old/nested family backups, the known
   Windows development dump and the dedicated Drive child, including known remote
   trash/revisions. Separate active, expired, retained-for-safety and unknown items.
   Never scan/delete unrelated Drive trash or the legacy dashboard's backups.
   An unlinked encrypted object or unsigned legacy archive remains review-required.
   For legacy files, prepare an explicit hash/size/path and available provenance
   record for operator review; do not pretend that signing today's catalogue
   authenticates the file's original creation date.

3. **Explicit local apply control, initially inactive.** A reviewed, signed,
   time-bounded expiry report names exact files, hashes, source, age evidence and
   approved roots. Preview defaults to no deletion. Apply must revalidate its
   inputs under the operation lock and refuse changed files, links/junctions,
   unsupported filesystem identity checks, extra directory entries or escapes.
   No wildcard cleanup, broad recursive delete, Docker prune or mutable mtime age.
   Delete only the exact approved artifact files; keep bounded audit receipts.
   Interrupted/partially completed apply is reported accurately and is retryable.

4. **Recovery safety gates.** A database copy reaches expiry at snapshot age
   >=30 days. Never select the newest locally restore-verified recovery generation
   or the sole independently verified off-host copy. Require a recent successful
   backup and current source/scope verification before cleanup. Any conflict
   blocks that deletion and surfaces an overdue exception; it does not silently
   extend a claimed retention guarantee. Missing/corrupt/unknown provenance fails
   closed. Keys, job rollback configuration and required recovery history are
   excluded from database expiry.

5. **Cloud and sync boundary.** Produce exact remote file/revision IDs and local
   sync counterparts for review. Trashing and permanent deletion are distinct.
   Do not assume local unlink means all Drive copies/versions are gone. A later
   approved apply uses connected Drive tools, reconciles the sync counterpart and
   confirms absence; never empty the user's whole trash or change folder sharing.
   There is no unattended cloud credential added in this slice. Therefore local
   tooling alone does not complete automatic end-to-end retention; recurring
   remote enforcement needs a separate approved authentication/monitoring plan.

6. **Operational review package.** Produce private exact candidate/protected lists
   with reasons and a sanitized QA summary. Identify what would need changing in
   the daily job and how failures appear. Keep the current daily job unchanged
   until the concrete deployment/apply review. No real backup is deleted during
   implementation or read-only inventory.

## Important boundaries and sequencing

Minimal completed deletion receipts target 90 days, but neither live receipt
purging nor journal expiry is implemented here. Old backup recovery may still
need those records; pending provider cleanup needs separate treatment. Next,
plan durable independent off-host deletion-journal/checkpoint publication and
explicitly agree its loss window before deploying account deletion. Drive Desktop
sync by itself does not establish a bounded publication delay.

Family API/schema/phones remain unchanged. Docker log rotation is a later service
rollout; a byte cap alone is not a calendar-day retention guarantee. Independent
offline/password-manager key recovery remains user-managed and unverified.

## Validation

After completing intended code/tests, run one coordinated targeted pass:
- 30-day boundary and timezone handling; signed timestamps versus mutable mtime.
- Wrong key/scope/source, invalid catalogue/report, stale approval, changed hashes,
  links/reparse points, unexpected contents and concurrent/partial apply refusal.
- Latest/only good recovery copy protection, failed-backup gating, missing remote
  evidence, mixed legacy/new generations and generation grouping.
- Retry after interruption, exact-file-only cleanup, bounded non-sensitive receipts,
  and no-op previews. All destructive tests use new fictional temporary roots.
- Disposable PostgreSQL integration when producing/validating a signed generation
  changes; rerun relevant existing recovery tests, native encryption checks,
  targeted lint/format and whitespace checks. No family data deletion or broad
  API/mobile test claim. No new cloud uploads are needed for the read-only report.

## Decisions for review

Use the existing 30-day database-backup target. Preserve the newest verified local
and off-host copies even if expiry must temporarily block, and surface that as a
retention exception. Keep unknown legacy files review-required. Approval of this
plan authorizes source/tests/docs and scoped read-only inventory, not real expiry,
new credentials, live scheduling, provider/account changes or paid resources.

## Official references checked November 11, 2026

- Drive trash versus permanent deletion:
  https://developers.google.com/workspace/drive/api/guides/delete
- Drive binary revision retention and keepForever:
  https://developers.google.com/workspace/drive/api/guides/manage-revisions
- Docker logging options and existing-container configuration boundary:
  https://docs.docker.com/engine/logging/drivers/json-file/
