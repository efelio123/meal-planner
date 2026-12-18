# Backup and deletion-aware recovery hardening

Status: local tooling and synthetic restore-test implementation approved by
Felipe on November 11, 2026 (`approved`). Live operational changes, existing
backup deletion and cloud setup remain outside this approval. Planning branch:
`codex/backup-recovery-audit`, from `c959f88`; approved plan/audit baseline
`23924c5`. Evidence: `../qa/backup-recovery-audit.md`.

Implemented locally November 11 on `codex/backup-recovery-hardening`; final
46-case recovery validation passes. Exact results and remaining deployment gates
are in `../qa/backup-recovery-hardening.md`. This does not activate live backups,
retention, account deletion or cloud storage.

## Goal

Make backups verifiably recoverable and prevent an older restore from bringing
back deleted accounts or contributions. Establish a complete, reviewed retention
inventory before promising a 30-day maximum or deleting existing recovery files.
Keep the family service running and all work at $0.

## Affected areas and implementation ownership

Repository-owned backup/recovery helpers and templates under `services/api/ops/`,
operator export/replay support and focused tests under `services/api/`, QA and
recovery documentation. No mobile UI changes or dependency upgrades are proposed.
Do not expand product deletion behavior or change the database schema in this
slice without revising the plan.

Felipe explicitly assigns implementation to this chat on November 11 and moves
away from the separate VS Code coding-agent default. This chat owns the approved
code, tests and review. Implementation branch: `codex/backup-recovery-hardening`,
from approved `7dcd80a`. A later Mac schedule/configuration rollout, existing-backup
deletion and cloud setup remain separate reviewed operational steps.

## Proposed local tooling

1. Replace ad hoc scripts with versioned, narrowly scoped helpers. Use existing
   Python/PostgreSQL/Docker capabilities, explicit source and destination checks,
   private paths, exclusive creation, concurrency protection and bounded safe
   errors. Never accept a live DB as a restore target or use broad Docker cleanup.
2. Preserve daily custom-format snapshots. Publish a manifest only after success:
   archive hash/size, UTC snapshot time, schema revision, source identity and
   content/schema fingerprints. Capture dump and fingerprints from the same
   consistent snapshot; unrelated live-time comparisons are not valid. Write
   atomically and verify archives before marking them usable.
3. Restore into a unique owned disposable PostgreSQL container/volume, with no
   externally exposed API, app traffic, provider credentials or retry worker.
   Verify schema, constraints, row counts and fingerprints, not only table count.
   Guard cleanup by exact container/volume labels and identity. Never leave family
   data in a shared API-accessible restore DB. Default automated fixtures are
   synthetic; a real-family restore rehearsal needs a later protected rollout.
4. Provide dry-run retention inventory using a trusted manifest/snapshot timestamp
   and exact age, including owned nested migration/release copies and known
   Windows copies. List proposed expiry and unowned/unparseable files separately;
   reject symlinks/path escapes and unknown folders. Keep apply mode disabled in
   the initial rollout until its exact list is reviewed. Failed or stale backup
   status must be visible; do not silently retain a supposedly expired copy while
   continuing to advertise a strict 30-day policy.
5. Target 30 days for database backup copies and 90 days for minimal deletion
   receipts, matching the approved product direction. Inventory/configuration
   artifacts that contain no app data are separate. Pending provider cleanup
   retains its required authority until resolved; recovery snapshots containing
   provider identifiers must be tracked and disclosed rather than called anonymous.
   Do not silently keep indefinite pinned database archives outside the policy.

## Deletion-history recovery

- Reuse the existing signed export/replay behavior. Keep the stable recovery key
  private, independently recoverable and available throughout the recovery window;
  no raw key or data in git/logs/command arguments. Inventory what is already
  recoverable before choosing new secret-storage tooling; no new dependency here.
- Preserve deletion history independently from each database snapshot. Record
  export scope, time, completeness/freshness evidence and hash. A valid signature
  alone is insufficient. Periodic exports are a fallback, not a zero-loss promise.
  Production activation must state the actual publication/loss window and fail
  closed if the last authoritative history cannot be established.
- Rehearsal restores an old synthetic dump, migrates offline, replays the latest
  independent journal, then verifies erased users/content remain absent, explicit
  handoffs/successors are preserved and deleted identities cannot reprovision.
  Also cover pending cleanup without making a real Clerk deletion call.
- Use a recovery-only environment: no provider network calls during replay.
  Missing/wrong key, tampered/stale/incomplete journal, unknown target or absent
  successor must prevent a ready result. No automated substitution of an owner.
- Keep restored services disabled until all checks and an explicit operator
  activation decision complete. This slice prepares tools and a runbook, not an
  automatic switch of the family's database.

## Off-Mac storage and operational rollout boundary

The audit found legacy dashboard backups in Drive, not family-app snapshots.
Evaluate a dedicated private $0 Drive location using the existing account; first
resolve encryption/key recovery, unattended upload/verification, quota behavior,
trash/revision retention and the exact owned folder. Do not broaden sharing or
copy real family data merely to test connectivity. No new cloud resource,
installation, upload, charge or shared-folder change is authorized by this plan.

This is a later operational decision, not an unresolved assumption hidden in the
local tooling. Final release readiness requires a proved off-Mac restore path,
finite effective log retention and approved enforcement of the known-copy
inventory. The separate legacy dashboard remains outside this change.

## Validation and acceptance

After the intended code/test edits are complete, run one coordinated targeted
pass: tooling unit cases plus PostgreSQL 17 synthetic full dump/restore/replay.
Include corrupt/truncated dumps; manifest mismatch; changed schema; concurrent
runs; stale/missing/wrong-scope journal; tampering; handoff/removal/sole-household
purge; repeat replay; target/cleanup guards; exact age boundaries; nested/symlink
retention refusal; missing key; pending provider cleanup; failed exports and
no-provider-network execution. Keep provider identities fictional.

Verify the actual offline dump/restore path, not just reconstructed rows. Report
which checks are new versus historical. Run types/lint as appropriate; no mobile
UI pass is needed for operations-only tooling. The final broad release checks
remain separate. Finish with reviewable scripts/templates and documented dry-run
results before proposing any live schedule, retention apply or cloud rollout.

## Open decisions before live activation

- Exact encrypted off-Mac destination and independently recoverable key storage.
- Accepted deletion-history recovery loss window and publication/monitoring design;
  if zero loss is required, return with a plan for durable off-host publication.
- Exact expiry list, including old manual/Windows copies and cloud trash/versions.
  No existing backup is deleted by this planning approval.
- Operator-facing failure notification channel. No unsolicited email/messages or
  newly scheduled Codex automation is part of the tooling implementation.
