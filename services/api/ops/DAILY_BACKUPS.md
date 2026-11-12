# Daily family backup rollout

The approved operational plan is `docs/plans/mac-backup-rollout.md`. The daily
wrapper is `python -m meal_planner_api.recovery.daily --config <private-json>`.
It does not enable account deletion, migrate a source DB, prune backups, change
sharing, or directly mark a Drive upload verified.

Configuration (all paths are private deployment inputs, not repo files):

- format1; source object from the recovery README.
- key_file, state_root, snapshots_root, queue_root, code_root.
- age_executable, age_sha256 (the extracted executable), identity_file, recipient.
- postgres_image and runner_image, resolved from cached reviewed images.
- Optional catalogue_root (default state_root/catalogue): immutable signed
  verified/queued-copy provenance; see RETENTION.md. This implementation is not
  active merely because the source changes; the family job uses a pinned release.

Use a clean code release, source/head/system-ID pinning and owner-only key/state
permissions. Only the generated native X25519 identity/recipient format is used;
plugins and SSH keys are refused. age1.3.2 archive digests are pinned in the plan.
The published plugin advisory GHSA-32gq-x56h-299c affects versions before1.2.1;
our selected version is newer. No proof-verification claim follows from a checksum.

Each successful run creates a signed snapshot, restores and compares it in a new
network-none DB, encrypts locally, verifies a decrypt round trip, and atomically
moves only completed ciphertext into the dedicated sync child. Different-volume
publication or a100MiB queue budget fails safely. Local verified snapshots remain.
New failures have bounded private status/events with no SQL/secret traceback.

RunAtLoad and the03:15 Arizona schedule share an exclusive lock. A verified snapshot
at/after the most recent03:15 deadline can be reused only while its ciphertext and
pinned live source still match. This avoids duplicate login work without skipping
the next scheduled backup. Arizona time here is the household's fixed UTC-07:00.
Mac timezone must be verified before loading the job; no OS timezone change occurs.

`status.json` separates local verification, queued ciphertext and an independently
recorded cloud read-back. A native Drive sync client may be offline, paused or over
quota. Never infer cloud success from file creation or a running Drive process.
Only an actual connected-source download, ciphertext hash, independent-key decrypt
and protected restore can produce the signed `cloud-verification.json` receipt.
That receipt includes exact file ID/hash/snapshot/time. It is not a guarantee that
all later queued snapshots have uploaded or that no later deletion is missing.

Pre-deletion family snapshots use the explicit snapshot-check command. It refuses
a manifest containing account_deletions and reports deletion_replay_verified false.
A later API/schema rollout must configure journal-aware recovery and independent
journal/key/off-host publication. No fabricated empty journal is permitted.

On a failed gate keep the old family job until the problem is resolved. After
switching, keep its exact saved plist/helper for a scoped rollback. Do not revert
the live DB or remove saved recipes to repair an operational backup failure.
No existing snapshot/cloud object is deleted by this rollout. Review the expanded
inventory and remote trash/revisions before any later retention apply.

The LaunchAgent example uses /dev/null for raw process streams; bounded private
status/events and launchctl exit status are the operational evidence. This avoids
an independent unbounded launch log. Unexpected startup failures show nonzero exit
and stale/missing status; do not infer success from a loaded job.
