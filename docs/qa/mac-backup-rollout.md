# Mac family backup rollout

Completed November 11, 2026 (Arizona), after Felipe approved
`../plans/mac-backup-rollout.md`. Branch `codex/mac-backup-rollout`; implementation
commit `bd18a71`. This supersedes the deployment-pending statements in the earlier
audit/tooling records for this approved operational scope only.

## Delivered and verified

- Private daily wrapper and explicit pre-deletion snapshot-check. A source at
  `widget_devices` is backed up as-is; a manifest containing account_deletions
  refuses snapshot-only recovery. No fabricated empty deletion journal.
- Official age 1.3.2 ARM64 Mac and AMD64 Windows archives matched the plan's pinned
  SHA256 values; both executable versions verified. No transparency-proof
  verification claim. No system install/PATH change or app dependency change.
- Distinct random HMAC and native age identity generated privately on the Mac,
  copied over verified SSH to protected Windows LocalAppData, and byte-compared.
  Mac roots/files use 0700/0600. Windows root inheritance is disabled; access is
  restricted to its owner and SYSTEM. Key contents are not in git, chat or Drive.
- Real read-only family snapshot at 2026-11-12T00:48:49Z (November 11, 17:48 Arizona).
  A new network-none database restored it and matched all signed schema/table
  fingerprints. The disposable database/container/volume were removed.
- Only ciphertext reached a dedicated private/unshared child of the existing
  legacy-backup sync folder. Observed remote metadata: one owner, correct parent,
 123,096 bytes. No sharing or legacy backup-job change.
- The exact uploaded object was fetched through the Drive connector, materialized
  on Windows and matched the original ciphertext SHA256. Native Windows age used
  the Windows identity copy; the Windows HMAC copy authenticated the inner manifest
  and archive hash. Those recovered files were transferred to a new private Mac
  rehearsal directory and fully restored/compared again.
- Signed cloud-read-back receipt recorded at 2026-11-12T00:54:34Z with actual
  object ID, snapshot ID, ciphertext hash and successful isolated restore.
  Private deployment/status records retain the precise identifiers.
- Only `com.mealplanner.trial-backup` was replaced, after all gates passed.
  It keeps 03:15 America/Phoenix, adds RunAtLoad with a recent-success guard, and
  uses the clean retained operations release and Python 3.14. The first launchd
  run exited 0, reported healthy/recent_success and current_snapshot_verified.
  A second invocation after temporary test-support cleanup also exited 0; both
  reused the verified same-day snapshot without creating duplicates. No labeled
  disposable recovery containers/volumes remain.
- Family HTTPS health remains ok; database revision remains widget_devices.
  Original helper hash is unchanged; the separate home-server backup job remains
  loaded. No family API/container/image/env, schema, app or widget update.

## Validation

- Final Mac synthetic run: **62 passed, zero failures/errors/skips** in 113.07s:
 37 artifact/control tests, 15 daily/encryption tests and 10 real PostgreSQL 17
  scenarios. Includes native encryption/decryption, wrong key/tamper rejection,
  bounded publication/status, guarded startup, source identity and pre-deletion
  versus journal-aware recovery. No live family data in synthetic tests.
- Windows run: **51 passed, one skipped** because this host disallows the test
  symlink. The link case passes on Mac. This Windows run predates final lint-only
  adjustments; the 62-case Mac run covers final code.
- Targeted Ruff/import/format checks pass from services/api; whitespace checks pass.
  Earlier full API 337 / 9-skipped results belong to the prior tooling slice, not a
  new full-suite claim for this rollout. Hosted CI and mobile checks were unrun;
  no business routes/mobile screens changed.
- Two actual-data restore rehearsals passed: original snapshot and independently
  downloaded/decrypted cloud recovery copy. Neither activated a service.
- launchd invocation tested after job loading; an actual later 03:15 timer firing,
  logout/reboot recovery and next-day Drive upload remain unobserved.

## Retained-copy inventory and cleanup

Read-only inventory records are private on the Mac and Windows; no apply exists
in this rollout. Mac inventory reports 39 unmanaged existing family dumps plus one
new signed snapshot marked retain/fresh. The old backup tree has 55 files totaling
3,678,070 bytes including non-dump metadata/logs. New signed snapshot has two files
totaling 110,546 bytes. One encrypted cloud/queue file is 123,096 bytes.
The known Windows development dump remains present at 98,469 bytes.
The 31 observed unrelated legacy cloud backups were preserved.

Temporary decrypted cloud-rehearsal copies were removed from both computers after
validation. Newly generated synthetic Mac test data/support packages were removed.
Retain the immutable operations code, verification evidence, verified snapshot,
keys/config/status, original plist/helper rollback copies and encrypted cloud copy.
No pre-existing backup was deleted. Inventory is scoped to known roots; arbitrary
disks, other accounts, cloud trash/revisions and unmanaged locations are not
exhaustively audited. Exact expiry candidates require a separate reviewed plan.

## Operating and rollback notes

Private Mac configuration/evidence lives under
`~/.config/meal-planner-trial/recovery`: config.json, keys/, state/status.json,
state/events.jsonl, state/cloud-verification.json, deployment.json,
rollout-verification.json and rollout-inventory.json. Windows protected recovery
root is `%LOCALAPPDATA%/MealPlanner/backup-recovery`. Do not print their key files.

The live LaunchAgent references the retained operations release
`~/meal-planner-releases/backup-rollout-Wo7VIc4a`. Keep that source available.
Backup status/events are bounded and raw job stdout/stderr go to /dev/null;
inspect launchctl last-exit status too, especially if status is absent/stale.
Source identity, schema revision and executable hash are pinned. A later service
upgrade must review/update those inputs rather than silently accepting changes.

The original family plist/helper are preserved in
`recovery/rollback-before-rollout`. Scoped rollback unloads only the family
backup label, restores that exact saved plist, and bootstraps it again. Never
restore a live database or alter the home-server job to repair backup scheduling.

## Remaining release gates

- Future snapshots receive local restore verification and encrypted queueing,
  not unattended independent cloud read-back. The single recorded remote check
  does not guarantee later uploads or a bounded offsite recovery point.
- Drive Desktop must run and have free quota; budget is 100 MiB for new queued
  ciphertext. Exhaustion fails closed and preserves local backups. No paid quota
  or retention deletion is authorized.
- Both computers have keys, but simultaneous loss of both still needs a separately
  managed offline/password-manager key copy. That copy has not been verified.
- Finite retention across old/manual/Windows/cloud copies, trash/revisions and
  existing API/DB Docker logs remains unresolved. No maximum 30-day claim.
- Before deploying account deletion, complete durable independent off-host
  journal/checkpoint publication, key recovery and an explicit loss-window/
  monitoring design. Old matching signed checkpoints cannot prove no later
  account was deleted. This rollout reports deletion_replay_verified:false.
