# Backup retention controls

This delivery prepares expiry controls; committing it does not activate cleanup.
The family daily job still uses its earlier immutable release. No production
report has been approved for apply. Cloud deletion is never performed by this CLI.

Use Python 3.13+ from the locked API environment; Mac operations use the tested
Python 3.14 path. No new packages, provider credentials or paid service.

## Copy provenance and preview

The new daily wrapper writes immutable, signed catalogue records immediately
after full isolated restore verification, and again after encrypted publication.
A local verified record survives encryption/queue failure. Queued ciphertext is
not a verified cloud upload. Existing daily recent-success reuse does not invent
a catalogue entry for a verification it did not perform.

Use a private copy of retention-config.example.json with exact approved roots.
Its daily_config references the existing private source/key configuration. The
operator command loads the HMAC key into only that process, then restores its
prior environment. Never pass or print key values.

Run from services/api:

~~~sh
uv run --frozen python -m meal_planner_api.recovery retention-preview \
  --config /private/retention.json
~~~

Preview is always non-destructive. Output gives a signed private report, SHA256,
counts and blockers. The report expires after one hour. It groups catalogue
records by signed generation identity; original signed snapshot time determines
the 30-day boundary, never mtime or a name. Legacy/manual copies get exact hashes,
sizes and filesystem identities, but unknown age remains review-required.
Adding a signature today cannot authenticate their original creation date.

Each Drive observation is a signed drive-observation-v1 envelope containing:
format1, kind drive-observation, scope, observed_at, folder_id, listing_complete,
trash_complete, revisions_complete and objects. Each object has id, parent_id,
name, bytes, sha256, trashed and revisions. The current ciphertext SHA256 must
come from remote metadata or an actual connected download; a local sync copy is
not evidence of current cloud bytes. Leave it null when unverified.
Record only metadata actually returned by
connected tools; all pagination must complete. A failed/incomplete query stays
incomplete, not an empty successful result. Revisions include observed IDs and
keepForever flags, not content or account emails.

Only an independently verified read-back receipt links an object to a protected
offsite generation: exact object ID, current remote ciphertext hash/size/name
and snapshot ID.
File names by themselves never prove remote bytes match. Observations must be
within one hour for an executable local report; absent/incomplete remote evidence
blocks local cleanup. Cross-machine Windows inventory is retained as a separate
private companion report, not falsely represented as a Mac-local apply target.

## Explicit local expiry, not yet operationally approved

The command exists for tests and a later concrete apply review:

~~~sh
uv run --frozen python -m meal_planner_api.recovery retention-apply \
  --config /private/retention.json --report /private/preview-ID/preview.json \
  --approved-sha256 EXACT_REVIEWED_REPORT_SHA256 --execute-local-expiry
~~~

Both flags are required. A fresh live source identity and successful backup within
26 hours are checked. The newest verified local generation and newest independently
verified offsite generation are protected, including timestamp ties. Safety
protection can block an overdue copy; report this as an exception, not compliance.
Missing/corrupt catalogued copies and unknown legacy files are not apply targets.
Configuration/catalogue/source/protected-set changes invalidate the old selection.

Apply supports only owner-private POSIX directories with directory-relative file
operations, O_NOFOLLOW, regular single-link files, pinned file/directory identities
and hashes. Windows remains inventory-only; it fails closed before mutation.
Each candidate must be an immediate signed snapshot child of the pinned daily
snapshot root. Synced ciphertext and unknown/manual copies are excluded.

The operation locks a separate state root. It creates a private same-filesystem
quarantine and records signed intent before moving each exact file there. It
rechecks the moved identity/hash before unlinking. Unexpected contents, replaced
files, conflicting quarantine state, links or cross-filesystem moves stop apply.
Empty expired snapshot directories remain; no recursive directory deletion occurs.

Signed per-report receipts make interrupted attempts retryable. If a crash falls
between unlink and receipt update, report the absence after an owned intent as
uncertain rather than claiming a proven deletion count. Changed or expired reports
need renewed review; do not blindly remove locks or orphan quarantine contents.
Keep receipts for manual recovery review. Each receipt is capped at 60 KiB; the
audit area pauses at 100 MiB and needs review rather than silently pruning evidence.
No household rows or provider identifiers are recorded in these audit receipts.

## Live/cloud rollout boundary

Present the actual private candidates/protected/unknown lists before applying or
scheduling cleanup. Approval of the implementation does not authorize expiry.
Keep the current backup job, family API/schema/apps and legacy dashboard unchanged.
Cloud actions require separately reviewed exact object/revision IDs, reconciliation
of the local sync counterpart and post-action readback. No whole-trash purge.

Drive trash and permanent deletion differ; binary revision retention also needs
explicit inspection. No unattended Drive credential exists here. Consequently,
even a successful local apply is not end-to-end automatic cloud retention.
See the official Drive deletion/revision guides linked in the approved plan.

The 90-day minimal deletion-receipt target, pending cleanup and durable off-host
history are separate work. Never prune replay history because its archive is old
while a retained database snapshot still needs it. No zero-loss recovery or
maximum 30-day privacy claim follows from this tooling.
