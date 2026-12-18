# Backup/recovery hardening validation

November 11, 2026. Approved plan: `../plans/backup-recovery-hardening.md`.
Implementation branch: `codex/backup-recovery-hardening`, from `7dcd80a`.
Felipe explicitly assigns implementation to this chat and changes the repository
working agreement to use direct implementation after plan approval.

## Delivered

- Repository-owned operations CLI: `python -m meal_planner_api.recovery`.
  Explicit backup, export-journal, inventory and restore-check commands; no
  pruning/apply, cloud upload, scheduler or live activation command.
- Source identity pinned to deployment scope, database, PostgreSQL17 system ID
  and expected migration revision. A persistent read-only repeatable snapshot
  binds pg_dump and schema/table fingerprints to the same view.
- Atomic private artifact directories, exclusive operation locks, archive
  SHA256/size/catalog checks and signed manifests. A failed export cannot publish
  a trusted checkpoint. Same-snapshot count and unique-ID checks cover journal
  export completeness at that export instant.
- Separately stored signed deletion-history envelopes and operator-pinned
  checkpoints: exact journal hash, source/scope, export time and count. Enforce
  age and export-after-snapshot; permit reviewed offline schema migration.
- Unique owned PostgreSQL container/volume for each restore, no network attachment
  or published ports, no family mounts, exact identity/label guards on cleanup.
  The read-only/capability-dropped worker shares only that isolated namespace.
  It removes provider credential variables and verifies only loopback is active.
- Full restored schema/table comparison before migration, original deletion-choice
  replay, repeat-replay/idempotence and erased-identity/completed-receipt checks.
  Successful output means ready for operator review, never service activation.
- Receipt recovery advances an older pending job to authoritative completion,
  clears its raw provider identifier and never regresses a completed receipt.
  Conflicting status/subject/decision records fail closed.
- Non-destructive retention inventory: signed timestamps, database expiry at 30 days
  and minimal-history expiry at 90 days, pending-history exceptions, explicit
  unknown/manual copies, nested copies, link/junction refusal and daily freshness.
  No existing backup was expired or removed.

Operational prerequisites, commands and limitations are in
`../../services/api/ops/README.md`.

## Final validation

- **46 targeted tests passed, zero failures/errors/skips** on the Docker-capable
  Mac: 37 artifact/control cases plus **9 real PostgreSQL17 recovery scenarios**.
  Host orchestrator Python3.14.7; actual migrations/replay run in the existing
  Linux ARM64 API runtime using Python3.13.16. PostgreSQL17.11 cached image.
  Portable test packages are reused from the locked installed development
  environment; no dependency files changed or new packages installed on the Mac.
- Real scenarios cover a populated old `widget_devices` dump; destroying its
  original source container/volume; restoring into a fresh isolated target;
  migrating to account_deletion; explicit handoff/ownership, default content
  removal/dependent review, sole-household purge, widget-authority removal;
  pending cleanup without provider access; pending-to-completed receipt recovery;
  missing-successor rollback; concurrent edits after snapshot export; corrupt
  archive/schema mismatch; failed export; wrong source ID; refusing even an owned
  populated restore target. Every target is disposed after its test.
- Full API regression: **337 passed, 9 opt-in Docker cases skipped in that run**.
  Those nine subsequently pass in the separate targeted run above. The full run
  predates only the final offline-interface-check correction and its three new
  unit cases; its result is historical for that narrow follow-up, not a claimed
  latest full-suite rerun. The final 46-case run covers the current recovery code.
- Final Windows unit run: **36 passed, 1 skipped** because this host disallows the
  test symlink. The same link test passes on the Mac in the 46-case run. Targeted
  Ruff/import/format and whitespace checks pass. CLI help exposes only the four
  intended explicit operations. No mobile tests/build/UI review is needed or
  claimed for these operations-only changes. Hosted CI has not run.

## Failures found and corrected

- Initial fictional fixture reused a unique widget credential; generate a unique
  synthetic digest for each fixture device.
- The public-schema dump explicitly creates public. A new PostgreSQL DB already
  contains that schema. The restore helper now verifies its own target is empty,
  drops only that empty public schema and then imports transactionally. It never
  uses clean/cascade against a populated or external database.
- Persistent psql must terminate statements before its synchronization marker.
  It now ensures a terminator and exits psql gracefully to release the exported
  source snapshot, with bounded timeout/termination fallback.
- Docker Desktop's kernel exposes inactive tunnel placeholders with network none.
  Checking the directory for only a lo filename rejected valid isolation. The
  final check uses OS interface enumeration and UP flags, allowing only loopback
  active; active Ethernet is explicitly rejected by tests. All real targets still
  have NetworkMode none, no published ports and no external route/API connection.
- The first clean API test bundle omitted the existing mobile permission contract
  file; including that exact tracked file resolves the single unrelated test
  failure without changing app behavior.

## Boundaries and remaining rollout work

No source/tool has been deployed into the family service or its scheduled job.
The family DB remains at widget_devices. No family/development database restore,
provider mutation, backup deletion, phone update, cloud transfer or paid resource
is part of this implementation. Family HTTPS health is verified after testing.
Owned containers/volumes are removed; test copies/config/data are cleaned up after
recording the result. Source and reproducible test fixtures remain tracked.

This does not prove off-Mac recovery or enforce retention. Production schedule,
finite log retention, exact legacy-copy expiry list, stable-key recovery and
independent encrypted off-Mac storage are still separately reviewed operations.
The signed checkpoint must be the newest authoritative one supplied by the
operator; an old matching pair within the age bound cannot prove no later
account was deleted. Publication frequency/loss window and durable off-host
history remain release gates. No zero-loss or 30-day privacy promise is made.
